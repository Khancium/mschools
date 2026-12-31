import {
  COURSE_LEVELS,
  COURSE_STATUSES,
  FILE_RESOURCE_TYPES,
  LINK_RESOURCE_TYPES,
} from "@mschools/constants";
import { z } from "zod";
import { paginationQuerySchema } from "./common.js";

const titleSchema = z.string().trim().min(3, "Enter a title").max(150);

/** There is no price. Paid courses need the payment module. */
export const courseSchema = z.strictObject({
  title: titleSchema,
  description: z.string().trim().min(20, "Describe the course in at least 20 characters").max(5000),
  categoryId: z.uuid("Choose a category"),
  languageCode: z.string().min(2, "Choose a language").max(35),
  level: z.enum(COURSE_LEVELS, "Choose a level"),
  objectives: z.array(z.string().trim().min(1).max(200)).max(20),
});
export type CourseInput = z.infer<typeof courseSchema>;

export const courseStatusSchema = z.strictObject({
  status: z.enum(COURSE_STATUSES).exclude(["DRAFT"]),
});
export type CourseStatusInput = z.infer<typeof courseStatusSchema>;

export const courseModuleSchema = z.strictObject({ title: titleSchema });
export type CourseModuleInput = z.infer<typeof courseModuleSchema>;

export const courseLessonSchema = z.strictObject({
  title: titleSchema,
  /** Markdown. */
  content: z.string().trim().min(1).max(50_000).nullable(),
  /** Can be read without enrolling. */
  isPreview: z.boolean(),
});
export type CourseLessonInput = z.infer<typeof courseLessonSchema>;

/** The first position is 1. */
export const positionSchema = z.strictObject({ position: z.number().int().min(1).max(1000) });
export type PositionInput = z.infer<typeof positionSchema>;

export const resourceLinkSchema = z.strictObject({
  type: z.enum(LINK_RESOURCE_TYPES),
  title: titleSchema,
  url: z
    .url({ protocol: /^https$/, error: "Enter a complete address that starts with https://" })
    .max(2000),
});
export type ResourceLinkInput = z.infer<typeof resourceLinkSchema>;

export const resourceFileQuerySchema = z.strictObject({
  type: z.enum(FILE_RESOURCE_TYPES),
  title: titleSchema,
});
export type ResourceFileQuery = z.infer<typeof resourceFileQuerySchema>;

export const courseListQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().min(1).max(100).optional(),
  language: z.string().min(2).max(35).optional(),
  level: z.enum(COURSE_LEVELS).optional(),
  categoryId: z.uuid().optional(),
});
export type CourseListQuery = z.infer<typeof courseListQuerySchema>;

export const adminCourseListQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().min(1).max(100).optional(),
  status: z.enum(COURSE_STATUSES).optional(),
});
export type AdminCourseListQuery = z.infer<typeof adminCourseListQuerySchema>;

/** A reason hides the course. Null makes it visible again. */
export const courseModerationSchema = z.strictObject({
  reason: z.string().trim().min(3, "Give a reason").max(500).nullable(),
});
export type CourseModerationInput = z.infer<typeof courseModerationSchema>;

export const enrollSchema = z.strictObject({ courseId: z.uuid() });
export const lessonCompletionSchema = z.strictObject({ isCompleted: z.boolean() });
export const enrollmentAccessSchema = z.strictObject({ hasAccess: z.boolean() });
