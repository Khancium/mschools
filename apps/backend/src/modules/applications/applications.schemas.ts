import { DOCUMENT_TYPES, TUTOR_APPLICATION_STATUSES } from "@mschools/constants";
import type { ApplicationReview, ApplicationSummary, TutorApplication } from "@mschools/types";
import { applicationContentSchema } from "@mschools/validation";
import { z } from "zod";

const status = z.enum(TUTOR_APPLICATION_STATUSES);
const instant = z.iso.datetime();

export const applicationSchema = applicationContentSchema.extend({
  id: z.uuid(),
  applicationNumber: z.number(),
  status,
  submittedAt: instant.nullable(),
  decidedAt: instant.nullable(),
  decisionReason: z.string().nullable(),
  documents: z.array(
    z.object({
      id: z.uuid(),
      type: z.enum(DOCUMENT_TYPES),
      filename: z.string(),
      sizeBytes: z.number(),
      uploadedAt: instant,
    }),
  ),
  infoRequests: z.array(
    z.object({
      id: z.uuid(),
      message: z.string(),
      requestedAt: instant,
      response: z.string().nullable(),
      respondedAt: instant.nullable(),
    }),
  ),
}) satisfies z.ZodType<TutorApplication>;

export const applicationSummarySchema = z.object({
  id: z.uuid(),
  applicationNumber: z.number(),
  status,
  fullName: z.string().nullable(),
  email: z.string().nullable(),
  countryCode: z.string().nullable(),
  submittedAt: instant,
  awaitingApplicant: z.boolean(),
}) satisfies z.ZodType<ApplicationSummary>;

export const applicationReviewSchema = applicationSchema.extend({
  userId: z.uuid(),
  email: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  notes: z.array(
    z.object({ id: z.uuid(), authorName: z.string(), body: z.string(), createdAt: instant }),
  ),
  events: z.array(
    z.object({
      id: z.uuid(),
      fromStatus: status.nullable(),
      toStatus: status,
      actorName: z.string().nullable(),
      createdAt: instant,
    }),
  ),
}) satisfies z.ZodType<ApplicationReview>;
