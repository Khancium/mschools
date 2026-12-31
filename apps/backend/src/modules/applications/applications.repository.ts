import {
  type Database,
  type Transaction,
  tutorApplicationEvents,
  tutorApplicationInfoRequests,
  tutorApplicationNotes,
  tutorApplications,
  tutorDocuments,
  userProfiles,
  users,
} from "@mschools/database";
import type { ApplicationReview, ApplicationSummary, TutorApplication } from "@mschools/types";
import type {
  ApplicationContent,
  ApplicationListQuery,
  EducationDraft,
  PreferencesDraft,
  TeachingDraft,
} from "@mschools/validation";
import { and, asc, desc, eq, exists, ilike, isNotNull, isNull, or, sql } from "drizzle-orm";
import type { FileStorage } from "../../services/file-storage.js";
import { escapeLike } from "../../utils/sql.js";

export type ApplicationRow = typeof tutorApplications.$inferSelect;
type Executor = Database | Transaction;

const EMPTY_TEACHING: TeachingDraft = {
  languagesTaught: [],
  languagesSpoken: [],
  specializationIds: [],
  studentGroups: [],
  experienceYears: null,
  methodology: "",
};
const EMPTY_PREFERENCES: PreferencesDraft = {
  teachingFormat: null,
  lessonDurations: [],
  availability: "",
};

/** The JSON columns hold only validated content, or the empty database defaults. */
export const contentOf = (row: ApplicationRow): ApplicationContent => ({
  fullName: row.fullName,
  dateOfBirth: row.dateOfBirth,
  countryCode: row.countryCode,
  city: row.city,
  phone: row.phone,
  teaching: { ...EMPTY_TEACHING, ...(row.teaching as Partial<TeachingDraft>) },
  education: row.education as EducationDraft[],
  preferences: { ...EMPTY_PREFERENCES, ...(row.preferences as Partial<PreferencesDraft>) },
  biography: row.biography,
});

const iso = (date: Date | null) => date?.toISOString() ?? null;

export async function toApplication(db: Executor, row: ApplicationRow): Promise<TutorApplication> {
  const documents = await db
    .select()
    .from(tutorDocuments)
    .where(and(eq(tutorDocuments.applicationId, row.id), isNull(tutorDocuments.deletedAt)))
    .orderBy(asc(tutorDocuments.createdAt));
  const requests = await db
    .select()
    .from(tutorApplicationInfoRequests)
    .where(eq(tutorApplicationInfoRequests.applicationId, row.id))
    .orderBy(asc(tutorApplicationInfoRequests.createdAt));
  return {
    id: row.id,
    applicationNumber: row.applicationNumber,
    status: row.status,
    ...contentOf(row),
    submittedAt: iso(row.submittedAt),
    decidedAt: iso(row.decidedAt),
    decisionReason: row.decisionReason,
    documents: documents.map((document) => ({
      id: document.id,
      type: document.type,
      filename: document.originalFilename,
      sizeBytes: document.sizeBytes,
      uploadedAt: document.createdAt.toISOString(),
    })),
    infoRequests: requests.map((request) => ({
      id: request.id,
      message: request.message,
      requestedAt: request.createdAt.toISOString(),
      response: request.response,
      respondedAt: iso(request.respondedAt),
    })),
  };
}

export async function findLatestApplication(db: Executor, userId: string) {
  const [row] = await db
    .select()
    .from(tutorApplications)
    .where(eq(tutorApplications.userId, userId))
    .orderBy(desc(tutorApplications.createdAt))
    .limit(1);
  return row;
}

/** Locks the application, so changes to it run in turn. */
export async function lockApplication(tx: Transaction, id: string) {
  const [row] = await tx
    .select()
    .from(tutorApplications)
    .where(eq(tutorApplications.id, id))
    .for("update");
  return row;
}

const openRequestCondition = (applicationId: string | typeof tutorApplications.id) =>
  and(
    eq(tutorApplicationInfoRequests.applicationId, applicationId),
    isNull(tutorApplicationInfoRequests.respondedAt),
  );

export async function findOpenInfoRequest(db: Executor, applicationId: string) {
  const [row] = await db
    .select()
    .from(tutorApplicationInfoRequests)
    .where(openRequestCondition(applicationId));
  return row;
}

/** Drafts, including those withdrawn before submission, stay private to the applicant. */
const wasSubmitted = isNotNull(tutorApplications.submittedAt);

export async function listApplications(
  db: Database,
  { page, pageSize, search, status }: ApplicationListQuery,
): Promise<{ applications: ApplicationSummary[]; total: number }> {
  const pattern = search && `%${escapeLike(search)}%`;
  const where = and(
    wasSubmitted,
    status && eq(tutorApplications.status, status),
    pattern
      ? or(ilike(tutorApplications.fullName, pattern), ilike(users.email, pattern))
      : undefined,
  );
  const [rows, counted] = await Promise.all([
    db
      .select({
        id: tutorApplications.id,
        applicationNumber: tutorApplications.applicationNumber,
        status: tutorApplications.status,
        fullName: tutorApplications.fullName,
        email: users.email,
        countryCode: tutorApplications.countryCode,
        submittedAt: tutorApplications.submittedAt,
        awaitingApplicant: sql<boolean>`${tutorApplications.status} = 'UNDER_REVIEW' and ${exists(
          db
            .select({ one: sql`1` })
            .from(tutorApplicationInfoRequests)
            .where(openRequestCondition(tutorApplications.id)),
        )}`,
      })
      .from(tutorApplications)
      .innerJoin(users, eq(users.id, tutorApplications.userId))
      .where(where)
      // Oldest first, so nobody waits behind newer applicants.
      .orderBy(asc(tutorApplications.submittedAt), asc(tutorApplications.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(tutorApplications)
      .innerJoin(users, eq(users.id, tutorApplications.userId))
      .where(where),
  ]);
  return {
    applications: rows.map((row) => ({ ...row, submittedAt: row.submittedAt!.toISOString() })),
    total: counted[0]?.total ?? 0,
  };
}

export async function findApplicationReview(
  db: Database,
  storage: FileStorage,
  id: string,
): Promise<ApplicationReview | undefined> {
  const [found] = await db
    .select({
      row: tutorApplications,
      email: users.email,
      avatarPath: userProfiles.avatarPath,
    })
    .from(tutorApplications)
    .innerJoin(users, eq(users.id, tutorApplications.userId))
    .innerJoin(userProfiles, eq(userProfiles.userId, tutorApplications.userId))
    .where(and(eq(tutorApplications.id, id), wasSubmitted));
  if (!found) return undefined;

  const [application, notes, events, avatarUrl] = await Promise.all([
    toApplication(db, found.row),
    db
      .select({
        id: tutorApplicationNotes.id,
        authorName: userProfiles.fullName,
        body: tutorApplicationNotes.body,
        createdAt: tutorApplicationNotes.createdAt,
      })
      .from(tutorApplicationNotes)
      .innerJoin(userProfiles, eq(userProfiles.userId, tutorApplicationNotes.authorId))
      .where(eq(tutorApplicationNotes.applicationId, id))
      .orderBy(asc(tutorApplicationNotes.createdAt)),
    db
      .select({
        id: tutorApplicationEvents.id,
        fromStatus: tutorApplicationEvents.fromStatus,
        toStatus: tutorApplicationEvents.toStatus,
        actorName: userProfiles.fullName,
        createdAt: tutorApplicationEvents.createdAt,
      })
      .from(tutorApplicationEvents)
      .leftJoin(userProfiles, eq(userProfiles.userId, tutorApplicationEvents.actorId))
      .where(eq(tutorApplicationEvents.applicationId, id))
      .orderBy(asc(tutorApplicationEvents.createdAt)),
    found.avatarPath ? storage.signedUrl("avatars", found.avatarPath, 3600) : null,
  ]);
  const withIsoDate = <T extends { createdAt: Date }>(item: T) => ({
    ...item,
    createdAt: item.createdAt.toISOString(),
  });
  return {
    ...application,
    userId: found.row.userId,
    email: found.email,
    avatarUrl,
    notes: notes.map(withIsoDate),
    events: events.map(withIsoDate),
  };
}
