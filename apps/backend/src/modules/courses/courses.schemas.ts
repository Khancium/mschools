import {
  COURSE_LEVELS,
  COURSE_STATUSES,
  ENROLLMENT_STATUSES,
  RESOURCE_TYPES,
} from "@mschools/constants";
import type {
  CourseCard,
  CourseLesson,
  CourseStudent,
  CourseSummary,
  Enrollment,
  EnrollmentDetail,
  ManagedCourse,
  PublicCourse,
} from "@mschools/types";
import { z } from "zod";

export const pageOf = <T extends z.ZodType>(item: T) =>
  z.object({
    data: z.array(item),
    meta: z.object({ page: z.number(), pageSize: z.number(), total: z.number() }),
  });

export const courseCardSchema = z.object({
  slug: z.string(),
  title: z.string(),
  coverUrl: z.string().nullable(),
  level: z.enum(COURSE_LEVELS),
  category: z.string(),
  language: z.string(),
  tutorName: z.string(),
  tutorSlug: z.string(),
  lessonCount: z.number(),
}) satisfies z.ZodType<CourseCard>;

const outline = <T extends z.ZodRawShape>(lesson: T) =>
  z.array(
    z.object({
      id: z.uuid(),
      title: z.string(),
      lessons: z.array(z.object({ id: z.uuid(), title: z.string(), ...lesson })),
    }),
  );

export const publicCourseSchema = z.object({
  ...courseCardSchema.shape,
  id: z.uuid(),
  description: z.string(),
  objectives: z.array(z.string()),
  modules: outline({ isPreview: z.boolean() }),
}) satisfies z.ZodType<PublicCourse>;

export const courseSummarySchema = z.object({
  id: z.uuid(),
  title: z.string(),
  status: z.enum(COURSE_STATUSES),
  isHidden: z.boolean(),
  tutorName: z.string(),
  lessonCount: z.number(),
  studentCount: z.number(),
}) satisfies z.ZodType<CourseSummary>;

const resources = z.array(
  z.object({
    id: z.uuid(),
    type: z.enum(RESOURCE_TYPES),
    title: z.string(),
    externalUrl: z.string().nullable(),
    sizeBytes: z.number().nullable(),
  }),
);

export const managedCourseSchema = z.object({
  id: z.uuid(),
  tutorId: z.uuid(),
  slug: z.string(),
  status: z.enum(COURSE_STATUSES),
  coverUrl: z.string().nullable(),
  moderationReason: z.string().nullable(),
  title: z.string(),
  description: z.string(),
  categoryId: z.uuid(),
  languageCode: z.string(),
  level: z.enum(COURSE_LEVELS),
  objectives: z.array(z.string()),
  modules: outline({ content: z.string().nullable(), isPreview: z.boolean(), resources }),
}) satisfies z.ZodType<ManagedCourse>;

export const courseStudentSchema = z.object({
  enrollmentId: z.uuid(),
  studentName: z.string(),
  status: z.enum(ENROLLMENT_STATUSES),
  enrolledAt: z.iso.datetime(),
  completedAt: z.iso.datetime().nullable(),
  completedLessons: z.number(),
}) satisfies z.ZodType<CourseStudent>;

export const enrollmentSchema = z.object({
  id: z.uuid(),
  courseSlug: z.string(),
  courseTitle: z.string(),
  coverUrl: z.string().nullable(),
  tutorName: z.string(),
  status: z.enum(ENROLLMENT_STATUSES),
  isAvailable: z.boolean(),
  enrolledAt: z.iso.datetime(),
  completedAt: z.iso.datetime().nullable(),
  lessonCount: z.number(),
  completedLessons: z.number(),
}) satisfies z.ZodType<Enrollment>;

export const enrollmentDetailSchema = z.object({
  ...enrollmentSchema.shape,
  modules: outline({ isCompleted: z.boolean() }),
}) satisfies z.ZodType<EnrollmentDetail>;

export const lessonSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  content: z.string().nullable(),
  courseSlug: z.string(),
  courseTitle: z.string(),
  resources,
}) satisfies z.ZodType<CourseLesson>;
