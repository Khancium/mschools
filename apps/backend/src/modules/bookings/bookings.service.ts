import { ADMIN_CANCELLATION_REASONS, type BookingParty } from "@mschools/constants";
import {
  bookingEvents,
  bookingReservations,
  bookings,
  type Database,
  type Transaction,
  userProfiles,
} from "@mschools/database";
import type { CancelBookingInput, CreateBookingInput } from "@mschools/validation";
import { and, eq, gt, inArray, lt, or, sql } from "drizzle-orm";
import type { FastifyRequest } from "fastify";
import { currentAccount } from "../../middleware/authenticate.js";
import { recordAudit } from "../../services/audit.js";
import { calculatePrice, getMarkupBps } from "../../services/pricing.js";
import { AppError, forbidden, notFound } from "../../utils/errors.js";
import { bookingCancelled, bookingClosed, bookingConfirmed } from "../notifications/events.js";
import { findSlots } from "../availability/availability.service.js";
import { lockAccount } from "../users/users.repository.js";
import {
  allowedActions,
  type BookingRow,
  getCancellationNoticeMs,
  viewerOf,
} from "./bookings.repository.js";
import { findOffer } from "./offers.js";

const notOffered = () => notFound("This lesson is no longer offered");

/**
 * Books a free slot. Both people are locked first, always in the same order, so
 * simultaneous requests run in turn. The exclusion constraint on reservations
 * guards the tutor's time independently of this code.
 */
export async function createBooking(
  db: Database,
  request: FastifyRequest,
  input: CreateBookingInput,
): Promise<string> {
  const studentId = currentAccount(request).id;
  const known = await findOffer(db, input.serviceDurationId);
  if (!known) throw notOffered();
  const tutorId = known.tutor.userId;
  if (tutorId === studentId) throw forbidden("You cannot book your own lessons");

  return db.transaction(async (tx) => {
    for (const id of [studentId, tutorId].sort()) {
      const account = await lockAccount(tx, id);
      if (account?.status !== "ACTIVE") throw notOffered();
    }
    const offer = await findOffer(tx, input.serviceDurationId);
    if (!offer) throw notOffered();
    const { duration, service, tutor } = offer;

    const markupBps = await getMarkupBps(tx);
    const price = calculatePrice(duration.basePriceMinor, markupBps);
    if (price.studentPriceMinor !== input.expectedPriceMinor) {
      throw new AppError(409, "PRICE_CHANGED", "The price has changed. Check it and try again");
    }

    const start = Date.parse(input.startsAt);
    const [slot] = await findSlots(tx, tutor, duration.durationMinutes, { start, end: start + 1 });
    if (slot !== start) {
      throw new AppError(409, "SLOT_UNAVAILABLE", "This time is no longer available");
    }
    const startsAt = new Date(start);
    const endsAt = new Date(start + duration.durationMinutes * 60_000);
    await assertStudentIsFree(tx, studentId, startsAt, endsAt);
    if (duration.basePriceMinor === 0) await assertFirstTrial(tx, studentId, tutorId);

    const [profile] = await tx
      .select({ timeZone: userProfiles.timeZone })
      .from(userProfiles)
      .where(eq(userProfiles.userId, studentId));
    const [booking] = await tx
      .insert(bookings)
      .values({
        studentId,
        tutorId,
        serviceId: service.id,
        serviceDurationId: duration.id,
        status: "CONFIRMED",
        startsAt,
        endsAt,
        studentTimeZone: profile!.timeZone,
        studentNote: input.note,
        serviceTitle: service.title,
        durationMinutes: duration.durationMinutes,
        currency: service.currency,
        ...price,
        markupBps,
      })
      .returning({ id: bookings.id });
    const reservedUntil = new Date(endsAt.getTime() + tutor.bufferMinutes * 60_000);
    await tx.insert(bookingReservations).values({
      bookingId: booking!.id,
      tutorId,
      period: sql`tstzrange(${startsAt.toISOString()}, ${reservedUntil.toISOString()})`,
    });
    await tx
      .insert(bookingEvents)
      .values({ bookingId: booking!.id, toStatus: "CONFIRMED", actorId: studentId });
    await bookingConfirmed(tx, booking!.id);
    return booking!.id;
  });
}

/** Counts lessons that the student takes, and those the student teaches. */
async function assertStudentIsFree(
  tx: Transaction,
  studentId: string,
  startsAt: Date,
  endsAt: Date,
) {
  const overlapping = await tx.$count(
    bookings,
    and(
      or(eq(bookings.studentId, studentId), eq(bookings.tutorId, studentId)),
      eq(bookings.status, "CONFIRMED"),
      lt(bookings.startsAt, endsAt),
      gt(bookings.endsAt, startsAt),
    ),
  );
  if (overlapping > 0) {
    throw new AppError(409, "STUDENT_BUSY", "You already have a lesson at this time");
  }
}

/** One free trial with each tutor. A cancelled trial does not count. */
async function assertFirstTrial(tx: Transaction, studentId: string, tutorId: string) {
  const used = await tx.$count(
    bookings,
    and(
      eq(bookings.studentId, studentId),
      eq(bookings.tutorId, tutorId),
      eq(bookings.basePriceMinor, 0),
      inArray(bookings.status, ["CONFIRMED", "COMPLETED", "NO_SHOW"]),
    ),
  );
  if (used > 0) {
    throw new AppError(409, "TRIAL_USED", "You already had a free trial with this tutor");
  }
}

type Viewer = NonNullable<ReturnType<typeof viewerOf>>;
interface Change {
  status: BookingRow["status"];
  values?: Partial<typeof bookings.$inferInsert>;
  /** Frees the tutor's time. */
  release?: boolean;
}

/** Changes a locked booking, and records who did it. */
async function changeBooking(
  db: Database,
  request: FastifyRequest,
  id: string,
  decide: (booking: BookingRow, viewer: Viewer, noticeMs: number) => Change,
) {
  const actor = currentAccount(request);
  await db.transaction(async (tx) => {
    const [booking] = await tx.select().from(bookings).where(eq(bookings.id, id)).for("update");
    const viewer = booking && viewerOf(actor, booking);
    if (!viewer) throw notFound("Booking not found");
    if (booking.status !== "CONFIRMED") {
      throw new AppError(409, "INVALID_STATUS", "This booking can no longer be changed");
    }
    const change = decide(booking, viewer, await getCancellationNoticeMs(tx));
    await tx
      .update(bookings)
      .set({ ...change.values, status: change.status })
      .where(eq(bookings.id, id));
    if (change.release) {
      await tx
        .update(bookingReservations)
        .set({ releasedAt: new Date() })
        .where(eq(bookingReservations.bookingId, id));
    }
    await tx.insert(bookingEvents).values({
      bookingId: id,
      fromStatus: booking.status,
      toStatus: change.status,
      actorId: actor.id,
    });
    if (change.status === "COMPLETED") await bookingClosed(tx, id, "booking.completed");
    else if (change.status === "NO_SHOW") await bookingClosed(tx, id, "booking.no_show");
    else await bookingCancelled(tx, id, viewer);
    if (viewer === "ADMIN") {
      await recordAudit(tx, request, {
        action: "booking.update",
        resourceType: "booking",
        resourceId: id,
        metadata: { from: booking.status, to: change.status },
      });
    }
  });
}

export const cancelBooking = (
  db: Database,
  request: FastifyRequest,
  id: string,
  { reason, note }: CancelBookingInput,
) =>
  changeBooking(db, request, id, (booking, viewer, noticeMs) => {
    if (viewer !== "ADMIN" && ADMIN_CANCELLATION_REASONS.includes(reason)) {
      throw forbidden("Only an administrator can give this reason");
    }
    if (!allowedActions(booking, viewer, noticeMs).cancel) {
      throw new AppError(
        409,
        "CANCELLATION_TOO_LATE",
        `Lessons can be cancelled only until ${noticeMs / 3_600_000} hours before they start`,
      );
    }
    return {
      status: `CANCELLED_BY_${viewer}`,
      values: { cancellationReason: reason, cancellationNote: note },
      release: true,
    };
  });

export const completeBooking = (db: Database, request: FastifyRequest, id: string) =>
  changeBooking(db, request, id, (booking, viewer, noticeMs) => {
    if (viewer === "STUDENT") throw forbidden();
    if (!allowedActions(booking, viewer, noticeMs).complete) {
      throw new AppError(409, "LESSON_NOT_OVER", "The lesson is not over yet");
    }
    return { status: "COMPLETED" };
  });

/** Tutors report absent students. Administrators can report either side. */
export const reportNoShow = (
  db: Database,
  request: FastifyRequest,
  id: string,
  party: BookingParty,
) =>
  changeBooking(db, request, id, (booking, viewer, noticeMs) => {
    if (viewer === "STUDENT" || (viewer === "TUTOR" && party === "TUTOR")) throw forbidden();
    if (!allowedActions(booking, viewer, noticeMs).reportNoShow) {
      throw new AppError(409, "LESSON_NOT_STARTED", "The lesson has not started yet");
    }
    return { status: "NO_SHOW", values: { noShowParty: party } };
  });
