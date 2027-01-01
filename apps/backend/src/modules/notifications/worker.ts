import { NOTIFICATION_RESOURCE_PATHS } from "@mschools/constants";
import {
  automationEvents,
  bookings,
  type Database,
  notificationDeliveries,
  notifications,
  userProfiles,
  users,
} from "@mschools/database";
import { and, asc, eq, gt, inArray, lt, lte, notExists, sql } from "drizzle-orm";
import type { FastifyBaseLogger } from "fastify";
import type { SendAutomationEvent } from "../../services/automation.js";
import { describeError, nextAttempt } from "../../services/delivery.js";
import type { ErrorReporter } from "../../services/error-reporting.js";
import type { SendEmail } from "../../services/mailer.js";
import { renderEmail } from "./email-template.js";
import { bookingReminder } from "./events.js";
import type { NotificationData } from "./notify.js";

const HOUR = 3_600_000;
const BATCH = 10;
/** A claimed item returns to the queue after this time if the process stops. */
const LEASE_MS = 5 * 60_000;
/** Older news is not worth an email, for example after a long outage. */
const MAX_EMAIL_AGE_MS = 24 * HOUR;
const KEEP_SENT_EVENTS_MS = 30 * 24 * HOUR;

export interface WorkerDependencies {
  db: Database;
  reporter?: ErrorReporter | undefined;
  log: Pick<FastifyBaseLogger, "error" | "warn">;
  /** Origin of the web app, for links in emails. */
  webOrigin: string;
  /** Null while no email service is configured. */
  sendEmail: SendEmail | null;
  /** Null while no n8n webhook is configured. */
  sendAutomationEvent: SendAutomationEvent | null;
  /** Between two emails. Resend accepts a few requests a second. */
  emailPauseMs?: number;
}

type Queue = typeof notificationDeliveries | typeof automationEvents;

/** Takes due items for this process. Other processes skip them. */
const claim = (db: Database, queue: Queue): Promise<string[]> =>
  db.transaction(async (tx) => {
    const due = await tx
      .select({ id: queue.id })
      .from(queue)
      .where(and(eq(queue.status, "PENDING"), lte(queue.nextAttemptAt, new Date())))
      .orderBy(asc(queue.nextAttemptAt))
      .limit(BATCH)
      .for("update", { skipLocked: true });
    const ids = due.map(({ id }) => id);
    if (ids.length > 0) {
      await tx
        .update(queue)
        .set({
          attempts: sql`${queue.attempts} + 1`,
          nextAttemptAt: new Date(Date.now() + LEASE_MS),
        })
        .where(inArray(queue.id, ids));
    }
    return ids;
  });

async function recordFailure(
  { db, log }: WorkerDependencies,
  queue: Queue,
  item: { id: string; attempts: number },
  error: unknown,
) {
  const retryAt = nextAttempt(item.attempts, error);
  const lastError = describeError(error);
  log.warn({ id: item.id, attempts: item.attempts, lastError }, "A delivery failed");
  await db
    .update(queue)
    .set(retryAt ? { nextAttemptAt: retryAt, lastError } : { status: "FAILED", lastError })
    .where(eq(queue.id, item.id));
}

export async function sendEmails(dependencies: WorkerDependencies) {
  const { db, sendEmail, webOrigin, emailPauseMs = 600 } = dependencies;
  if (!sendEmail) {
    // Otherwise a service that is configured later would send old news.
    await db
      .update(notificationDeliveries)
      .set({ status: "SKIPPED", lastError: "No email service is configured" })
      .where(eq(notificationDeliveries.status, "PENDING"));
    return;
  }
  for (;;) {
    const ids = await claim(db, notificationDeliveries);
    if (ids.length === 0) return;
    const rows = await db
      .select({
        id: notificationDeliveries.id,
        attempts: notificationDeliveries.attempts,
        notification: notifications,
        email: users.email,
        name: userProfiles.fullName,
      })
      .from(notificationDeliveries)
      .innerJoin(notifications, eq(notifications.id, notificationDeliveries.notificationId))
      .innerJoin(users, eq(users.id, notifications.userId))
      .innerJoin(userProfiles, eq(userProfiles.userId, notifications.userId))
      .where(inArray(notificationDeliveries.id, ids));

    for (const { notification, email, name, ...item } of rows) {
      const isOld = notification.createdAt.getTime() < Date.now() - MAX_EMAIL_AGE_MS;
      if (!email || isOld) {
        await db
          .update(notificationDeliveries)
          .set({ status: "SKIPPED", lastError: email ? "Too old" : "No address" })
          .where(eq(notificationDeliveries.id, item.id));
        continue;
      }
      const { resource } = notification.data as NotificationData;
      const path = resource ? NOTIFICATION_RESOURCE_PATHS[resource.type](resource.id) : "";
      const { title, body } = notification;
      const content = renderEmail({
        name,
        title,
        body,
        link: `${webOrigin}${path || "/notifications"}`,
        settingsLink: `${webOrigin}/profile`,
      });
      try {
        const messageId = await sendEmail({ idempotencyKey: item.id, to: email, ...content });
        await db
          .update(notificationDeliveries)
          .set({
            status: "SENT",
            sentAt: new Date(),
            providerMessageId: messageId,
            lastError: null,
          })
          .where(eq(notificationDeliveries.id, item.id));
      } catch (error) {
        await recordFailure(dependencies, notificationDeliveries, item, error);
      }
      await new Promise((resolve) => setTimeout(resolve, emailPauseMs));
    }
  }
}

export async function sendAutomationEvents(dependencies: WorkerDependencies) {
  const { db, sendAutomationEvent } = dependencies;
  if (!sendAutomationEvent) return;
  for (;;) {
    const ids = await claim(db, automationEvents);
    if (ids.length === 0) break;
    const events = await db
      .select()
      .from(automationEvents)
      .where(inArray(automationEvents.id, ids))
      .orderBy(asc(automationEvents.createdAt));
    for (const event of events) {
      const { id, type, data } = event;
      try {
        const occurredAt = event.createdAt.toISOString();
        await sendAutomationEvent({ id, type, occurredAt, data });
        await db
          .update(automationEvents)
          .set({ status: "SENT", sentAt: new Date(), lastError: null })
          .where(eq(automationEvents.id, id));
      } catch (error) {
        await recordFailure(dependencies, automationEvents, event, error);
      }
    }
  }
  await db
    .delete(automationEvents)
    .where(
      and(
        eq(automationEvents.status, "SENT"),
        lt(automationEvents.sentAt, new Date(Date.now() - KEEP_SENT_EVENTS_MS)),
      ),
    );
}

/** Reminds both sides a day ahead. Lessons booked at shorter notice need no reminder. */
export async function createReminders({ db }: WorkerDependencies) {
  const now = Date.now();
  const due = await db
    .select({ id: bookings.id })
    .from(bookings)
    .where(
      and(
        eq(bookings.status, "CONFIRMED"),
        gt(bookings.startsAt, new Date(now + HOUR)),
        lte(bookings.startsAt, new Date(now + 24 * HOUR)),
        sql`${bookings.createdAt} < ${bookings.startsAt} - interval '25 hours'`,
        notExists(
          db
            .select({ one: sql`1` })
            .from(notifications)
            .where(
              and(
                eq(notifications.userId, bookings.studentId),
                eq(notifications.dedupeKey, sql`'booking.reminder:' || ${bookings.id}`),
              ),
            ),
        ),
      ),
    )
    .limit(200);
  for (const { id } of due) {
    await db.transaction(async (tx) => {
      // The lock keeps a cancellation from slipping in between.
      const [current] = await tx
        .select({ status: bookings.status })
        .from(bookings)
        .where(eq(bookings.id, id))
        .for("update");
      if (current?.status === "CONFIRMED") await bookingReminder(tx, id);
    });
  }
}

/** One round of all background work. A failing part does not stop the others. */
export async function runWorker(dependencies: WorkerDependencies) {
  for (const step of [createReminders, sendEmails, sendAutomationEvents]) {
    try {
      await step(dependencies);
    } catch (error) {
      dependencies.log.error({ err: error }, "Background work failed");
      dependencies.reporter?.report(error, { route: `worker ${step.name}` });
    }
  }
}

/** Repeats the work until it is stopped. Several backend processes can run it together. */
export function startWorker(dependencies: WorkerDependencies, intervalMs = 10_000) {
  let isStopped = false;
  let wake = () => {};
  const loop = (async () => {
    while (!isStopped) {
      await runWorker(dependencies);
      if (isStopped) break;
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, intervalMs);
        wake = () => {
          clearTimeout(timer);
          resolve();
        };
      });
    }
  })();
  return async () => {
    isStopped = true;
    wake();
    await loop;
  };
}
