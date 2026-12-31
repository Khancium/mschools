import {
  availabilityExceptions,
  bookings,
  calendarConnections,
  courseEnrollments,
  courses,
  type Database,
  notifications,
  type Transaction,
  tutorApplicationEvents,
  tutorApplicationInfoRequests,
  tutorApplicationNotes,
  tutorApplications,
  tutorAvailability,
  tutorDocuments,
  tutorLanguages,
  tutorProfiles,
  tutorQualifications,
  tutorServices,
  tutorSpecializations,
  userProfiles,
  userRoles,
  users,
} from "@mschools/database";
import { and, eq, gt, inArray, isNotNull, or, sql } from "drizzle-orm";
import type { FastifyRequest } from "fastify";
import { currentAccount } from "../../middleware/authenticate.js";
import { recordAudit } from "../../services/audit.js";
import type { FileStorage } from "../../services/file-storage.js";
import type { DeleteIdentity } from "../../services/supabase-admin.js";
import { AppError } from "../../utils/errors.js";
import { lockAccount } from "./users.repository.js";

/**
 * Erases personal data and removes the sign-in identity. The user row stays, so
 * bookings and audit history keep a valid, anonymous reference.
 */
export async function deleteOwnAccount(
  db: Database,
  request: FastifyRequest,
  deleteIdentity: DeleteIdentity,
  storage: FileStorage,
) {
  const userId = currentAccount(request).id;

  await db.transaction(async (tx) => {
    const account = await lockAccount(tx, userId);
    if (account?.status !== "ACTIVE") {
      throw new AppError(403, "ACCOUNT_INACTIVE", "This account is not active");
    }
    if (account.roles.some((role) => role === "ADMIN" || role === "SUPER_ADMIN")) {
      throw new AppError(
        409,
        "ADMIN_ROLE_HELD",
        "A superadmin must remove your admin role before you can delete your account",
      );
    }
    const upcoming = await tx.$count(
      bookings,
      and(
        or(eq(bookings.studentId, userId), eq(bookings.tutorId, userId)),
        inArray(bookings.status, ["PENDING_CONFIRMATION", "CONFIRMED"]),
        gt(bookings.endsAt, sql`now()`),
      ),
    );
    if (upcoming > 0) {
      throw new AppError(409, "UPCOMING_BOOKINGS", "Cancel your upcoming lessons first");
    }

    await recordAudit(tx, request, {
      action: "account.delete",
      resourceType: "user",
      resourceId: userId,
    });
    const documentPaths = await eraseApplications(tx, userId);
    await eraseTutorProfile(tx, userId);
    await tx.update(bookings).set({ studentNote: null }).where(eq(bookings.studentId, userId));
    await tx
      .update(courseEnrollments)
      .set({ status: "WITHDRAWN" })
      .where(
        and(
          eq(courseEnrollments.studentId, userId),
          inArray(courseEnrollments.status, ["ACTIVE", "COMPLETED"]),
        ),
      );
    // Students of the courses keep their access.
    await tx.update(courses).set({ status: "ARCHIVED" }).where(eq(courses.creatorId, userId));
    // Including those of other people that mention this person by name.
    await tx
      .delete(notifications)
      .where(
        or(
          eq(notifications.userId, userId),
          sql`${notifications.data} ->> 'aboutUserId' = ${userId}`,
        ),
      );
    await tx.delete(calendarConnections).where(eq(calendarConnections.userId, userId));
    await tx.delete(userRoles).where(eq(userRoles.userId, userId));
    const [profile] = await tx
      .select({ avatarPath: userProfiles.avatarPath })
      .from(userProfiles)
      .where(eq(userProfiles.userId, userId));
    await tx
      .update(userProfiles)
      .set({
        fullName: "Deleted user",
        countryCode: null,
        city: null,
        phone: null,
        avatarPath: null,
        timeZone: "UTC",
        preferences: {},
      })
      .where(eq(userProfiles.userId, userId));
    await tx
      .update(users)
      .set({ email: null, status: "DEACTIVATED", anonymizedAt: new Date(), lastSeenAt: null })
      .where(eq(users.id, userId));

    // Outside systems come last, so a failure undoes the changes above and the
    // user can try again. Removing a missing file is not an error.
    await storage.remove("tutor-documents", documentPaths);
    await storage.remove("avatars", profile?.avatarPath ? [profile.avatarPath] : []);
    await deleteIdentity(userId);
  });
}

/** Returns the stored files that must be removed. */
async function eraseApplications(tx: Transaction, userId: string): Promise<string[]> {
  const applications = await tx
    .select({ id: tutorApplications.id, status: tutorApplications.status })
    .from(tutorApplications)
    .where(eq(tutorApplications.userId, userId));
  if (applications.length === 0) return [];

  const ids = applications.map(({ id }) => id);
  await tx.delete(tutorApplicationNotes).where(inArray(tutorApplicationNotes.applicationId, ids));
  await tx
    .delete(tutorApplicationInfoRequests)
    .where(inArray(tutorApplicationInfoRequests.applicationId, ids));

  const documents = await tx
    .delete(tutorDocuments)
    .where(inArray(tutorDocuments.applicationId, ids))
    .returning({ storagePath: tutorDocuments.storagePath });

  const open = applications.filter(({ status }) =>
    ["DRAFT", "PENDING", "UNDER_REVIEW"].includes(status),
  );
  if (open.length > 0) {
    await tx.insert(tutorApplicationEvents).values(
      open.map(({ id, status }) => ({
        applicationId: id,
        fromStatus: status,
        toStatus: "WITHDRAWN" as const,
        actorId: userId,
      })),
    );
    await tx
      .update(tutorApplications)
      .set({ status: "WITHDRAWN" })
      .where(
        inArray(
          tutorApplications.id,
          open.map(({ id }) => id),
        ),
      );
  }

  await tx
    .update(tutorApplications)
    .set({
      fullName: null,
      dateOfBirth: null,
      countryCode: null,
      city: null,
      phone: null,
      photoPath: null,
      teaching: {},
      education: [],
      preferences: {},
      biography: null,
      erasedAt: new Date(),
    })
    .where(inArray(tutorApplications.id, ids));
  await tx
    .update(tutorApplications)
    .set({ decisionReason: "Erased" })
    .where(and(inArray(tutorApplications.id, ids), isNotNull(tutorApplications.decisionReason)));
  return documents.map(({ storagePath }) => storagePath);
}

async function eraseTutorProfile(tx: Transaction, userId: string) {
  await tx.delete(tutorQualifications).where(eq(tutorQualifications.tutorId, userId));
  await tx.delete(tutorLanguages).where(eq(tutorLanguages.tutorId, userId));
  await tx.delete(tutorSpecializations).where(eq(tutorSpecializations.tutorId, userId));
  await tx.delete(tutorAvailability).where(eq(tutorAvailability.tutorId, userId));
  await tx.delete(availabilityExceptions).where(eq(availabilityExceptions.tutorId, userId));
  await tx
    .update(tutorServices)
    .set({ isActive: false, archivedAt: new Date() })
    .where(eq(tutorServices.tutorId, userId));
  await tx
    .update(tutorProfiles)
    .set({
      status: "HIDDEN",
      slug: `deleted-${userId}`,
      headline: null,
      biography: null,
      methodology: null,
      experienceYears: null,
    })
    .where(eq(tutorProfiles.userId, userId));
}
