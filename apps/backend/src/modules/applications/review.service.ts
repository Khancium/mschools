import {
  type Database,
  type Transaction,
  tutorApplicationInfoRequests,
  tutorApplicationNotes,
  tutorApplications,
  tutorDocuments,
  tutorLanguages,
  tutorProfiles,
  tutorQualifications,
  tutorSpecializations,
  userProfiles,
  userRoles,
} from "@mschools/database";
import type { FileLink } from "@mschools/types";
import { and, eq, isNotNull, isNull } from "drizzle-orm";
import type { FastifyRequest } from "fastify";
import { currentAccount } from "../../middleware/authenticate.js";
import { recordAudit } from "../../services/audit.js";
import type { FileStorage } from "../../services/file-storage.js";
import { AppError, forbidden, notFound } from "../../utils/errors.js";
import { lockAccount } from "../users/users.repository.js";
import {
  type ApplicationRow,
  findOpenInfoRequest,
  lockApplication,
} from "./applications.repository.js";
import { invalidStatus, parseSubmission, recordEvent } from "./applications.service.js";

const LINK_SECONDS = 60;

/** Runs a review step on a locked application that the reviewer does not own. */
async function review(
  db: Database,
  request: FastifyRequest,
  id: string,
  allowed: ApplicationRow["status"][],
  step: (tx: Transaction, row: ApplicationRow) => Promise<unknown>,
) {
  await db.transaction(async (tx) => {
    const row = await lockApplication(tx, id);
    if (!row?.submittedAt) throw notFound("Application not found");
    if (row.userId === currentAccount(request).id) {
      throw forbidden("You cannot review your own application");
    }
    if (!allowed.includes(row.status)) throw invalidStatus(row);
    await step(tx, row);
  });
}

const audit = (tx: Transaction, request: FastifyRequest, action: string, id: string) =>
  recordAudit(tx, request, { action, resourceType: "tutor_application", resourceId: id });

export const startReview = (db: Database, request: FastifyRequest, id: string) =>
  review(db, request, id, ["PENDING"], async (tx, row) => {
    await tx
      .update(tutorApplications)
      .set({ status: "UNDER_REVIEW" })
      .where(eq(tutorApplications.id, id));
    await recordEvent(tx, row, "UNDER_REVIEW", currentAccount(request).id);
  });

export const addNote = (db: Database, request: FastifyRequest, id: string, body: string) =>
  review(db, request, id, ["PENDING", "UNDER_REVIEW", "APPROVED", "REJECTED"], async (tx, row) => {
    if (row.erasedAt) throw invalidStatus(row);
    await tx
      .insert(tutorApplicationNotes)
      .values({ applicationId: id, authorId: currentAccount(request).id, body });
  });

export const requestInfo = (db: Database, request: FastifyRequest, id: string, message: string) =>
  review(db, request, id, ["UNDER_REVIEW"], async (tx) => {
    if (await findOpenInfoRequest(tx, id)) {
      throw new AppError(409, "REQUEST_OPEN", "The applicant has not answered the last question");
    }
    await tx
      .insert(tutorApplicationInfoRequests)
      .values({ applicationId: id, requestedBy: currentAccount(request).id, message });
  });

const decide = (tx: Transaction, request: FastifyRequest, id: string, values: object) =>
  tx
    .update(tutorApplications)
    .set({ ...values, decidedAt: new Date(), decidedBy: currentAccount(request).id })
    .where(eq(tutorApplications.id, id));

export const rejectApplication = (
  db: Database,
  request: FastifyRequest,
  id: string,
  reason: string,
) =>
  review(db, request, id, ["UNDER_REVIEW"], async (tx, row) => {
    await decide(tx, request, id, { status: "REJECTED", decisionReason: reason });
    await recordEvent(tx, row, "REJECTED", currentAccount(request).id);
    // The reason stays with the application, where it can be erased.
    await audit(tx, request, "application.reject", id);
  });

/** Creates the tutor profile and grants TUTOR in the same transaction as the decision. */
export const approveApplication = (db: Database, request: FastifyRequest, id: string) =>
  review(db, request, id, ["UNDER_REVIEW"], async (tx, row) => {
    const applicant = await lockAccount(tx, row.userId);
    if (applicant?.status !== "ACTIVE") {
      throw new AppError(409, "APPLICANT_INACTIVE", "The applicant's account is not active");
    }
    const { fullName, teaching, education, biography } = parseSubmission(row);
    const [profile] = await tx
      .select({ timeZone: userProfiles.timeZone })
      .from(userProfiles)
      .where(eq(userProfiles.userId, row.userId));
    const tutorId = row.userId;

    await decide(tx, request, id, { status: "APPROVED" });
    await tx.insert(tutorProfiles).values({
      userId: tutorId,
      applicationId: id,
      slug: `${slugify(fullName)}-${row.applicationNumber}`,
      biography,
      methodology: teaching.methodology,
      experienceYears: teaching.experienceYears,
      timeZone: profile!.timeZone,
    });
    await tx.insert(tutorLanguages).values([
      ...teaching.languagesTaught.map(({ code, dialects }) => ({
        tutorId,
        languageCode: code,
        use: "TEACHES" as const,
        dialects,
      })),
      ...teaching.languagesSpoken.map(({ code, level }) => ({
        tutorId,
        languageCode: code,
        use: "SPEAKS" as const,
        proficiency: level,
      })),
    ]);
    await tx
      .insert(tutorSpecializations)
      .values(
        teaching.specializationIds.map((specializationId) => ({ tutorId, specializationId })),
      );
    await tx.insert(tutorQualifications).values(education.map((item) => ({ tutorId, ...item })));
    await tx
      .insert(userRoles)
      .values({ userId: tutorId, role: "TUTOR", grantedBy: currentAccount(request).id });
    await recordEvent(tx, row, "APPROVED", currentAccount(request).id);
    await audit(tx, request, "application.approve", id);
  });

/** Names in other scripts have no ASCII letters, so the number keeps the slug unique. */
const slugify = (name: string) =>
  name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "tutor";

/** A short-lived link for the applicant or a reviewer. Reviewer access is audited. */
export async function createDocumentLink(
  db: Database,
  storage: FileStorage,
  request: FastifyRequest,
  documentId: string,
): Promise<FileLink> {
  const account = currentAccount(request);
  const [document] = await db
    .select({
      storagePath: tutorDocuments.storagePath,
      filename: tutorDocuments.originalFilename,
      ownerId: tutorApplications.userId,
      applicationId: tutorApplications.id,
      submitted: isNotNull(tutorApplications.submittedAt).mapWith(Boolean),
    })
    .from(tutorDocuments)
    .innerJoin(tutorApplications, eq(tutorApplications.id, tutorDocuments.applicationId))
    .where(and(eq(tutorDocuments.id, documentId), isNull(tutorDocuments.deletedAt)));

  const isOwner = document?.ownerId === account.id;
  const isReviewer = document?.submitted && account.permissions.includes("application.review");
  if (!document || !(isOwner || isReviewer)) throw notFound("Document not found");

  if (!isOwner) {
    await db.transaction((tx) =>
      recordAudit(tx, request, {
        action: "application.document.open",
        resourceType: "tutor_document",
        resourceId: documentId,
        isSensitive: true,
        metadata: { applicationId: document.applicationId },
      }),
    );
  }
  const url = await storage.signedUrl(
    "tutor-documents",
    document.storagePath,
    LINK_SECONDS,
    document.filename,
  );
  return { url, expiresInSeconds: LINK_SECONDS };
}
