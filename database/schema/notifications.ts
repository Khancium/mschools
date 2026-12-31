import { sql } from "drizzle-orm";
import { index, jsonb, pgTable, smallint, text, unique, uuid } from "drizzle-orm/pg-core";
import { users } from "./accounts.ts";
import { instant, timestamps } from "./columns.ts";
import { deliveryStatus, notificationChannel } from "./enums.ts";

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    type: text("type").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    data: jsonb("data").notNull().default({}),
    dedupeKey: text("dedupe_key"),
    readAt: instant("read_at"),
    ...timestamps(),
  },
  (t) => [
    unique("notifications_user_id_dedupe_key_unique").on(t.userId, t.dedupeKey),
    index("notifications_user_id_created_at_idx").on(t.userId, t.createdAt.desc()),
    index("notifications_unread_idx")
      .on(t.userId)
      .where(sql`${t.readAt} is null`),
  ],
).enableRLS();

export const notificationDeliveries = pgTable(
  "notification_deliveries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    notificationId: uuid("notification_id")
      .notNull()
      .references(() => notifications.id, { onDelete: "cascade" }),
    channel: notificationChannel("channel").notNull(),
    status: deliveryStatus("status").notNull().default("PENDING"),
    attempts: smallint("attempts").notNull().default(0),
    nextAttemptAt: instant("next_attempt_at"),
    sentAt: instant("sent_at"),
    providerMessageId: text("provider_message_id"),
    lastError: text("last_error"),
    ...timestamps(),
  },
  (t) => [
    unique("notification_deliveries_notification_id_channel_unique").on(
      t.notificationId,
      t.channel,
    ),
    index("notification_deliveries_pending_idx")
      .on(t.nextAttemptAt)
      .where(sql`${t.status} = 'PENDING'`),
  ],
).enableRLS();
