import { sql } from "drizzle-orm";
import {
  bigint,
  char,
  check,
  date,
  index,
  jsonb,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./accounts.ts";
import { createdAt, instant, timestamps } from "./columns.ts";
import { applicationStatus, documentType } from "./enums.ts";

export const tutorApplications = pgTable(
  "tutor_applications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    applicationNumber: bigint("application_number", { mode: "number" })
      .notNull()
      .generatedAlwaysAsIdentity()
      .unique(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    status: applicationStatus("status").notNull().default("DRAFT"),
    fullName: text("full_name"),
    dateOfBirth: date("date_of_birth"),
    countryCode: char("country_code", { length: 2 }),
    city: text("city"),
    phone: text("phone"),
    photoPath: text("photo_path"),
    // Snapshot of a possibly incomplete form. The backend validates it on submission.
    teaching: jsonb("teaching").notNull().default({}),
    education: jsonb("education").notNull().default([]),
    preferences: jsonb("preferences").notNull().default({}),
    biography: text("biography"),
    submittedAt: instant("submitted_at"),
    decidedAt: instant("decided_at"),
    decidedBy: uuid("decided_by").references(() => users.id, { onDelete: "restrict" }),
    decisionReason: text("decision_reason"),
    erasedAt: instant("erased_at"),
    ...timestamps(),
  },
  (t) => [
    index("tutor_applications_user_id_idx").on(t.userId),
    uniqueIndex("tutor_applications_one_open_unique")
      .on(t.userId)
      .where(sql`${t.status} in ('DRAFT', 'PENDING', 'UNDER_REVIEW')`),
    index("tutor_applications_status_submitted_at_idx").on(t.status, t.submittedAt),
    index("tutor_applications_decided_by_idx").on(t.decidedBy),
    check("tutor_applications_not_self_decided_check", sql`${t.decidedBy} <> ${t.userId}`),
    check(
      "tutor_applications_submitted_check",
      sql`${t.status} in ('DRAFT', 'WITHDRAWN') or ${t.submittedAt} is not null`,
    ),
    check(
      "tutor_applications_date_of_birth_check",
      sql`${t.status} in ('DRAFT', 'WITHDRAWN') or ${t.dateOfBirth} is not null or ${t.erasedAt} is not null`,
    ),
    check(
      "tutor_applications_decision_check",
      sql`${t.status} not in ('APPROVED', 'REJECTED') or (${t.decidedAt} is not null and ${t.decidedBy} is not null)`,
    ),
    check(
      "tutor_applications_rejection_reason_check",
      sql`${t.status} <> 'REJECTED' or ${t.decisionReason} is not null`,
    ),
  ],
).enableRLS();

const applicationId = () =>
  uuid("application_id")
    .notNull()
    .references(() => tutorApplications.id, { onDelete: "restrict" });

export const tutorDocuments = pgTable(
  "tutor_documents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    applicationId: applicationId(),
    type: documentType("type").notNull(),
    storagePath: text("storage_path").notNull().unique(),
    originalFilename: text("original_filename").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    deletedAt: instant("deleted_at"),
    ...timestamps(),
  },
  (t) => [
    index("tutor_documents_application_id_idx").on(t.applicationId),
    check("tutor_documents_size_check", sql`${t.sizeBytes} > 0`),
  ],
).enableRLS();

export const tutorApplicationNotes = pgTable(
  "tutor_application_notes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    applicationId: applicationId(),
    authorId: uuid("author_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    body: text("body").notNull(),
    ...timestamps(),
  },
  (t) => [
    index("tutor_application_notes_application_id_idx").on(t.applicationId),
    index("tutor_application_notes_author_id_idx").on(t.authorId),
  ],
).enableRLS();

export const tutorApplicationInfoRequests = pgTable(
  "tutor_application_info_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    applicationId: applicationId(),
    requestedBy: uuid("requested_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    message: text("message").notNull(),
    response: text("response"),
    respondedAt: instant("responded_at"),
    ...timestamps(),
  },
  (t) => [
    index("tutor_application_info_requests_application_id_idx").on(t.applicationId),
    index("tutor_application_info_requests_requested_by_idx").on(t.requestedBy),
    uniqueIndex("tutor_application_info_requests_one_open_unique")
      .on(t.applicationId)
      .where(sql`${t.respondedAt} is null`),
  ],
).enableRLS();

export const tutorApplicationEvents = pgTable(
  "tutor_application_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    applicationId: applicationId(),
    fromStatus: applicationStatus("from_status"),
    toStatus: applicationStatus("to_status").notNull(),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "restrict" }),
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [
    index("tutor_application_events_application_id_idx").on(t.applicationId, t.createdAt),
    index("tutor_application_events_actor_id_idx").on(t.actorId),
  ],
).enableRLS();
