import { type NotificationResourceType, type OptionalEmail } from "@mschools/constants";
import {
  type Database,
  notificationDeliveries,
  notifications,
  type Transaction,
  userProfiles,
} from "@mschools/database";
import { type EmailPreferences, emailPreferencesSchema } from "@mschools/validation";
import { eq, inArray } from "drizzle-orm";

export interface ResourceRef {
  type: NotificationResourceType;
  id: string;
}

/** The content of the `data` column. */
export interface NotificationData {
  resource?: ResourceRef;
  aboutUserId?: string;
}

export interface Message {
  type: string;
  title: string;
  body: string;
  /** The same for everyone, or different for each recipient. */
  resource?: ResourceRef | ((userId: string) => ResourceRef);
  /** Someone else whose name is in the text. It is deleted with that person's account. */
  aboutUserId?: string;
  /** "always", a kind of email that users can switch off, or none. */
  email?: "always" | OptionalEmail;
  /** A user gets one notification for each key. */
  dedupeKey?: string;
}

const CHUNK = 500;

/** Everything is on until the user switches it off. */
export function readEmailPreferences(preferences: unknown): EmailPreferences {
  const saved = emailPreferencesSchema
    .partial()
    .safeParse((preferences as { email?: unknown } | null)?.email ?? {});
  return { bookings: true, courses: true, announcements: true, ...saved.data };
}

async function wantsEmail(tx: Transaction, userIds: string[], kind: "always" | OptionalEmail) {
  if (kind === "always") return new Set(userIds);
  const rows = await tx
    .select({ userId: userProfiles.userId, preferences: userProfiles.preferences })
    .from(userProfiles)
    .where(inArray(userProfiles.userId, userIds));
  return new Set(
    rows
      .filter(({ preferences }) => readEmailPreferences(preferences)[kind])
      .map(({ userId }) => userId),
  );
}

/**
 * Notifies users in the app, and queues emails. Call it inside the transaction of the
 * change, so neither exists without the other. The worker sends the emails later.
 */
export async function notify(tx: Transaction, userIds: string[], message: Message) {
  const { type, title, body, resource, aboutUserId, email, dedupeKey } = message;
  for (let start = 0; start < userIds.length; start += CHUNK) {
    const recipients = userIds.slice(start, start + CHUNK);
    const added = await tx
      .insert(notifications)
      .values(
        recipients.map((userId) => {
          const data: NotificationData = {
            ...(resource && {
              resource: typeof resource === "function" ? resource(userId) : resource,
            }),
            ...(aboutUserId && { aboutUserId }),
          };
          return { userId, type, title, body, data, dedupeKey: dedupeKey ?? null };
        }),
      )
      .onConflictDoNothing()
      .returning({ id: notifications.id, userId: notifications.userId });
    if (!email || added.length === 0) continue;
    const willing = await wantsEmail(
      tx,
      added.map(({ userId }) => userId),
      email,
    );
    const deliveries = added
      .filter(({ userId }) => willing.has(userId))
      .map(({ id }) => ({
        notificationId: id,
        channel: "EMAIL" as const,
        nextAttemptAt: new Date(),
      }));
    if (deliveries.length > 0) await tx.insert(notificationDeliveries).values(deliveries);
  }
}

export async function getEmailPreferences(db: Database, userId: string) {
  const [row] = await db
    .select({ preferences: userProfiles.preferences })
    .from(userProfiles)
    .where(eq(userProfiles.userId, userId));
  return readEmailPreferences(row?.preferences);
}
