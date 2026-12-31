import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  pgTable,
  smallint,
  text,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./accounts.ts";
import { bytea, createdAt, instant, timestamps } from "./columns.ts";
import { availabilityExceptionType, calendarConnectionStatus, calendarProvider } from "./enums.ts";
import { tutorProfiles } from "./tutors.ts";

/** Overlapping windows are rejected by an exclusion constraint in a custom migration. */
export const tutorAvailability = pgTable(
  "tutor_availability",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tutorId: uuid("tutor_id")
      .notNull()
      .references(() => tutorProfiles.userId, { onDelete: "restrict" }),
    weekday: smallint("weekday").notNull(),
    startMinute: smallint("start_minute").notNull(),
    endMinute: smallint("end_minute").notNull(),
    validFrom: date("valid_from").notNull().defaultNow(),
    validUntil: date("valid_until"),
    ...timestamps(),
  },
  (t) => [
    index("tutor_availability_tutor_id_weekday_idx").on(t.tutorId, t.weekday),
    check("tutor_availability_weekday_check", sql`${t.weekday} between 1 and 7`),
    check(
      "tutor_availability_minutes_check",
      sql`${t.startMinute} >= 0 and ${t.endMinute} <= 1440 and ${t.endMinute} > ${t.startMinute}`,
    ),
    check("tutor_availability_validity_check", sql`${t.validUntil} >= ${t.validFrom}`),
  ],
).enableRLS();

export const availabilityExceptions = pgTable(
  "availability_exceptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tutorId: uuid("tutor_id")
      .notNull()
      .references(() => tutorProfiles.userId, { onDelete: "restrict" }),
    type: availabilityExceptionType("type").notNull(),
    startsAt: instant("starts_at").notNull(),
    endsAt: instant("ends_at").notNull(),
    reason: text("reason"),
    ...timestamps(),
  },
  (t) => [
    index("availability_exceptions_tutor_id_starts_at_idx").on(t.tutorId, t.startsAt),
    check("availability_exceptions_period_check", sql`${t.endsAt} > ${t.startsAt}`),
  ],
).enableRLS();

export const calendarConnections = pgTable(
  "calendar_connections",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    provider: calendarProvider("provider").notNull(),
    externalAccountId: text("external_account_id").notNull(),
    calendarId: text("calendar_id").notNull(),
    refreshTokenEncrypted: bytea("refresh_token_encrypted"),
    status: calendarConnectionStatus("status").notNull().default("ACTIVE"),
    lastSyncedAt: instant("last_synced_at"),
    ...timestamps(),
  },
  (t) => [unique("calendar_connections_user_id_provider_unique").on(t.userId, t.provider)],
).enableRLS();

export const calendarSyncLogs = pgTable(
  "calendar_sync_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    connectionId: uuid("connection_id")
      .notNull()
      .references(() => calendarConnections.id, { onDelete: "cascade" }),
    succeeded: boolean("succeeded").notNull(),
    eventsProcessed: integer("events_processed").notNull().default(0),
    errorCode: text("error_code"),
    createdAt: createdAt(),
  },
  (t) => [index("calendar_sync_logs_connection_id_idx").on(t.connectionId, t.createdAt)],
).enableRLS();
