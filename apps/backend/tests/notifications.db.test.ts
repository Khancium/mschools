import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { Role } from "@mschools/constants";
import {
  auditLogs,
  automationEvents,
  bookingReservations,
  bookings,
  courseCategories,
  courses,
  notificationDeliveries,
  notifications,
  userProfiles,
  userRoles,
  users,
} from "@mschools/database";
import { createTestDatabase, devIds, type TestDatabase } from "@mschools/database/testing";
import type { ManagedCourse, Notification } from "@mschools/types";
import { and, eq, sql } from "drizzle-orm";
import type { InjectOptions } from "fastify";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app.js";
import {
  runWorker,
  startWorker,
  type WorkerDependencies,
} from "../src/modules/notifications/worker.js";
import {
  type AutomationMessage,
  createWebhookSender,
  setAutomationEnabled,
} from "../src/services/automation.js";
import { DeliveryError } from "../src/services/delivery.js";
import { createResendMailer, type Email } from "../src/services/mailer.js";
import { createMemoryStorage } from "./support.js";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const { admin, superAdmin, tutor, duration } = devIds;

let database: TestDatabase;
let app: ReturnType<typeof buildApp>;
let student: string;

async function call<T = unknown>(
  userId: string,
  method: NonNullable<InjectOptions["method"]>,
  path: string,
  payload?: object,
) {
  const response = await app.inject({
    method,
    url: `/api/v1${path}`,
    headers: { authorization: `Bearer ${userId}` },
    ...(payload && { payload }),
  });
  const body = response.body ? response.json() : {};
  return { status: response.statusCode, data: body.data as T, meta: body.meta };
}

async function createPerson(fullName: string, roles: Role[] = ["USER"]) {
  const id = randomUUID();
  await database.db.insert(users).values({ id, email: `${id}@example.com` });
  await database.db.insert(userProfiles).values({
    userId: id,
    fullName,
    countryCode: "PK",
    preferredLanguage: "en",
    timeZone: "Asia/Karachi",
  });
  await database.db.insert(userRoles).values(roles.map((role) => ({ userId: id, role })));
  return id;
}

const listed = async (userId: string, query = "") =>
  (await call<Notification[]>(userId, "GET", `/notifications${query}`)).data;
const typesOf = async (userId: string) => (await listed(userId)).map(({ type }) => type);

/** The notifications of a user that were queued as emails. */
const emailedTo = async (userId: string) =>
  (
    await database.db
      .select({ type: notifications.type })
      .from(notificationDeliveries)
      .innerJoin(notifications, eq(notifications.id, notificationDeliveries.notificationId))
      .where(eq(notifications.userId, userId))
  ).map(({ type }) => type);

const allEmails = { bookings: true, courses: true, announcements: true };
const savePreferences = (userId: string, changes: Partial<typeof allEmails>) =>
  call(userId, "PUT", "/notifications/preferences", { ...allEmails, ...changes });

/** A lesson at 09:00 UTC, some days ahead. */
async function book(days = 3) {
  const startsAt = new Date(Math.floor(Date.now() / DAY) * DAY + days * DAY + 9 * HOUR);
  const { status, data } = await call<{ id: string }>(student, "POST", "/bookings", {
    serviceDurationId: duration,
    startsAt: startsAt.toISOString(),
    note: "A private note",
    expectedPriceMinor: 2300,
  });
  expect(status).toBe(201);
  return data.id;
}

const announce = (changes: object = {}, userId = admin) =>
  call<{ recipients: number }>(userId, "POST", "/admin/announcements", {
    title: "Maintenance",
    body: "We are away on Sunday.",
    audience: "EVERYONE",
    sendEmail: false,
    ...changes,
  });

beforeAll(async () => {
  database = await createTestDatabase();
  app = buildApp({
    db: database.apiDb,
    verifyToken: async (token) => ({ userId: token, email: `${token}@example.com` }),
    deleteIdentity: async () => {},
    storage: createMemoryStorage().storage,
    webOrigin: "http://localhost:3000",
  });
  await app.ready();
  await call(tutor, "PUT", `/tutor-profiles/${tutor}/availability`, {
    timeZone: "UTC",
    bufferMinutes: 0,
    minNoticeMinutes: 1440,
    maxAdvanceDays: 60,
    weekly: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
      weekday,
      startMinute: 540,
      endMinute: 1020,
    })),
  });
}, 60_000);

beforeEach(async () => {
  await database.db.execute(sql`truncate bookings, notifications, automation_events cascade`);
  await database.db.update(userProfiles).set({ preferences: {} });
  student = await createPerson("Test Student");
});

afterEach(() => setAutomationEnabled(false));

afterAll(async () => {
  await app?.close();
  await database?.close();
});

describe("the notification list", () => {
  it("belongs to one user", async () => {
    await announce();
    const [own] = await listed(student);
    expect(own).toMatchObject({ type: "announcement", title: "Maintenance", readAt: null });
    expect(own!.resource).toBeNull();
    expect((await call(tutor, "POST", `/notifications/${own!.id}/read`)).status).toBe(404);
    expect((await listed(student, "?filter=unread")).length).toBe(1);

    expect((await call(student, "POST", `/notifications/${own!.id}/read`)).status).toBe(204);
    expect(await listed(student, "?filter=unread")).toEqual([]);
    expect((await listed(tutor, "?filter=unread")).length).toBe(1);
  });

  it("can be marked as read at once, for the caller only", async () => {
    await announce();
    await announce();
    expect((await call(student, "GET", "/notifications?pageSize=1")).meta.total).toBe(2);
    expect((await call(student, "POST", "/notifications/read-all")).status).toBe(204);
    expect(await listed(student, "?filter=unread")).toEqual([]);
    expect((await listed(admin, "?filter=unread")).length).toBe(2);
  });

  it("needs a signed-in user", async () => {
    const { statusCode } = await app.inject({ url: "/api/v1/notifications" });
    expect(statusCode).toBe(401);
  });
});

describe("account events", () => {
  it("welcomes a new user", async () => {
    const id = randomUUID();
    await call(id, "POST", "/auth/register", {
      fullName: "New Person",
      countryCode: "PK",
      preferredLanguage: "en",
      timeZone: "Asia/Karachi",
    });
    expect(await typesOf(id)).toEqual(["account.registered"]);
    expect(await emailedTo(id)).toEqual(["account.registered"]);
  });

  it("reports suspensions and role changes, without the reason", async () => {
    const path = `/admin/users/${student}`;
    await call(admin, "POST", `${path}/suspend`, { reason: "Rude messages" });
    await call(admin, "POST", `${path}/reactivate`);
    await call(superAdmin, "PUT", `/superadmin/users/${student}/roles/ADMIN`);
    // Granting a role twice changes nothing, so it is reported once.
    await call(superAdmin, "PUT", `/superadmin/users/${student}/roles/ADMIN`);
    await call(superAdmin, "DELETE", `/superadmin/users/${student}/roles/ADMIN`);
    const all = await listed(student);
    expect(all.map(({ type }) => type).reverse()).toEqual([
      "account.suspended",
      "account.reactivated",
      "account.role_granted",
      "account.role_revoked",
    ]);
    expect(JSON.stringify(all)).not.toContain("Rude");
    expect((await emailedTo(student)).length).toBe(4);
  });
});

describe("lesson events", () => {
  it("tells both sides about a booking, each in their own time zone", async () => {
    const id = await book();
    const [forStudent] = await listed(student);
    const [forTutor] = await listed(tutor);
    expect(forStudent).toMatchObject({
      type: "booking.confirmed",
      title: "Your lesson is booked",
      resource: { type: "booking", id },
    });
    expect(forStudent!.body).toMatch(/with Sample Tutor, .* 14:00 \(Asia\/Karachi\)\.$/);
    expect(forTutor!.title).toBe("New lesson booked");
    expect(forTutor!.body).toContain("with Test Student");
    expect(JSON.stringify([forStudent, forTutor])).not.toContain("private note");
  });

  it("tells the other side about a cancellation, and both when an admin cancels", async () => {
    const cancel = (id: string, userId: string, reason: string) =>
      call(userId, "POST", `/bookings/${id}/cancel`, { reason, note: null });
    const first = await book();
    expect((await cancel(first, student, "SCHEDULE_CONFLICT")).status).toBe(200);
    expect(await typesOf(student)).not.toContain("booking.cancelled");
    expect(await typesOf(tutor)).toContain("booking.cancelled");

    await database.db.delete(notifications);
    const second = await book();
    expect((await cancel(second, admin, "OTHER")).status).toBe(200);
    expect(await typesOf(student)).toContain("booking.cancelled");
    expect(await typesOf(tutor)).toContain("booking.cancelled");
  });

  it("respects switched-off emails, but not for the account", async () => {
    expect((await savePreferences(student, { bookings: false })).data).toEqual({
      ...allEmails,
      bookings: false,
    });
    await book();
    expect(await typesOf(student)).toEqual(["booking.confirmed"]);
    expect(await emailedTo(student)).toEqual([]);
    expect(await emailedTo(tutor)).toEqual(["booking.confirmed"]);
    await call(admin, "POST", `/admin/users/${student}/suspend`, { reason: "Rude messages" });
    expect(await emailedTo(student)).toEqual(["account.suspended"]);
  });

  it("disappears for the other side when an account is deleted", async () => {
    const id = await book();
    await call(student, "POST", `/bookings/${id}/cancel`, { reason: "OTHER", note: null });
    expect(JSON.stringify(await listed(tutor))).toContain("Test Student");
    expect((await call(student, "DELETE", "/users/me")).status).toBe(204);
    expect(JSON.stringify(await listed(tutor))).not.toContain("Test Student");
    expect(await database.db.$count(notifications, eq(notifications.userId, student))).toBe(0);
  });
});

describe("course events", () => {
  it("follow enrolment, new lessons and moderation", async () => {
    const [category] = await database.db.select().from(courseCategories).limit(1);
    const created = await call<ManagedCourse>(tutor, "POST", `/tutor-profiles/${tutor}/courses`, {
      title: "Everyday Urdu",
      description: "Learn to talk about daily life in Urdu.",
      categoryId: category!.id,
      languageCode: "ur",
      level: "BEGINNER",
      objectives: ["Introduce yourself"],
    });
    expect(created.status).toBe(201);
    const { id } = created.data;
    const withModule = await call<ManagedCourse>(tutor, "POST", `/managed-courses/${id}/modules`, {
      title: "Basics",
    });
    const addLesson = (title: string) =>
      call(tutor, "POST", `/course-modules/${withModule.data.modules[0]!.id}/lessons`, {
        title,
        content: "Text",
        isPreview: false,
      });
    await addLesson("Greetings");
    await call(tutor, "PUT", `/managed-courses/${id}/status`, { status: "PUBLISHED" });

    const enroll = () => call<{ id: string }>(student, "POST", "/enrollments", { courseId: id });
    const enrollmentId = (await enroll()).data.id;
    await enroll();
    await addLesson("Numbers");
    await addLesson("Colours");
    const all = await listed(student);
    expect(all.map(({ type }) => type)).toEqual(["course.updated", "course.enrolled"]);
    for (const { resource } of all) {
      expect(resource).toEqual({ type: "enrollment", id: enrollmentId });
    }
    expect(await typesOf(tutor)).toEqual(["course.student_joined"]);
    expect(await emailedTo(tutor)).toEqual([]);

    const moderate = (reason: string | null) =>
      call(admin, "PUT", `/admin/courses/${id}/moderation`, { reason });
    expect((await moderate("Copied text")).status).toBe(200);
    // Correcting the reason is not a new event.
    await moderate("Copied text and pictures");
    await moderate(null);
    expect(await typesOf(tutor)).toEqual([
      "course.shown",
      "course.hidden",
      "course.student_joined",
    ]);
    expect(JSON.stringify(await listed(tutor))).not.toContain("Copied");
    await database.db.update(courses).set({ status: "ARCHIVED" }).where(eq(courses.id, id));
  });
});

describe("announcements", () => {
  it("reach active accounts, or tutors only, and are audited", async () => {
    const suspended = await createPerson("Suspended Person");
    await database.db.update(users).set({ status: "SUSPENDED" }).where(eq(users.id, suspended));
    await savePreferences(student, { announcements: false });
    const active = await database.db.$count(users, eq(users.status, "ACTIVE"));
    expect((await announce({ sendEmail: true })).data.recipients).toBe(active);
    expect(await database.db.$count(notifications, eq(notifications.userId, suspended))).toBe(0);
    expect(await typesOf(student)).toEqual(["announcement"]);
    expect(await emailedTo(student)).toEqual([]);
    expect(await emailedTo(tutor)).toEqual(["announcement"]);

    expect((await announce({ audience: "TUTORS" })).data.recipients).toBe(1);
    expect(await typesOf(tutor)).toEqual(["announcement", "announcement"]);
    const where = and(eq(auditLogs.action, "announcement.send"), eq(auditLogs.actorId, admin));
    expect(await database.db.$count(auditLogs, where)).toBeGreaterThanOrEqual(2);
  });

  it("can be sent by administrators only", async () => {
    expect((await announce({}, student)).status).toBe(403);
    expect((await announce({}, tutor)).status).toBe(403);
    expect((await announce({}, superAdmin)).status).toBe(200);
    expect((await announce({ title: "" })).status).toBe(400);
  });
});

describe("the worker", () => {
  let sent: Email[];
  const log = { error: vi.fn(), warn: vi.fn() };
  const dependencies = (changes: Partial<WorkerDependencies> = {}): WorkerDependencies => ({
    db: database.apiDb,
    log,
    webOrigin: "https://mschools.test",
    sendEmail: async (email) => {
      sent.push(email);
      return "message-id";
    },
    sendAutomationEvent: null,
    emailPauseMs: 0,
    ...changes,
  });
  const deliveries = () => database.db.select().from(notificationDeliveries);
  const makeDue = () =>
    database.db.update(notificationDeliveries).set({ nextAttemptAt: new Date(Date.now() - 1000) });

  beforeEach(() => {
    sent = [];
    vi.clearAllMocks();
  });
  afterEach(() => expect(log.error).not.toHaveBeenCalled());

  it("sends each email once, also when two processes work together", async () => {
    const id = await book();
    await Promise.all([runWorker(dependencies()), runWorker(dependencies())]);
    await runWorker(dependencies());
    expect(sent.length).toBe(2);
    const email = sent.find(({ to }) => to === `${student}@example.com`)!;
    expect(email.subject).toBe("Your lesson is booked");
    expect(email.text).toContain(`https://mschools.test/bookings/${id}`);
    expect((await deliveries()).map(({ status, attempts }) => [status, attempts])).toEqual([
      ["SENT", 1],
      ["SENT", 1],
    ]);
  });

  it("escapes what people wrote", async () => {
    await database.db
      .update(userProfiles)
      .set({ fullName: `<img src=x> "Bobby"` })
      .where(eq(userProfiles.userId, student));
    await book();
    await runWorker(dependencies());
    for (const { html } of sent) expect(html).not.toContain("<img");
    expect(sent.some(({ html }) => html.includes("&lt;img src=x&gt; &quot;Bobby&quot;"))).toBe(
      true,
    );
  });

  it("tries again later with the same key, and then gives up", async () => {
    await call(admin, "POST", `/admin/users/${student}/suspend`, { reason: "Rude messages" });
    const keys = new Set<string>();
    const sendEmail = async ({ idempotencyKey }: Email) => {
      keys.add(idempotencyKey);
      throw new DeliveryError("Resend answered 500", false);
    };
    for (const attempts of [1, 2, 3, 4]) {
      await runWorker(dependencies({ sendEmail }));
      await runWorker(dependencies({ sendEmail }));
      const [delivery] = await deliveries();
      expect(delivery).toMatchObject({ status: "PENDING", attempts });
      expect(delivery!.nextAttemptAt!.getTime()).toBeGreaterThan(Date.now());
      await makeDue();
    }
    await runWorker(dependencies({ sendEmail }));
    expect((await deliveries())[0]).toMatchObject({
      status: "FAILED",
      attempts: 5,
      lastError: "Resend answered 500",
    });
    expect(keys.size).toBe(1);
    expect(JSON.stringify(log.warn.mock.calls)).not.toContain("@example.com");
  });

  it("does not repeat an email that can never be delivered", async () => {
    await call(admin, "POST", `/admin/users/${student}/suspend`, { reason: "Rude messages" });
    const sendEmail = () => Promise.reject(new DeliveryError("Resend answered 422", true));
    await runWorker(dependencies({ sendEmail }));
    expect((await deliveries())[0]).toMatchObject({ status: "FAILED", attempts: 1 });
  });

  it("skips old emails, and all emails without a service", async () => {
    await book();
    await runWorker(dependencies({ sendEmail: null }));
    expect((await deliveries()).map(({ status }) => status)).toEqual(["SKIPPED", "SKIPPED"]);

    await announce({ sendEmail: true, audience: "TUTORS" });
    await database.db.update(notifications).set({ createdAt: new Date(Date.now() - 2 * DAY) });
    await runWorker(dependencies());
    expect(sent).toEqual([]);
    expect((await deliveries()).every(({ status }) => status === "SKIPPED")).toBe(true);
  });

  it("reminds both sides once, a day before the lesson", async () => {
    const id = await book();
    const reminders = async () =>
      (await typesOf(student)).filter((type) => type === "booking.reminder").length;
    const change = (values: Partial<typeof bookings.$inferInsert>) =>
      database.db.update(bookings).set(values).where(eq(bookings.id, id));
    await runWorker(dependencies());
    expect(await reminders()).toBe(0);

    const startsAt = new Date(Date.now() + 20 * HOUR);
    const endsAt = new Date(startsAt.getTime() + HOUR);
    await database.db.transaction(async (tx) => {
      await tx.update(bookings).set({ startsAt, endsAt }).where(eq(bookings.id, id));
      await tx
        .update(bookingReservations)
        .set({ period: sql`tstzrange(${startsAt.toISOString()}, ${endsAt.toISOString()})` })
        .where(eq(bookingReservations.bookingId, id));
    });
    await runWorker(dependencies());
    // Booked only 20 hours ahead: the confirmation is recent enough.
    expect(await reminders()).toBe(0);

    await change({
      createdAt: new Date(Date.now() - 2 * DAY),
      status: "CANCELLED_BY_ADMIN",
      cancellationReason: "OTHER",
    });
    await runWorker(dependencies());
    expect(await reminders()).toBe(0);
    await change({ status: "CONFIRMED", cancellationReason: null });
    await runWorker(dependencies());
    await runWorker(dependencies());
    expect(await reminders()).toBe(1);
    expect((await typesOf(tutor)).filter((type) => type === "booking.reminder").length).toBe(1);
  });

  it("stops when it is asked to", async () => {
    const stop = startWorker(dependencies(), 60_000);
    await book();
    await stop();
  });

  it("sends events to n8n without personal data, and only while it is configured", async () => {
    await book(4);
    expect(await database.db.$count(automationEvents)).toBe(0);

    setAutomationEnabled(true);
    const id = await book();
    const received: AutomationMessage[] = [];
    let isDown = true;
    const sendAutomationEvent = async (message: AutomationMessage) => {
      if (isDown) throw new DeliveryError("n8n answered 503", false);
      received.push(message);
    };
    await runWorker(dependencies({ sendAutomationEvent }));
    const [waiting] = await database.db.select().from(automationEvents);
    expect(waiting).toMatchObject({
      status: "PENDING",
      attempts: 1,
      lastError: "n8n answered 503",
    });

    isDown = false;
    await database.db.update(automationEvents).set({ nextAttemptAt: new Date() });
    await runWorker(dependencies({ sendAutomationEvent }));
    await runWorker(dependencies({ sendAutomationEvent }));
    expect(received).toEqual([
      {
        id: waiting!.id,
        type: "booking.confirmed",
        occurredAt: waiting!.createdAt.toISOString(),
        data: {
          bookingId: id,
          startsAt: expect.any(String),
          durationMinutes: 60,
          status: "CONFIRMED",
        },
      },
    ]);

    await database.db.update(automationEvents).set({ sentAt: new Date(Date.now() - 31 * DAY) });
    await runWorker(dependencies({ sendAutomationEvent }));
    expect(await database.db.$count(automationEvents)).toBe(0);
  });
});

describe("requests to outside services", () => {
  /** Answers one request after another and keeps what it received. */
  async function withServer(
    statuses: number[],
    run: (
      url: string,
      requests: { headers: NodeJS.Dict<string | string[]>; body: unknown }[],
    ) => Promise<void>,
  ) {
    const requests: { headers: NodeJS.Dict<string | string[]>; body: unknown }[] = [];
    const server = createServer(async (request, response) => {
      let text = "";
      for await (const chunk of request) text += String(chunk);
      requests.push({ headers: request.headers, body: JSON.parse(text) });
      response.statusCode = statuses[requests.length - 1] ?? 500;
      response.setHeader("content-type", "application/json");
      response.end(JSON.stringify({ id: "message-1", name: "reason", message: "a@example.com" }));
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    try {
      await run(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`, requests);
    } finally {
      server.close();
    }
  }

  it("sends an email the way Resend expects it", async () => {
    const email = { to: "a@example.com", subject: "Hi", text: "Hello", html: "<p>Hello</p>" };
    await withServer([200, 429, 422], async (url, requests) => {
      const send = createResendMailer("re_key", "mschools <hi@example.com>", url);
      expect(await send({ idempotencyKey: "key-1", ...email })).toBe("message-1");
      expect(requests[0]).toMatchObject({
        headers: { authorization: "Bearer re_key", "idempotency-key": "key-1" },
        body: { from: "mschools <hi@example.com>", ...email },
      });
      const again = () => send({ idempotencyKey: "key-1", ...email });
      await expect(again()).rejects.toMatchObject({
        message: "Resend answered 429 reason",
        isPermanent: false,
      });
      await expect(again()).rejects.toMatchObject({ isPermanent: true });
    });
  });

  it("sends the secret with an event", async () => {
    const message = { id: "1", type: "user.registered", occurredAt: "now", data: {} };
    await withServer([200, 403], async (url, requests) => {
      const send = createWebhookSender(url, "the-secret");
      await send(message);
      expect(requests[0]).toMatchObject({
        headers: { "x-webhook-secret": "the-secret" },
        body: message,
      });
      await expect(send(message)).rejects.toMatchObject({ isPermanent: false });
    });
  });
});
