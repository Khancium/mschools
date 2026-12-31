import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./accounts.ts";
import { instant, timestamps } from "./columns.ts";
import { courseLevel, courseStatus, enrollmentStatus, resourceType } from "./enums.ts";
import { courseCategories, languages } from "./reference.ts";

export const courses = pgTable(
  "courses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    creatorId: uuid("creator_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => courseCategories.id, { onDelete: "restrict" }),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    description: text("description").notNull(),
    coverPath: text("cover_path"),
    objectives: text("objectives")
      .array()
      .notNull()
      .default(sql`'{}'`),
    level: courseLevel("level").notNull(),
    languageCode: text("language_code")
      .notNull()
      .references(() => languages.code, { onDelete: "restrict" }),
    status: courseStatus("status").notNull().default("DRAFT"),
    publishedAt: instant("published_at"),
    moderatedAt: instant("moderated_at"),
    moderatedBy: uuid("moderated_by").references(() => users.id, { onDelete: "restrict" }),
    moderationReason: text("moderation_reason"),
    ...timestamps(),
  },
  (t) => [
    index("courses_creator_id_status_idx").on(t.creatorId, t.status),
    index("courses_category_id_idx").on(t.categoryId),
    index("courses_language_code_idx").on(t.languageCode),
    index("courses_moderated_by_idx").on(t.moderatedBy),
    index("courses_published_idx")
      .on(t.categoryId, t.languageCode)
      .where(sql`${t.status} = 'PUBLISHED'`),
    check(
      "courses_published_check",
      sql`${t.status} <> 'PUBLISHED' or ${t.publishedAt} is not null`,
    ),
  ],
).enableRLS();

/** Unique positions are deferrable, so they are added in a custom migration. */
export const courseModules = pgTable(
  "course_modules",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "restrict" }),
    title: text("title").notNull(),
    position: integer("position"),
    archivedAt: instant("archived_at"),
    ...timestamps(),
  },
  (t) => [
    unique("course_modules_id_course_id_unique").on(t.id, t.courseId),
    check(
      "course_modules_position_check",
      sql`(${t.archivedAt} is null) = (${t.position} is not null)`,
    ),
  ],
).enableRLS();

export const courseLessons = pgTable(
  "course_lessons",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    moduleId: uuid("module_id").notNull(),
    courseId: uuid("course_id").notNull(),
    title: text("title").notNull(),
    content: text("content"),
    position: integer("position"),
    isPreview: boolean("is_preview").notNull().default(false),
    archivedAt: instant("archived_at"),
    ...timestamps(),
  },
  (t) => [
    foreignKey({
      name: "course_lessons_module_fk",
      columns: [t.moduleId, t.courseId],
      foreignColumns: [courseModules.id, courseModules.courseId],
    }).onDelete("restrict"),
    unique("course_lessons_id_course_id_unique").on(t.id, t.courseId),
    index("course_lessons_course_id_idx").on(t.courseId),
    check(
      "course_lessons_position_check",
      sql`(${t.archivedAt} is null) = (${t.position} is not null)`,
    ),
  ],
).enableRLS();

export const courseResources = pgTable(
  "course_resources",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lessonId: uuid("lesson_id")
      .notNull()
      .references(() => courseLessons.id, { onDelete: "restrict" }),
    type: resourceType("type").notNull(),
    title: text("title").notNull(),
    storagePath: text("storage_path"),
    externalUrl: text("external_url"),
    mimeType: text("mime_type"),
    sizeBytes: bigint("size_bytes", { mode: "number" }),
    position: integer("position").notNull(),
    ...timestamps(),
  },
  (t) => [
    index("course_resources_lesson_id_position_idx").on(t.lessonId, t.position),
    check(
      "course_resources_source_check",
      sql`num_nonnulls(${t.storagePath}, ${t.externalUrl}) = 1`,
    ),
  ],
).enableRLS();

export const courseEnrollments = pgTable(
  "course_enrollments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "restrict" }),
    studentId: uuid("student_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    status: enrollmentStatus("status").notNull().default("ACTIVE"),
    enrolledAt: instant("enrolled_at").notNull().defaultNow(),
    completedAt: instant("completed_at"),
    ...timestamps(),
  },
  (t) => [
    unique("course_enrollments_course_id_student_id_unique").on(t.courseId, t.studentId),
    unique("course_enrollments_id_course_id_unique").on(t.id, t.courseId),
    index("course_enrollments_student_id_status_idx").on(t.studentId, t.status),
  ],
).enableRLS();

/** The shared course_id guarantees that the lesson belongs to the enrolled course. */
export const lessonProgress = pgTable(
  "lesson_progress",
  {
    enrollmentId: uuid("enrollment_id").notNull(),
    lessonId: uuid("lesson_id").notNull(),
    courseId: uuid("course_id").notNull(),
    completedAt: instant("completed_at").notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.enrollmentId, t.lessonId] }),
    foreignKey({
      name: "lesson_progress_enrollment_fk",
      columns: [t.enrollmentId, t.courseId],
      foreignColumns: [courseEnrollments.id, courseEnrollments.courseId],
    }).onDelete("restrict"),
    foreignKey({
      name: "lesson_progress_lesson_fk",
      columns: [t.lessonId, t.courseId],
      foreignColumns: [courseLessons.id, courseLessons.courseId],
    }).onDelete("restrict"),
    index("lesson_progress_lesson_id_idx").on(t.lessonId),
  ],
).enableRLS();
