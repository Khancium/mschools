import {
  bookingEvents,
  bookings,
  type Database,
  platformSettings,
  type Transaction,
  tutorProfiles,
  userProfiles,
  users,
} from "@mschools/database";
import type { Booking, BookingSummary } from "@mschools/types";
import {
  type AdminBookingListQuery,
  type BookingListQuery,
  PLATFORM_SETTINGS,
} from "@mschools/validation";
import { and, asc, desc, eq, gt, ilike, lte, ne, or, type SQL, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { isAdmin } from "../../middleware/authorize.js";
import { escapeLike } from "../../utils/sql.js";
import type { Account } from "../auth/auth.repository.js";

export type BookingRow = typeof bookings.$inferSelect;

const studentProfile = alias(userProfiles, "student_profile");
const tutorUserProfile = alias(userProfiles, "tutor_user_profile");
const studentUser = alias(users, "student_user");
const tutorUser = alias(users, "tutor_user");

const summaryColumns = {
  id: bookings.id,
  bookingNumber: bookings.bookingNumber,
  status: bookings.status,
  startsAt: bookings.startsAt,
  endsAt: bookings.endsAt,
  durationMinutes: bookings.durationMinutes,
  serviceTitle: bookings.serviceTitle,
  studentName: studentProfile.fullName,
  tutorName: tutorUserProfile.fullName,
};

async function listBookings(
  db: Database,
  where: SQL | undefined,
  orderBy: SQL[],
  { page, pageSize }: { page: number; pageSize: number },
): Promise<{ bookings: BookingSummary[]; total: number }> {
  const [rows, counted] = await Promise.all([
    db
      .select(summaryColumns)
      .from(bookings)
      .innerJoin(studentProfile, eq(studentProfile.userId, bookings.studentId))
      .innerJoin(tutorUserProfile, eq(tutorUserProfile.userId, bookings.tutorId))
      .innerJoin(studentUser, eq(studentUser.id, bookings.studentId))
      .innerJoin(tutorUser, eq(tutorUser.id, bookings.tutorId))
      .where(where)
      .orderBy(...orderBy, asc(bookings.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(bookings)
      .innerJoin(studentProfile, eq(studentProfile.userId, bookings.studentId))
      .innerJoin(tutorUserProfile, eq(tutorUserProfile.userId, bookings.tutorId))
      .innerJoin(studentUser, eq(studentUser.id, bookings.studentId))
      .innerJoin(tutorUser, eq(tutorUser.id, bookings.tutorId))
      .where(where),
  ]);
  return {
    bookings: rows.map((row) => ({
      ...row,
      startsAt: row.startsAt.toISOString(),
      endsAt: row.endsAt.toISOString(),
    })),
    total: counted[0]?.total ?? 0,
  };
}

/** Upcoming lessons are confirmed and not over. Everything else is in the past list. */
export function listOwnBookings(db: Database, userId: string, query: BookingListQuery) {
  const own = eq(query.role === "tutor" ? bookings.tutorId : bookings.studentId, userId);
  const now = new Date();
  return query.period === "upcoming"
    ? listBookings(
        db,
        and(own, eq(bookings.status, "CONFIRMED"), gt(bookings.endsAt, now)),
        [asc(bookings.startsAt)],
        query,
      )
    : listBookings(
        db,
        and(own, or(ne(bookings.status, "CONFIRMED"), lte(bookings.endsAt, now))),
        [desc(bookings.startsAt)],
        query,
      );
}

export function listAllBookings(db: Database, query: AdminBookingListQuery) {
  const { search, status } = query;
  const pattern = search && `%${escapeLike(search)}%`;
  const where = and(
    status && eq(bookings.status, status),
    pattern
      ? or(
          ilike(studentProfile.fullName, pattern),
          ilike(tutorUserProfile.fullName, pattern),
          ilike(studentUser.email, pattern),
          ilike(tutorUser.email, pattern),
          eq(sql`${bookings.bookingNumber}::text`, search!),
        )
      : undefined,
  );
  return listBookings(db, where, [desc(bookings.startsAt)], query);
}

export async function getCancellationNoticeMs(db: Database | Transaction): Promise<number> {
  const key = "booking.cancellation_notice_minutes";
  const [row] = await db
    .select({ value: platformSettings.value })
    .from(platformSettings)
    .where(eq(platformSettings.key, key));
  return PLATFORM_SETTINGS[key].parse(row?.value) * 60_000;
}

/** Participants keep that role even when they are administrators. */
export function viewerOf(account: Account, booking: Pick<BookingRow, "studentId" | "tutorId">) {
  if (account.id === booking.studentId) return "STUDENT";
  if (account.id === booking.tutorId) return "TUTOR";
  return isAdmin(account) ? "ADMIN" : null;
}

/** Undefined if the booking does not exist, or is none of the account's business. */
export async function findBooking(
  db: Database,
  account: Account,
  id: string,
): Promise<Booking | undefined> {
  const [found] = await db
    .select({
      row: bookings,
      studentName: studentProfile.fullName,
      tutorName: tutorUserProfile.fullName,
      tutorSlug: tutorProfiles.slug,
    })
    .from(bookings)
    .innerJoin(studentProfile, eq(studentProfile.userId, bookings.studentId))
    .innerJoin(tutorUserProfile, eq(tutorUserProfile.userId, bookings.tutorId))
    .innerJoin(tutorProfiles, eq(tutorProfiles.userId, bookings.tutorId))
    .where(eq(bookings.id, id));
  const viewer = found && viewerOf(account, found.row);
  if (!viewer) return undefined;

  const [events, noticeMs] = await Promise.all([
    db
      .select({
        id: bookingEvents.id,
        toStatus: bookingEvents.toStatus,
        actorName: userProfiles.fullName,
        createdAt: bookingEvents.createdAt,
      })
      .from(bookingEvents)
      .leftJoin(userProfiles, eq(userProfiles.userId, bookingEvents.actorId))
      .where(eq(bookingEvents.bookingId, id))
      .orderBy(asc(bookingEvents.createdAt)),
    getCancellationNoticeMs(db),
  ]);
  const { row, ...names } = found;
  const allowed = allowedActions(row, viewer, noticeMs);
  return {
    id: row.id,
    bookingNumber: row.bookingNumber,
    status: row.status,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    durationMinutes: row.durationMinutes,
    serviceTitle: row.serviceTitle,
    ...names,
    viewer,
    studentNote: row.studentNote,
    currency: row.currency,
    studentPriceMinor: row.studentPriceMinor,
    basePriceMinor: viewer === "STUDENT" ? null : row.basePriceMinor,
    cancellationReason: row.cancellationReason,
    cancellationNote: row.cancellationNote,
    noShowParty: row.noShowParty,
    cancelUntil: new Date(row.startsAt.getTime() - noticeMs).toISOString(),
    actions: allowed,
    events: events.map((event) => ({ ...event, createdAt: event.createdAt.toISOString() })),
  };
}

/** The transition rules of docs/DATABASE_SCHEMA.md, section 5. */
export function allowedActions(
  { status, startsAt, endsAt }: Pick<BookingRow, "status" | "startsAt" | "endsAt">,
  viewer: Booking["viewer"],
  noticeMs: number,
): Booking["actions"] {
  const now = Date.now();
  const isConfirmed = status === "CONFIRMED";
  const canReport = isConfirmed && viewer !== "STUDENT";
  return {
    cancel: isConfirmed && (viewer === "ADMIN" || now <= startsAt.getTime() - noticeMs),
    complete: canReport && now >= endsAt.getTime(),
    reportNoShow: canReport && now >= startsAt.getTime(),
  };
}
