import { sql } from "drizzle-orm";
import {
  bigint,
  char,
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  smallint,
  text,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./accounts.ts";
import { createdAt, instant, timestamps, tstzrange } from "./columns.ts";
import { bookingCancellationReason, bookingParty, bookingStatus } from "./enums.ts";
import { serviceDurations, tutorProfiles, tutorServices } from "./tutors.ts";

/** Scheduling records with price snapshots. They hold no payment state. */
export const bookings = pgTable(
  "bookings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bookingNumber: bigint("booking_number", { mode: "number" })
      .notNull()
      .generatedAlwaysAsIdentity()
      .unique(),
    studentId: uuid("student_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    tutorId: uuid("tutor_id")
      .notNull()
      .references(() => tutorProfiles.userId, { onDelete: "restrict" }),
    serviceId: uuid("service_id").notNull(),
    serviceDurationId: uuid("service_duration_id").notNull(),
    status: bookingStatus("status").notNull().default("DRAFT"),
    startsAt: instant("starts_at").notNull(),
    endsAt: instant("ends_at").notNull(),
    studentTimeZone: text("student_time_zone").notNull(),
    studentNote: text("student_note"),
    serviceTitle: text("service_title").notNull(),
    durationMinutes: smallint("duration_minutes").notNull(),
    currency: char("currency", { length: 3 }).notNull(),
    basePriceMinor: bigint("base_price_minor", { mode: "number" }).notNull(),
    markupBps: integer("markup_bps").notNull(),
    markupMinor: bigint("markup_minor", { mode: "number" }).notNull(),
    studentPriceMinor: bigint("student_price_minor", { mode: "number" }).notNull(),
    cancellationReason: bookingCancellationReason("cancellation_reason"),
    cancellationNote: text("cancellation_note"),
    noShowParty: bookingParty("no_show_party"),
    ...timestamps(),
  },
  (t) => [
    foreignKey({
      name: "bookings_service_fk",
      columns: [t.serviceId, t.tutorId],
      foreignColumns: [tutorServices.id, tutorServices.tutorId],
    }).onDelete("restrict"),
    foreignKey({
      name: "bookings_service_duration_fk",
      columns: [t.serviceDurationId, t.serviceId],
      foreignColumns: [serviceDurations.id, serviceDurations.serviceId],
    }).onDelete("restrict"),
    index("bookings_student_id_starts_at_idx").on(t.studentId, t.startsAt),
    index("bookings_tutor_id_starts_at_idx").on(t.tutorId, t.startsAt),
    index("bookings_status_starts_at_idx").on(t.status, t.startsAt),
    index("bookings_service_id_idx").on(t.serviceId),
    index("bookings_service_duration_id_idx").on(t.serviceDurationId),
    check("bookings_not_self_check", sql`${t.studentId} <> ${t.tutorId}`),
    check(
      "bookings_period_check",
      sql`${t.durationMinutes} > 0 and ${t.endsAt} = ${t.startsAt} + ${t.durationMinutes} * interval '1 minute'`,
    ),
    check("bookings_currency_check", sql`${t.currency} ~ '^[A-Z]{3}$'`),
    check(
      "bookings_base_price_check",
      sql`${t.basePriceMinor} >= 0 and ${t.markupBps} between 0 and 10000`,
    ),
    check(
      "bookings_markup_check",
      sql`${t.markupMinor} = (${t.basePriceMinor} * ${t.markupBps} + 5000) / 10000`,
    ),
    check(
      "bookings_student_price_check",
      sql`${t.studentPriceMinor} = ${t.basePriceMinor} + ${t.markupMinor}`,
    ),
    check(
      "bookings_cancellation_check",
      sql`(${t.status} in ('CANCELLED_BY_STUDENT', 'CANCELLED_BY_TUTOR', 'CANCELLED_BY_ADMIN')) = (${t.cancellationReason} is not null)`,
    ),
    check(
      "bookings_no_show_check",
      sql`(${t.status} = 'NO_SHOW') = (${t.noShowParty} is not null)`,
    ),
  ],
).enableRLS();

/**
 * The single place where a tutor's time is held. A custom migration adds the
 * exclusion constraint that prevents double booking.
 */
export const bookingReservations = pgTable(
  "booking_reservations",
  {
    bookingId: uuid("booking_id")
      .primaryKey()
      .references(() => bookings.id, { onDelete: "restrict" }),
    tutorId: uuid("tutor_id")
      .notNull()
      .references(() => tutorProfiles.userId, { onDelete: "restrict" }),
    period: tstzrange("period").notNull(),
    releasedAt: instant("released_at"),
    ...timestamps(),
  },
  (t) => [
    index("booking_reservations_tutor_id_idx").on(t.tutorId),
    check(
      "booking_reservations_period_check",
      sql`not isempty(${t.period}) and not lower_inf(${t.period}) and not upper_inf(${t.period})`,
    ),
  ],
).enableRLS();

export const bookingEvents = pgTable(
  "booking_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bookingId: uuid("booking_id")
      .notNull()
      .references(() => bookings.id, { onDelete: "restrict" }),
    fromStatus: bookingStatus("from_status"),
    toStatus: bookingStatus("to_status").notNull(),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "restrict" }),
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [
    index("booking_events_booking_id_idx").on(t.bookingId, t.createdAt),
    index("booking_events_actor_id_idx").on(t.actorId),
  ],
).enableRLS();
