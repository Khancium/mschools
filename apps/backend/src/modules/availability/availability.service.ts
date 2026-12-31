import { MAX_AVAILABILITY_EXCEPTIONS } from "@mschools/constants";
import {
  availabilityExceptions,
  bookingReservations,
  bookings,
  type Database,
  type Transaction,
  tutorAvailability,
  tutorProfiles,
} from "@mschools/database";
import type { TutorAvailability } from "@mschools/types";
import type { AvailabilityExceptionInput, AvailabilityInput } from "@mschools/validation";
import { and, asc, eq, gt, isNull, lt, sql } from "drizzle-orm";
import type { FastifyRequest } from "fastify";
import { currentAccount } from "../../middleware/authenticate.js";
import { assertOwnerOrAdmin } from "../../middleware/authorize.js";
import { AppError, notFound } from "../../utils/errors.js";
import { localDate, localToInstant } from "../../utils/time-zone.js";
import { changeAsTutor } from "../tutors/tutor-profile.service.js";
import { generateSlots, type Period } from "./slots.js";

export async function getAvailability(
  db: Database,
  request: FastifyRequest,
  tutorId: string,
): Promise<TutorAvailability> {
  assertOwnerOrAdmin(currentAccount(request), tutorId);
  const [profile] = await db.select().from(tutorProfiles).where(eq(tutorProfiles.userId, tutorId));
  if (!profile) throw notFound("Tutor not found");
  const today = localDate(Date.now(), profile.timeZone);
  const [weekly, exceptions] = await Promise.all([
    db
      .select()
      .from(tutorAvailability)
      .where(eq(tutorAvailability.tutorId, tutorId))
      .orderBy(asc(tutorAvailability.weekday), asc(tutorAvailability.startMinute)),
    db
      .select()
      .from(availabilityExceptions)
      .where(
        and(
          eq(availabilityExceptions.tutorId, tutorId),
          gt(availabilityExceptions.endsAt, new Date()),
        ),
      )
      .orderBy(asc(availabilityExceptions.startsAt)),
  ]);
  const { timeZone, bufferMinutes, minNoticeMinutes, maxAdvanceDays } = profile;
  return {
    timeZone,
    bufferMinutes,
    minNoticeMinutes,
    maxAdvanceDays,
    weekly: weekly
      .filter(({ validUntil }) => validUntil === null || validUntil >= today)
      .map(({ weekday, startMinute, endMinute }) => ({ weekday, startMinute, endMinute })),
    exceptions: exceptions.map(({ id, type, startsAt, endsAt, reason }) => ({
      id,
      type,
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      reason,
    })),
  };
}

const audit = { action: "availability.update", resourceType: "tutor_profile" };

/** Existing bookings stay as they are. */
export const saveAvailability = (
  db: Database,
  request: FastifyRequest,
  tutorId: string,
  { weekly, ...settings }: AvailabilityInput,
) =>
  changeAsTutor(db, request, tutorId, audit, async (tx) => {
    await tx.update(tutorProfiles).set(settings).where(eq(tutorProfiles.userId, tutorId));
    await tx.delete(tutorAvailability).where(eq(tutorAvailability.tutorId, tutorId));
    if (weekly.length > 0) {
      // The database default is the date in UTC, which can be tomorrow for the tutor.
      const validFrom = localDate(Date.now(), settings.timeZone);
      await tx
        .insert(tutorAvailability)
        .values(weekly.map((window) => ({ ...window, tutorId, validFrom })));
    }
  });

export const addException = (
  db: Database,
  request: FastifyRequest,
  tutorId: string,
  { type, start, end, reason }: AvailabilityExceptionInput,
) =>
  changeAsTutor(db, request, tutorId, audit, async (tx, { timeZone }) => {
    const startsAt = new Date(localToInstant(start.date, start.minute, timeZone));
    const endsAt = new Date(localToInstant(end.date, end.minute, timeZone));
    if (endsAt <= new Date() || endsAt <= startsAt) {
      throw new AppError(400, "VALIDATION_ERROR", "The request is invalid", [
        { location: "body", path: "/end", message: "The end must be in the future" },
      ]);
    }
    const count = await tx.$count(
      availabilityExceptions,
      and(
        eq(availabilityExceptions.tutorId, tutorId),
        gt(availabilityExceptions.endsAt, new Date()),
      ),
    );
    if (count >= MAX_AVAILABILITY_EXCEPTIONS) {
      throw new AppError(409, "TOO_MANY_EXCEPTIONS", "Remove some planned changes first");
    }
    await tx.insert(availabilityExceptions).values({ tutorId, type, startsAt, endsAt, reason });
  });

export const removeException = (
  db: Database,
  request: FastifyRequest,
  tutorId: string,
  exceptionId: string,
) =>
  changeAsTutor(db, request, tutorId, audit, async (tx) => {
    const removed = await tx
      .delete(availabilityExceptions)
      .where(
        and(
          eq(availabilityExceptions.id, exceptionId),
          eq(availabilityExceptions.tutorId, tutorId),
        ),
      )
      .returning({ id: availabilityExceptions.id });
    if (removed.length === 0) throw notFound("Planned change not found");
  });

/** The start of each lesson that students can book now, within the given period. */
export async function findSlots(
  db: Database | Transaction,
  tutor: typeof tutorProfiles.$inferSelect,
  durationMinutes: number,
  requested: Period,
): Promise<number[]> {
  const now = Date.now();
  const range = {
    start: Math.max(requested.start, now + tutor.minNoticeMinutes * 60_000),
    end: Math.min(requested.end, now + tutor.maxAdvanceDays * 86_400_000),
  };
  if (range.start >= range.end) return [];

  // Wide enough for a lesson and its buffer that begin at the very end.
  const from = new Date(range.start);
  const to = new Date(range.end + 86_400_000);
  const tutorId = tutor.userId;
  const weekly = await db
    .select()
    .from(tutorAvailability)
    .where(eq(tutorAvailability.tutorId, tutorId));
  const exceptions = await db
    .select()
    .from(availabilityExceptions)
    .where(
      and(
        eq(availabilityExceptions.tutorId, tutorId),
        lt(availabilityExceptions.startsAt, to),
        gt(availabilityExceptions.endsAt, from),
      ),
    );
  const reservations = await db
    .select({
      start: sql<number>`extract(epoch from lower(${bookingReservations.period})) * 1000`.mapWith(
        Number,
      ),
      end: sql<number>`extract(epoch from upper(${bookingReservations.period})) * 1000`.mapWith(
        Number,
      ),
    })
    .from(bookingReservations)
    .where(
      and(
        eq(bookingReservations.tutorId, tutorId),
        isNull(bookingReservations.releasedAt),
        sql`${bookingReservations.period} && tstzrange(${from.toISOString()}, ${to.toISOString()})`,
      ),
    );
  // Tutors can also be students of other tutors.
  const ownLessons = await db
    .select({ startsAt: bookings.startsAt, endsAt: bookings.endsAt })
    .from(bookings)
    .where(
      and(
        eq(bookings.studentId, tutorId),
        eq(bookings.status, "CONFIRMED"),
        lt(bookings.startsAt, to),
        gt(bookings.endsAt, from),
      ),
    );

  const toPeriod = ({ startsAt, endsAt }: { startsAt: Date; endsAt: Date }) => ({
    start: startsAt.getTime(),
    end: endsAt.getTime(),
  });
  return generateSlots({
    timeZone: tutor.timeZone,
    weekly,
    exceptions: exceptions.map((item) => ({ type: item.type, ...toPeriod(item) })),
    busy: [...reservations, ...ownLessons.map(toPeriod)],
    durationMinutes,
    bufferMinutes: tutor.bufferMinutes,
    range,
  });
}
