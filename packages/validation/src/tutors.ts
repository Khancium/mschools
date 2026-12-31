import {
  LESSON_DURATIONS,
  MAX_BASE_PRICE_MINOR,
  MAX_TRIAL_MINUTES,
  TUTOR_PROFILE_STATUSES,
} from "@mschools/constants";
import { z } from "zod";
import {
  biographySchema,
  hasOrderedDates,
  ORDERED_DATES_ERROR,
  qualificationSchema,
  teachingSchema,
} from "./applications.js";
import { paginationQuerySchema } from "./common.js";

/** Name, picture and location belong to the account's own profile. */
export const tutorProfileSchema = z.strictObject({
  headline: z.string().trim().max(120).nullable(),
  biography: biographySchema,
  ...teachingSchema.omit({ studentGroups: true }).shape,
  qualifications: z
    .array(
      z
        .strictObject({ ...qualificationSchema.shape, isPublic: z.boolean() })
        .refine(hasOrderedDates, ORDERED_DATES_ERROR),
    )
    .max(20),
});
export type TutorProfileInput = z.infer<typeof tutorProfileSchema>;

export const tutorStatusSchema = z.strictObject({ status: z.enum(TUTOR_PROFILE_STATUSES) });
export type TutorStatusInput = z.infer<typeof tutorStatusSchema>;

export const basePriceSchema = z
  .number("Enter a price")
  .int()
  .min(0)
  .max(MAX_BASE_PRICE_MINOR, "The price is too high");

/** There is no student price here: the backend calculates it. */
export const serviceSchema = z.strictObject({
  categoryId: z.uuid("Choose a category"),
  title: z.string().trim().min(3, "Enter a title").max(120),
  description: z
    .string()
    .trim()
    .min(20, "Describe the service in at least 20 characters")
    .max(5000),
  introduction: z.string().trim().min(1).max(1000).nullable(),
  isActive: z.boolean(),
  durations: z
    .array(
      z
        .strictObject({
          durationMinutes: z.literal(LESSON_DURATIONS, "Choose a lesson length"),
          basePriceMinor: basePriceSchema,
        })
        .refine(
          ({ durationMinutes, basePriceMinor }) =>
            basePriceMinor > 0 || durationMinutes <= MAX_TRIAL_MINUTES,
          {
            error: `Only a trial of up to ${MAX_TRIAL_MINUTES} minutes can be free`,
            path: ["basePriceMinor"],
          },
        ),
    )
    .min(1, "Offer at least one lesson length")
    .refine(
      (items) => new Set(items.map((item) => item.durationMinutes)).size === items.length,
      "Add each lesson length once",
    ),
});
export type ServiceInput = z.infer<typeof serviceSchema>;

export const quoteQuerySchema = z.strictObject({
  basePriceMinor: z.coerce.number().pipe(basePriceSchema),
});
export type QuoteQuery = z.infer<typeof quoteQuerySchema>;

export const tutorListQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().min(1).max(100).optional(),
  language: z.string().min(2).max(35).optional(),
  specializationId: z.uuid().optional(),
  categoryId: z.uuid().optional(),
});
export type TutorListQuery = z.infer<typeof tutorListQuerySchema>;
