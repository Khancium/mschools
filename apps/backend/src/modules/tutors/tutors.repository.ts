import type { LanguageLevel } from "@mschools/constants";
import {
  type Database,
  languages,
  serviceCategories,
  serviceDurations,
  specializations,
  tutorLanguages,
  tutorProfiles,
  tutorQualifications,
  tutorServices,
  tutorSpecializations,
  userProfiles,
  users,
} from "@mschools/database";
import type { PublicTutor, TutorCard } from "@mschools/types";
import type { TutorListQuery } from "@mschools/validation";
import { and, asc, desc, eq, exists, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import { calculatePrice, getMarkupBps } from "../../services/pricing.js";
import { escapeLike } from "../../utils/sql.js";

/** Both the account and the tutor profile must be active. */
const isPublic = and(eq(tutorProfiles.status, "ACTIVE"), eq(users.status, "ACTIVE"));
const isListed = and(eq(tutorServices.isActive, true), isNull(tutorServices.archivedAt));

const publicColumns = {
  id: tutorProfiles.userId,
  slug: tutorProfiles.slug,
  fullName: userProfiles.fullName,
  avatarPath: userProfiles.avatarPath,
  headline: tutorProfiles.headline,
  countryCode: userProfiles.countryCode,
  experienceYears: tutorProfiles.experienceYears,
};

async function loadTeaching(db: Database, tutorIds: string[]) {
  const [languageRows, specializationRows] = await Promise.all([
    db
      .select({
        tutorId: tutorLanguages.tutorId,
        use: tutorLanguages.use,
        code: languages.code,
        name: languages.name,
        dialects: tutorLanguages.dialects,
        level: tutorLanguages.proficiency,
      })
      .from(tutorLanguages)
      .innerJoin(languages, eq(languages.code, tutorLanguages.languageCode))
      .where(inArray(tutorLanguages.tutorId, tutorIds))
      .orderBy(asc(languages.name)),
    db
      .select({ tutorId: tutorSpecializations.tutorId, name: specializations.name })
      .from(tutorSpecializations)
      .innerJoin(specializations, eq(specializations.id, tutorSpecializations.specializationId))
      .where(inArray(tutorSpecializations.tutorId, tutorIds))
      .orderBy(asc(specializations.name)),
  ]);
  return (tutorId: string) => {
    const own = languageRows.filter((row) => row.tutorId === tutorId);
    return {
      languagesTaught: own
        .filter(({ use }) => use === "TEACHES")
        .map(({ code, name, dialects }) => ({ code, name, dialects })),
      languagesSpoken: own
        .filter(({ use }) => use === "SPEAKS")
        .map(({ code, name, level }) => ({ code, name, level: level as LanguageLevel | null })),
      specializations: specializationRows
        .filter((row) => row.tutorId === tutorId)
        .map(({ name }) => name),
    };
  };
}

type WithPath<T> = Omit<T, "avatarUrl"> & { avatarPath: string | null };

/** Tutors who offer at least one active service, newest first. */
export async function listTutors(
  db: Database,
  { page, pageSize, search, language, specializationId, categoryId }: TutorListQuery,
): Promise<{ tutors: WithPath<TutorCard>[]; total: number }> {
  const offers = db
    .select({
      tutorId: tutorServices.tutorId,
      // One currency at launch, so prices are comparable.
      currency: sql<string>`min(${tutorServices.currency})`.as("currency"),
      // Free lessons are trials, and do not count as the lowest price.
      fromBaseMinor: sql<number | null>`min(nullif(${serviceDurations.basePriceMinor}, 0))`
        .mapWith(Number)
        .as("from_base_minor"),
      offersTrial: sql<boolean>`bool_or(${serviceDurations.basePriceMinor} = 0)`.as("offers_trial"),
    })
    .from(tutorServices)
    .innerJoin(
      serviceDurations,
      and(eq(serviceDurations.serviceId, tutorServices.id), eq(serviceDurations.isActive, true)),
    )
    .where(and(isListed, categoryId ? eq(tutorServices.categoryId, categoryId) : undefined))
    .groupBy(tutorServices.tutorId)
    .as("offers");

  const pattern = search && `%${escapeLike(search)}%`;
  const where = and(
    isPublic,
    pattern
      ? or(ilike(userProfiles.fullName, pattern), ilike(tutorProfiles.headline, pattern))
      : undefined,
    language
      ? exists(
          db
            .select({ one: sql`1` })
            .from(tutorLanguages)
            .where(
              and(
                eq(tutorLanguages.tutorId, tutorProfiles.userId),
                eq(tutorLanguages.languageCode, language),
                eq(tutorLanguages.use, "TEACHES"),
              ),
            ),
        )
      : undefined,
    specializationId
      ? exists(
          db
            .select({ one: sql`1` })
            .from(tutorSpecializations)
            .where(
              and(
                eq(tutorSpecializations.tutorId, tutorProfiles.userId),
                eq(tutorSpecializations.specializationId, specializationId),
              ),
            ),
        )
      : undefined,
  );

  const [rows, counted, markupBps] = await Promise.all([
    db
      .select({
        ...publicColumns,
        currency: offers.currency,
        fromBaseMinor: offers.fromBaseMinor,
        offersTrial: offers.offersTrial,
      })
      .from(tutorProfiles)
      .innerJoin(users, eq(users.id, tutorProfiles.userId))
      .innerJoin(userProfiles, eq(userProfiles.userId, tutorProfiles.userId))
      .innerJoin(offers, eq(offers.tutorId, tutorProfiles.userId))
      .where(where)
      .orderBy(desc(tutorProfiles.createdAt), asc(tutorProfiles.userId))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(tutorProfiles)
      .innerJoin(users, eq(users.id, tutorProfiles.userId))
      .innerJoin(userProfiles, eq(userProfiles.userId, tutorProfiles.userId))
      .innerJoin(offers, eq(offers.tutorId, tutorProfiles.userId))
      .where(where),
    getMarkupBps(db),
  ]);

  const teachingOf = await loadTeaching(
    db,
    rows.map(({ id }) => id),
  );
  return {
    tutors: rows.map(({ id, fromBaseMinor, ...row }) => {
      const { languagesTaught, specializations: names } = teachingOf(id);
      return {
        ...row,
        languagesTaught,
        specializations: names,
        fromPriceMinor:
          fromBaseMinor === null
            ? null
            : calculatePrice(fromBaseMinor, markupBps).studentPriceMinor,
      };
    }),
    total: counted[0]?.total ?? 0,
  };
}

export async function findPublicTutor(
  db: Database,
  slug: string,
): Promise<WithPath<PublicTutor> | undefined> {
  const [found] = await db
    .select({
      ...publicColumns,
      city: userProfiles.city,
      biography: tutorProfiles.biography,
      methodology: tutorProfiles.methodology,
    })
    .from(tutorProfiles)
    .innerJoin(users, eq(users.id, tutorProfiles.userId))
    .innerJoin(userProfiles, eq(userProfiles.userId, tutorProfiles.userId))
    .where(and(eq(tutorProfiles.slug, slug), isPublic));
  if (!found) return undefined;

  const { id, ...profile } = found;
  const [teachingOf, qualifications, offers, markupBps] = await Promise.all([
    loadTeaching(db, [id]),
    db
      .select({
        type: tutorQualifications.type,
        title: tutorQualifications.title,
        institution: tutorQualifications.institution,
        startedOn: tutorQualifications.startedOn,
        completedOn: tutorQualifications.completedOn,
      })
      .from(tutorQualifications)
      .where(and(eq(tutorQualifications.tutorId, id), eq(tutorQualifications.isPublic, true)))
      .orderBy(desc(tutorQualifications.completedOn), asc(tutorQualifications.title)),
    db
      .select({
        service: tutorServices,
        category: serviceCategories.name,
        duration: serviceDurations,
      })
      .from(tutorServices)
      .innerJoin(serviceCategories, eq(serviceCategories.id, tutorServices.categoryId))
      .innerJoin(
        serviceDurations,
        and(eq(serviceDurations.serviceId, tutorServices.id), eq(serviceDurations.isActive, true)),
      )
      .where(and(eq(tutorServices.tutorId, id), isListed))
      .orderBy(
        asc(tutorServices.createdAt),
        asc(tutorServices.id),
        asc(serviceDurations.durationMinutes),
      ),
    getMarkupBps(db),
  ]);

  const services = new Map<string, PublicTutor["services"][number]>();
  for (const { service, category, duration } of offers) {
    const { id: serviceId, title, description, introduction, currency } = service;
    const entry = services.get(serviceId) ?? {
      id: serviceId,
      category,
      title,
      description,
      introduction,
      currency,
      durations: [],
    };
    entry.durations.push({
      id: duration.id,
      durationMinutes: duration.durationMinutes,
      studentPriceMinor: calculatePrice(duration.basePriceMinor, markupBps).studentPriceMinor,
    });
    services.set(serviceId, entry);
  }
  return { ...profile, ...teachingOf(id), qualifications, services: [...services.values()] };
}
