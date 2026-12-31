import { DOCUMENT_MIME_TYPES, MAX_APPLICATION_DOCUMENTS } from "@mschools/constants";
import {
  type Database,
  languages,
  specializations,
  type Transaction,
  tutorApplicationEvents,
  tutorApplicationInfoRequests,
  tutorApplications,
  tutorDocuments,
  userProfiles,
} from "@mschools/database";
import type { TutorApplication } from "@mschools/types";
import {
  type ApplicationSubmission,
  applicationSubmissionSchema,
  type DocumentUploadQuery,
  type SaveApplicationInput,
} from "@mschools/validation";
import { and, eq, inArray, isNull } from "drizzle-orm";
import type { FileStorage } from "../../services/file-storage.js";
import { AppError, forbidden, notFound } from "../../utils/errors.js";
import { checkFile } from "../../utils/files.js";
import type { Account } from "../auth/auth.repository.js";
import { lockAccount } from "../users/users.repository.js";
import {
  type ApplicationRow,
  contentOf,
  findLatestApplication,
  findOpenInfoRequest,
  lockApplication,
  toApplication,
} from "./applications.repository.js";

export const invalidStatus = (row: ApplicationRow) =>
  new AppError(
    409,
    "INVALID_STATUS",
    `This is not possible while the application is ${row.status.toLowerCase().replace("_", " ")}`,
  );

const invalid = (details: { path: string; message: string }[]) =>
  new AppError(
    400,
    "VALIDATION_ERROR",
    "The application is incomplete",
    details.map((detail) => ({ location: "application", ...detail })),
  );

/** Locks an application of the caller. Others look as if they do not exist. */
async function lockOwn(tx: Transaction, account: Account, id: string) {
  const row = await lockApplication(tx, id);
  if (row?.userId !== account.id) throw notFound("Application not found");
  return row;
}

export async function createApplication(db: Database, account: Account): Promise<TutorApplication> {
  // Tutors do not need to apply, and administrators must not review themselves.
  if (account.roles.some((role) => role !== "USER")) {
    throw forbidden("Only ordinary users can apply to become a tutor");
  }
  return db.transaction(async (tx) => {
    await lockAccount(tx, account.id);
    const latest = await findLatestApplication(tx, account.id);
    if (latest && ["DRAFT", "PENDING", "UNDER_REVIEW"].includes(latest.status)) {
      throw new AppError(409, "APPLICATION_OPEN", "You already have an open application");
    }
    const [profile] = await tx
      .select({
        fullName: userProfiles.fullName,
        countryCode: userProfiles.countryCode,
        city: userProfiles.city,
        phone: userProfiles.phone,
      })
      .from(userProfiles)
      .where(eq(userProfiles.userId, account.id));
    const [row] = await tx
      .insert(tutorApplications)
      .values({ userId: account.id, ...profile })
      .returning();
    return toApplication(tx, row!);
  });
}

export async function saveApplication(
  db: Database,
  account: Account,
  id: string,
  input: SaveApplicationInput,
): Promise<TutorApplication> {
  return db.transaction(async (tx) => {
    const row = await lockOwn(tx, account, id);
    if (row.status !== "DRAFT") throw invalidStatus(row);
    const [saved] = await tx
      .update(tutorApplications)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(tutorApplications.id, id))
      .returning();
    return toApplication(tx, saved!);
  });
}

/** The complete, valid content of an application, or an error that lists each gap. */
export function parseSubmission(row: ApplicationRow): ApplicationSubmission {
  const result = applicationSubmissionSchema.safeParse(contentOf(row));
  if (result.success) return result.data;
  throw invalid(
    result.error.issues.map(({ path, message }) => ({ path: `/${path.join("/")}`, message })),
  );
}

async function assertReferences(tx: Transaction, { teaching }: ApplicationSubmission) {
  const codes = [
    ...new Set([...teaching.languagesTaught, ...teaching.languagesSpoken].map(({ code }) => code)),
  ];
  const knownLanguages = await tx.$count(
    languages,
    and(inArray(languages.code, codes), eq(languages.isActive, true)),
  );
  if (knownLanguages !== codes.length) {
    throw invalid([{ path: "/teaching/languagesTaught", message: "Choose supported languages" }]);
  }
  const ids = teaching.specializationIds;
  const knownSpecializations = await tx.$count(
    specializations,
    and(inArray(specializations.id, ids), eq(specializations.isActive, true)),
  );
  if (knownSpecializations !== ids.length) {
    throw invalid([
      { path: "/teaching/specializationIds", message: "Choose supported specializations" },
    ]);
  }
}

export async function submitApplication(
  db: Database,
  account: Account,
  id: string,
): Promise<TutorApplication> {
  return db.transaction(async (tx) => {
    const row = await lockOwn(tx, account, id);
    if (row.status !== "DRAFT") throw invalidStatus(row);
    const content = parseSubmission(row);
    await assertReferences(tx, content);
    const resumes = await tx.$count(
      tutorDocuments,
      and(
        eq(tutorDocuments.applicationId, id),
        eq(tutorDocuments.type, "CV"),
        isNull(tutorDocuments.deletedAt),
      ),
    );
    if (resumes === 0) throw invalid([{ path: "/documents", message: "Upload your CV" }]);

    const [saved] = await tx
      .update(tutorApplications)
      .set({ ...content, status: "PENDING", submittedAt: new Date() })
      .where(eq(tutorApplications.id, id))
      .returning();
    await recordEvent(tx, row, "PENDING", account.id);
    return toApplication(tx, saved!);
  });
}

export async function withdrawApplication(
  db: Database,
  account: Account,
  id: string,
): Promise<TutorApplication> {
  return db.transaction(async (tx) => {
    const row = await lockOwn(tx, account, id);
    if (!["DRAFT", "PENDING", "UNDER_REVIEW"].includes(row.status)) throw invalidStatus(row);
    const [saved] = await tx
      .update(tutorApplications)
      .set({ status: "WITHDRAWN" })
      .where(eq(tutorApplications.id, id))
      .returning();
    await recordEvent(tx, row, "WITHDRAWN", account.id);
    return toApplication(tx, saved!);
  });
}

export async function answerInfoRequest(
  db: Database,
  account: Account,
  id: string,
  response: string,
): Promise<TutorApplication> {
  return db.transaction(async (tx) => {
    const row = await lockOwn(tx, account, id);
    const open = row.status === "UNDER_REVIEW" && (await findOpenInfoRequest(tx, id));
    if (!open) throw new AppError(409, "NO_OPEN_REQUEST", "There is no question to answer");
    await tx
      .update(tutorApplicationInfoRequests)
      .set({ response, respondedAt: new Date() })
      .where(eq(tutorApplicationInfoRequests.id, open.id));
    return toApplication(tx, row);
  });
}

export const recordEvent = (
  tx: Transaction,
  row: ApplicationRow,
  toStatus: ApplicationRow["status"],
  actorId: string,
) =>
  tx
    .insert(tutorApplicationEvents)
    .values({ applicationId: row.id, fromStatus: row.status, toStatus, actorId });

/** Files can be added to a draft, or while a reviewer waits for an answer. */
async function assertAcceptsDocuments(tx: Transaction, row: ApplicationRow) {
  const waiting = row.status === "UNDER_REVIEW" && (await findOpenInfoRequest(tx, row.id));
  if (row.status !== "DRAFT" && !waiting) throw invalidStatus(row);
  const count = await tx.$count(
    tutorDocuments,
    and(eq(tutorDocuments.applicationId, row.id), isNull(tutorDocuments.deletedAt)),
  );
  if (count >= MAX_APPLICATION_DOCUMENTS) {
    throw new AppError(
      409,
      "TOO_MANY_DOCUMENTS",
      `You can upload up to ${MAX_APPLICATION_DOCUMENTS} documents`,
    );
  }
}

export async function addDocument(
  db: Database,
  storage: FileStorage,
  account: Account,
  id: string,
  { type, filename }: DocumentUploadQuery,
  body: unknown,
  declaredType: string | undefined,
): Promise<TutorApplication> {
  // Checked before the upload, and again once the file is stored.
  await db.transaction(async (tx) => assertAcceptsDocuments(tx, await lockOwn(tx, account, id)));

  const file = checkFile(body, declaredType, DOCUMENT_MIME_TYPES);
  const storagePath = `${id}/${file.name}`;
  await storage.upload("tutor-documents", storagePath, file.content, file.mimeType);
  try {
    return await db.transaction(async (tx) => {
      const row = await lockOwn(tx, account, id);
      await assertAcceptsDocuments(tx, row);
      await tx.insert(tutorDocuments).values({
        applicationId: id,
        type,
        storagePath,
        originalFilename: filename,
        mimeType: file.mimeType,
        sizeBytes: file.content.length,
      });
      return toApplication(tx, row);
    });
  } catch (error) {
    await storage.remove("tutor-documents", [storagePath]);
    throw error;
  }
}

export async function removeDocument(
  db: Database,
  storage: FileStorage,
  account: Account,
  id: string,
  documentId: string,
): Promise<TutorApplication> {
  return db.transaction(async (tx) => {
    const row = await lockOwn(tx, account, id);
    if (row.status !== "DRAFT") throw invalidStatus(row);
    const [removed] = await tx
      .update(tutorDocuments)
      .set({ deletedAt: new Date() })
      .where(
        and(
          eq(tutorDocuments.id, documentId),
          eq(tutorDocuments.applicationId, id),
          isNull(tutorDocuments.deletedAt),
        ),
      )
      .returning({ storagePath: tutorDocuments.storagePath });
    if (!removed) throw notFound("Document not found");
    await storage.remove("tutor-documents", [removed.storagePath]);
    return toApplication(tx, row);
  });
}
