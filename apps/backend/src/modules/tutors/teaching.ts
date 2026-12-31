import {
  languages,
  specializations,
  type Transaction,
  tutorLanguages,
  tutorQualifications,
  tutorSpecializations,
} from "@mschools/database";
import type { TutorProfileInput } from "@mschools/validation";
import { and, eq, inArray } from "drizzle-orm";

type Languages = Pick<TutorProfileInput, "languagesTaught" | "languagesSpoken">;
type Teaching = Languages & Pick<TutorProfileInput, "specializationIds">;

/** Problems with languages and specializations that the platform does not offer. */
export async function findUnsupported(tx: Transaction, teaching: Teaching) {
  const codes = [
    ...new Set([...teaching.languagesTaught, ...teaching.languagesSpoken].map(({ code }) => code)),
  ];
  const ids = teaching.specializationIds;
  const knownLanguages = await tx.$count(
    languages,
    and(inArray(languages.code, codes), eq(languages.isActive, true)),
  );
  const knownSpecializations = await tx.$count(
    specializations,
    and(inArray(specializations.id, ids), eq(specializations.isActive, true)),
  );
  return [
    ...(knownLanguages === codes.length
      ? []
      : [{ field: "languagesTaught", message: "Choose supported languages" }]),
    ...(knownSpecializations === ids.length
      ? []
      : [{ field: "specializationIds", message: "Choose supported specializations" }]),
  ];
}

/** Replaces everything that is listed on a tutor profile. */
export async function replaceTeaching(
  tx: Transaction,
  tutorId: string,
  {
    languagesTaught,
    languagesSpoken,
    specializationIds,
    qualifications,
  }: Teaching & { qualifications: Omit<typeof tutorQualifications.$inferInsert, "tutorId">[] },
) {
  await tx.delete(tutorLanguages).where(eq(tutorLanguages.tutorId, tutorId));
  await tx.insert(tutorLanguages).values([
    ...languagesTaught.map(({ code, dialects }) => ({
      tutorId,
      languageCode: code,
      use: "TEACHES" as const,
      dialects,
    })),
    ...languagesSpoken.map(({ code, level }) => ({
      tutorId,
      languageCode: code,
      use: "SPEAKS" as const,
      proficiency: level,
    })),
  ]);
  await tx.delete(tutorSpecializations).where(eq(tutorSpecializations.tutorId, tutorId));
  await tx
    .insert(tutorSpecializations)
    .values(specializationIds.map((specializationId) => ({ tutorId, specializationId })));
  await tx.delete(tutorQualifications).where(eq(tutorQualifications.tutorId, tutorId));
  if (qualifications.length > 0) {
    await tx
      .insert(tutorQualifications)
      .values(qualifications.map((item) => ({ ...item, tutorId })));
  }
}
