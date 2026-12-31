import type { AdminRole } from "@mschools/constants";
import {
  bookings,
  courseEnrollments,
  courses,
  type Transaction,
  userProfiles,
  userRoles,
  users,
} from "@mschools/database";
import { and, eq, inArray } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { recordAutomationEvent } from "../../services/automation.js";
import { notify } from "./notify.js";

/**
 * What happens on the platform, and who hears about it. Every function runs inside the
 * transaction of the change. Reasons and notes are left out of the texts, because
 * emails cannot be erased: people read those in the app.
 */

export async function accountRegistered(tx: Transaction, userId: string) {
  await notify(tx, [userId], {
    type: "account.registered",
    title: "Welcome to mschools",
    body: "Your account is ready. You can now find a tutor or start a course.",
    email: "always",
  });
  await recordAutomationEvent(tx, "user.registered", { userId });
}

export const accountSuspended = (tx: Transaction, userId: string) =>
  notify(tx, [userId], {
    type: "account.suspended",
    title: "Your account is suspended",
    body: "You cannot use mschools for now. Contact support for help.",
    email: "always",
  });

export const accountReactivated = (tx: Transaction, userId: string) =>
  notify(tx, [userId], {
    type: "account.reactivated",
    title: "Your account is active again",
    body: "You can use mschools as before.",
    email: "always",
  });

const roleName: Record<AdminRole, string> = { ADMIN: "an admin", SUPER_ADMIN: "a superadmin" };

export const adminRoleChanged = (
  tx: Transaction,
  userId: string,
  role: AdminRole,
  isGranted: boolean,
) =>
  notify(tx, [userId], {
    type: isGranted ? "account.role_granted" : "account.role_revoked",
    title: isGranted ? `You are now ${roleName[role]}` : `You are no longer ${roleName[role]}`,
    body: "A superadmin changed the roles of your account.",
    email: "always",
  });

interface ApplicationRef {
  id: string;
  userId: string;
  applicationNumber: number;
}

const reviewers = async (tx: Transaction) => {
  const rows = await tx
    .selectDistinct({ id: users.id })
    .from(users)
    .innerJoin(userRoles, eq(userRoles.userId, users.id))
    .where(and(eq(users.status, "ACTIVE"), inArray(userRoles.role, ["ADMIN", "SUPER_ADMIN"])));
  return rows.map(({ id }) => id);
};

export async function applicationSubmitted(
  tx: Transaction,
  { id, userId, applicationNumber }: ApplicationRef,
) {
  await notify(tx, [userId], {
    type: "application.received",
    title: "We received your application",
    body: `Application ${applicationNumber} to become a tutor is waiting for review.`,
    resource: { type: "application", id },
    email: "always",
  });
  await notify(tx, await reviewers(tx), {
    type: "application.submitted",
    title: "New tutor application",
    body: `Application ${applicationNumber} is waiting for review.`,
    resource: { type: "application_review", id },
    email: "always",
  });
  await recordAutomationEvent(tx, "application.submitted", { applicationId: id });
}

export const applicationReviewStarted = (tx: Transaction, { id, userId }: ApplicationRef) =>
  notify(tx, [userId], {
    type: "application.under_review",
    title: "Your application is under review",
    body: "An administrator has started to review your application.",
    resource: { type: "application", id },
  });

export const applicationInfoRequested = (tx: Transaction, { id, userId }: ApplicationRef) =>
  notify(tx, [userId], {
    type: "application.info_requested",
    title: "We have a question about your application",
    body: "Open your application to read the question and answer it.",
    resource: { type: "application", id },
    email: "always",
  });

export const applicationInfoAnswered = (
  tx: Transaction,
  { id, applicationNumber }: ApplicationRef,
  reviewerId: string,
) =>
  notify(tx, [reviewerId], {
    type: "application.info_answered",
    title: "An applicant answered your question",
    body: `Application ${applicationNumber} has a new answer.`,
    resource: { type: "application_review", id },
    email: "always",
  });

export async function applicationDecided(
  tx: Transaction,
  { id, userId }: ApplicationRef,
  isApproved: boolean,
) {
  await notify(
    tx,
    [userId],
    isApproved
      ? {
          type: "application.approved",
          title: "You are now a tutor",
          body: "Your application is approved. Complete your tutor profile, then add services and availability.",
          resource: { type: "tutor_profile", id: userId },
          email: "always",
        }
      : {
          type: "application.rejected",
          title: "Your application was not accepted",
          body: "Open your application to read the reason. You can apply again.",
          resource: { type: "application", id },
          email: "always",
        },
  );
  const type = isApproved ? "application.approved" : "application.rejected";
  await recordAutomationEvent(tx, type, { applicationId: id });
}

const studentProfile = alias(userProfiles, "student_profile");
const tutorProfile = alias(userProfiles, "tutor_profile");

async function loadBooking(tx: Transaction, bookingId: string) {
  const [row] = await tx
    .select({
      booking: bookings,
      student: { name: studentProfile.fullName, timeZone: studentProfile.timeZone },
      tutor: { name: tutorProfile.fullName, timeZone: tutorProfile.timeZone },
    })
    .from(bookings)
    .innerJoin(studentProfile, eq(studentProfile.userId, bookings.studentId))
    .innerJoin(tutorProfile, eq(tutorProfile.userId, bookings.tutorId))
    .where(eq(bookings.id, bookingId));
  const { booking, student, tutor } = row!;
  return {
    booking,
    /** Each side with the other person's name and their own clock. */
    sides: {
      STUDENT: { userId: booking.studentId, timeZone: student.timeZone, other: tutor.name },
      TUTOR: { userId: booking.tutorId, timeZone: tutor.timeZone, other: student.name },
    },
  };
}

const formatTime = (time: Date, timeZone: string) =>
  `${new Intl.DateTimeFormat("en-GB", {
    timeZone,
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(time)} (${timeZone})`;

type Side = "STUDENT" | "TUTOR";

/** Tells one or both sides about a booking, each in their own time zone. */
async function notifyAboutBooking(
  tx: Transaction,
  bookingId: string,
  type: string,
  sides: Side[],
  title: (side: Side) => string,
  dedupeKey?: string,
) {
  const loaded = await loadBooking(tx, bookingId);
  const { booking } = loaded;
  for (const side of sides) {
    const { userId, timeZone, other } = loaded.sides[side];
    await notify(tx, [userId], {
      type,
      title: title(side),
      body: `${booking.serviceTitle} with ${other}, ${formatTime(booking.startsAt, timeZone)}.`,
      resource: { type: "booking", id: bookingId },
      aboutUserId: side === "STUDENT" ? booking.tutorId : booking.studentId,
      email: "bookings",
      ...(dedupeKey && { dedupeKey }),
    });
  }
  return booking;
}

const bookingData = ({ id, startsAt, durationMinutes, status }: typeof bookings.$inferSelect) => ({
  bookingId: id,
  startsAt: startsAt.toISOString(),
  durationMinutes,
  status,
});

export async function bookingConfirmed(tx: Transaction, bookingId: string) {
  const booking = await notifyAboutBooking(
    tx,
    bookingId,
    "booking.confirmed",
    ["STUDENT", "TUTOR"],
    (side) => (side === "STUDENT" ? "Your lesson is booked" : "New lesson booked"),
  );
  await recordAutomationEvent(tx, "booking.confirmed", bookingData(booking));
}

/** Whoever cancelled knows already. After an administrator, both sides are told. */
export async function bookingCancelled(tx: Transaction, bookingId: string, by: Side | "ADMIN") {
  const sides = (["STUDENT", "TUTOR"] as const).filter((side) => side !== by);
  const booking = await notifyAboutBooking(
    tx,
    bookingId,
    "booking.cancelled",
    sides,
    () => "A lesson was cancelled",
  );
  await recordAutomationEvent(tx, "booking.cancelled", bookingData(booking));
}

export async function bookingClosed(
  tx: Transaction,
  bookingId: string,
  type: "booking.completed" | "booking.no_show",
) {
  const { booking } = await loadBooking(tx, bookingId);
  await recordAutomationEvent(tx, type, bookingData(booking));
}

export const bookingReminder = (tx: Transaction, bookingId: string) =>
  notifyAboutBooking(
    tx,
    bookingId,
    "booking.reminder",
    ["STUDENT", "TUTOR"],
    () => "Your lesson is coming up",
    `booking.reminder:${bookingId}`,
  );

/** Returning to a course after leaving it is not announced again. */
export async function courseEnrolled(tx: Transaction, enrollmentId: string) {
  const [row] = await tx
    .select({
      courseId: courses.id,
      title: courses.title,
      tutorId: courses.creatorId,
      studentId: courseEnrollments.studentId,
      studentName: userProfiles.fullName,
    })
    .from(courseEnrollments)
    .innerJoin(courses, eq(courses.id, courseEnrollments.courseId))
    .innerJoin(userProfiles, eq(userProfiles.userId, courseEnrollments.studentId))
    .where(eq(courseEnrollments.id, enrollmentId));
  const { courseId, title, tutorId, studentId, studentName } = row!;
  const dedupeKey = `course.enrolled:${enrollmentId}`;
  await notify(tx, [studentId], {
    type: "course.enrolled",
    title: `You are enrolled in ${title}`,
    body: "Follow the lessons at your own pace.",
    resource: { type: "enrollment", id: enrollmentId },
    email: "courses",
    dedupeKey,
  });
  await notify(tx, [tutorId], {
    type: "course.student_joined",
    title: `New student in ${title}`,
    body: `${studentName} enrolled in your course.`,
    resource: { type: "course", id: courseId },
    aboutUserId: studentId,
    dedupeKey,
  });
  await recordAutomationEvent(tx, "course.enrolled", { courseId, enrollmentId });
}

type CourseRef = Pick<typeof courses.$inferSelect, "id" | "title" | "creatorId">;

/** At most once a day for each course, however many lessons are added. */
export async function courseUpdated(tx: Transaction, { id, title }: CourseRef) {
  const students = await tx
    .select({ enrollmentId: courseEnrollments.id, userId: courseEnrollments.studentId })
    .from(courseEnrollments)
    .where(
      and(
        eq(courseEnrollments.courseId, id),
        inArray(courseEnrollments.status, ["ACTIVE", "COMPLETED"]),
      ),
    );
  const day = new Date().toISOString().slice(0, 10);
  const enrollments = new Map(students.map(({ userId, enrollmentId }) => [userId, enrollmentId]));
  await notify(tx, [...enrollments.keys()], {
    type: "course.updated",
    title: `New lessons in ${title}`,
    body: "The tutor added to your course.",
    resource: (userId) => ({ type: "enrollment", id: enrollments.get(userId)! }),
    email: "courses",
    dedupeKey: `course.updated:${id}:${day}`,
  });
}

export const coursePublished = (tx: Transaction, { id }: CourseRef) =>
  recordAutomationEvent(tx, "course.published", { courseId: id });

export const courseModerated = (
  tx: Transaction,
  { id, title, creatorId }: CourseRef,
  isHidden: boolean,
) =>
  notify(tx, [creatorId], {
    type: isHidden ? "course.hidden" : "course.shown",
    title: isHidden ? `${title} was hidden` : `${title} is visible again`,
    body: isHidden
      ? "An administrator closed this course to students. Open it to read the reason."
      : "Students can use this course as before.",
    resource: { type: "course", id },
    email: "always",
  });

export const courseAccessChanged = (
  tx: Transaction,
  studentId: string,
  courseTitle: string,
  enrollmentId: string,
  hasAccess: boolean,
) =>
  notify(tx, [studentId], {
    type: hasAccess ? "course.access_restored" : "course.access_removed",
    title: hasAccess ? `You can use ${courseTitle} again` : `Your access to ${courseTitle} ended`,
    body: hasAccess ? "Your progress is kept." : "The tutor or an administrator removed it.",
    ...(hasAccess && { resource: { type: "enrollment" as const, id: enrollmentId } }),
    email: "courses",
  });
