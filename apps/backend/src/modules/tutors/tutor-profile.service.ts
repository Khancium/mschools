import type { LanguageLevel, TutorProfileStatus } from "@mschools/constants";
import {
  type Database,
  type Transaction,
  tutorLanguages,
  tutorProfiles,
  tutorQualifications,
  tutorSpecializations,
  userProfiles,
  users,
} from "@mschools/database";
import type { TutorProfile } from "@mschools/types";
import type { TutorProfileInput } from "@mschools/validation";
import { and, asc, desc, eq, ne } from "drizzle-orm";
import type { FastifyRequest } from "fastify";
import { currentAccount } from "../../middleware/authenticate.js";
import { assertOwnerOrAdmin, isAdmin } from "../../middleware/authorize.js";
import { recordAudit } from "../../services/audit.js";
import { AppError, forbidden, notFound } from "../../utils/errors.js";
import { lockAccount } from "../users/users.repository.js";
import { findUnsupported, replaceTeaching } from "./teaching.js";

/** Runs a change by the tutor or an administrator. Administrators' changes are audited. */
export async function changeAsTutor<T>(
  db: Database,
  request: FastifyRequest,
  tutorId: string,
  audit: { action: string; resourceType: string; resourceId?: string },
  change: (tx: Transaction, profile: typeof tutorProfiles.$inferSelect) => Promise<T>,
): Promise<T> {
  const actor = currentAccount(request);
  assertOwnerOrAdmin(actor, tutorId);
  return db.transaction(async (tx) => {
    // The same lock as account deletion, so erased data cannot be written back.
    const account = await lockAccount(tx, tutorId);
    const [profile] = await tx
      .select()
      .from(tutorProfiles)
      .where(eq(tutorProfiles.userId, tutorId));
    if (!profile || !account || account.status === "DEACTIVATED") throw notFound("Tutor not found");
    const result = await change(tx, profile);
    if (actor.id !== tutorId) {
      await recordAudit(tx, request, { resourceId: tutorId, ...audit, metadata: { tutorId } });
    }
    return result;
  });
}

export async function getTutorProfile(
  db: Database,
  request: FastifyRequest,
  tutorId: string,
): Promise<TutorProfile> {
  assertOwnerOrAdmin(currentAccount(request), tutorId);
  const [found] = await db
    .select({ profile: tutorProfiles, fullName: userProfiles.fullName })
    .from(tutorProfiles)
    .innerJoin(userProfiles, eq(userProfiles.userId, tutorProfiles.userId))
    .innerJoin(users, eq(users.id, tutorProfiles.userId))
    .where(and(eq(tutorProfiles.userId, tutorId), ne(users.status, "DEACTIVATED")));
  if (!found) throw notFound("Tutor not found");

  const [languages, specializations, qualifications] = await Promise.all([
    db
      .select()
      .from(tutorLanguages)
      .where(eq(tutorLanguages.tutorId, tutorId))
      .orderBy(asc(tutorLanguages.languageCode)),
    db
      .select({ id: tutorSpecializations.specializationId })
      .from(tutorSpecializations)
      .where(eq(tutorSpecializations.tutorId, tutorId)),
    db
      .select({
        type: tutorQualifications.type,
        title: tutorQualifications.title,
        institution: tutorQualifications.institution,
        startedOn: tutorQualifications.startedOn,
        completedOn: tutorQualifications.completedOn,
        isPublic: tutorQualifications.isPublic,
      })
      .from(tutorQualifications)
      .where(eq(tutorQualifications.tutorId, tutorId))
      .orderBy(desc(tutorQualifications.completedOn), asc(tutorQualifications.title)),
  ]);
  const { slug, status, headline, biography, methodology, experienceYears } = found.profile;
  return {
    id: tutorId,
    slug,
    status,
    fullName: found.fullName,
    headline,
    biography,
    methodology,
    experienceYears,
    languagesTaught: languages
      .filter(({ use }) => use === "TEACHES")
      .map(({ languageCode, dialects }) => ({ code: languageCode, dialects })),
    languagesSpoken: languages
      .filter(({ use }) => use === "SPEAKS")
      .map(({ languageCode, proficiency }) => ({
        code: languageCode,
        level: (proficiency ?? "FLUENT") as LanguageLevel,
      })),
    specializationIds: specializations.map(({ id }) => id),
    qualifications,
  };
}

export async function saveTutorProfile(
  db: Database,
  request: FastifyRequest,
  tutorId: string,
  input: TutorProfileInput,
) {
  await changeAsTutor(
    db,
    request,
    tutorId,
    { action: "tutor_profile.update", resourceType: "tutor_profile" },
    async (tx) => {
      const problems = await findUnsupported(tx, input);
      if (problems.length > 0) {
        throw new AppError(
          400,
          "VALIDATION_ERROR",
          "The request is invalid",
          problems.map(({ field, message }) => ({ location: "body", path: `/${field}`, message })),
        );
      }
      const { headline, biography, methodology, experienceYears } = input;
      await tx
        .update(tutorProfiles)
        .set({ headline: headline || null, biography, methodology, experienceYears })
        .where(eq(tutorProfiles.userId, tutorId));
      await replaceTeaching(tx, tutorId, input);
    },
  );
}

/** Tutors can hide and show their profile. Suspending it is up to administrators. */
export async function setTutorStatus(
  db: Database,
  request: FastifyRequest,
  tutorId: string,
  status: TutorProfileStatus,
) {
  const actor = currentAccount(request);
  await changeAsTutor(
    db,
    request,
    tutorId,
    { action: `tutor_profile.${status.toLowerCase()}`, resourceType: "tutor_profile" },
    async (tx, profile) => {
      const concernsSuspension = status === "SUSPENDED" || profile.status === "SUSPENDED";
      if (concernsSuspension && (!isAdmin(actor) || actor.id === tutorId)) {
        throw forbidden("Only an administrator can suspend a tutor profile or end a suspension");
      }
      await tx.update(tutorProfiles).set({ status }).where(eq(tutorProfiles.userId, tutorId));
    },
  );
}
