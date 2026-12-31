import {
  COURSE_FILE_MIME_TYPES,
  type CourseStatus,
  MAX_COURSES_PER_TUTOR,
  MAX_LESSONS_PER_MODULE,
  MAX_MODULES_PER_COURSE,
  MAX_RESOURCES_PER_LESSON,
} from "@mschools/constants";
import {
  courseCategories,
  courseLessons,
  courseModules,
  courseResources,
  courses,
  type Database,
  languages,
  type Transaction,
} from "@mschools/database";
import type { ManagedCourse } from "@mschools/types";
import type {
  CourseInput,
  CourseLessonInput,
  CourseStatusInput,
  ResourceFileQuery,
  ResourceLinkInput,
} from "@mschools/validation";
import { and, asc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import type { FastifyRequest } from "fastify";
import { randomBytes } from "node:crypto";
import { currentAccount } from "../../middleware/authenticate.js";
import { assertOwnerOrAdmin } from "../../middleware/authorize.js";
import type { FileStorage } from "../../services/file-storage.js";
import { AppError, forbidden, notFound } from "../../utils/errors.js";
import { checkFile } from "../../utils/files.js";
import { slugify } from "../../utils/slug.js";
import { courseModerated, coursePublished, courseUpdated } from "../notifications/events.js";
import { changeAsTutor } from "../tutors/tutor-profile.service.js";
import { type CourseRow, toManagedCourse, type WithCover } from "./courses.repository.js";
import { completeFinishedEnrollments } from "./progress.js";

const BUCKET = "course-files";
type Managed = Promise<WithCover<ManagedCourse>>;

const limitReached = (message: string) => new AppError(409, "LIMIT_REACHED", message);
const courseEmpty = () =>
  new AppError(409, "COURSE_EMPTY", "A published course needs at least one lesson");

export async function getManagedCourse(
  db: Database,
  request: FastifyRequest,
  courseId: string,
): Managed {
  const [course] = await db.select().from(courses).where(eq(courses.id, courseId));
  if (!course) throw notFound("Course not found");
  assertOwnerOrAdmin(currentAccount(request), course.creatorId);
  return toManagedCourse(db, course);
}

/** Runs a change by the tutor of the course or an administrator, and returns the course. */
async function changeCourse(
  db: Database,
  request: FastifyRequest,
  courseId: string,
  action: string,
  change: (tx: Transaction, course: CourseRow) => Promise<void>,
): Managed {
  const [found] = await db
    .select({ tutorId: courses.creatorId })
    .from(courses)
    .where(eq(courses.id, courseId));
  if (!found) throw notFound("Course not found");
  return changeAsTutor(
    db,
    request,
    found.tutorId,
    { action: `course.${action}`, resourceType: "course", resourceId: courseId },
    async (tx) => {
      const current = tx.select().from(courses).where(eq(courses.id, courseId));
      const [course] = await current.for("update");
      if (!course) throw notFound("Course not found");
      await change(tx, course);
      const [changed] = await tx.select().from(courses).where(eq(courses.id, courseId));
      return toManagedCourse(tx, changed!);
    },
  );
}

async function assertReferences(tx: Transaction, input: CourseInput, saved?: CourseRow) {
  const problems: { path: string; message: string }[] = [];
  if (input.categoryId !== saved?.categoryId) {
    const known = await tx.$count(
      courseCategories,
      and(eq(courseCategories.id, input.categoryId), eq(courseCategories.isActive, true)),
    );
    if (known === 0) problems.push({ path: "/categoryId", message: "Choose a category" });
  }
  if (input.languageCode !== saved?.languageCode) {
    const known = await tx.$count(
      languages,
      and(eq(languages.code, input.languageCode), eq(languages.isActive, true)),
    );
    if (known === 0) problems.push({ path: "/languageCode", message: "Choose a language" });
  }
  if (problems.length > 0) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "The request is invalid",
      problems.map((problem) => ({ location: "body", ...problem })),
    );
  }
}

export const createCourse = (
  db: Database,
  request: FastifyRequest,
  tutorId: string,
  input: CourseInput,
): Managed =>
  changeAsTutor(
    db,
    request,
    tutorId,
    { action: "course.create", resourceType: "tutor_profile" },
    async (tx) => {
      const count = await tx.$count(
        courses,
        and(eq(courses.creatorId, tutorId), ne(courses.status, "ARCHIVED")),
      );
      if (count >= MAX_COURSES_PER_TUTOR) {
        throw limitReached(`A tutor can have up to ${MAX_COURSES_PER_TUTOR} courses`);
      }
      await assertReferences(tx, input);
      const slug = `${slugify(input.title, "course")}-${randomBytes(4).toString("hex")}`;
      const [course] = await tx
        .insert(courses)
        .values({ ...input, creatorId: tutorId, slug })
        .returning();
      return toManagedCourse(tx, course!);
    },
  );

export const saveCourse = (
  db: Database,
  request: FastifyRequest,
  courseId: string,
  input: CourseInput,
) =>
  changeCourse(db, request, courseId, "update", async (tx, course) => {
    await assertReferences(tx, input, course);
    await tx.update(courses).set(input).where(eq(courses.id, courseId));
  });

const NEXT_STATUSES: Record<CourseStatus, CourseStatus[]> = {
  DRAFT: ["PUBLISHED", "ARCHIVED"],
  PUBLISHED: ["ARCHIVED"],
  ARCHIVED: ["PUBLISHED"],
};

const countLessons = (tx: Transaction, courseId: string) =>
  tx.$count(
    courseLessons,
    and(eq(courseLessons.courseId, courseId), isNull(courseLessons.archivedAt)),
  );

export const setCourseStatus = (
  db: Database,
  request: FastifyRequest,
  courseId: string,
  status: CourseStatusInput["status"],
) =>
  changeCourse(db, request, courseId, status.toLowerCase(), async (tx, course) => {
    if (!NEXT_STATUSES[course.status].includes(status)) {
      throw new AppError(
        409,
        "INVALID_STATUS",
        `This is not possible while the course is ${course.status.toLowerCase()}`,
      );
    }
    const isPublishing = status === "PUBLISHED";
    if (isPublishing && (await countLessons(tx, courseId)) === 0) throw courseEmpty();
    await tx
      .update(courses)
      .set({ status, ...(isPublishing && { publishedAt: course.publishedAt ?? new Date() }) })
      .where(eq(courses.id, courseId));
    if (isPublishing) await coursePublished(tx, course);
  });

/** Administrators hide a course with a reason, and show it again without one. */
export const moderateCourse = (
  db: Database,
  request: FastifyRequest,
  courseId: string,
  reason: string | null,
) =>
  changeCourse(db, request, courseId, reason ? "hide" : "show", async (tx, course) => {
    const { id } = currentAccount(request);
    if (id === course.creatorId) throw forbidden("Another administrator must decide this");
    await tx
      .update(courses)
      .set({
        moderatedAt: reason ? new Date() : null,
        moderatedBy: reason ? id : null,
        moderationReason: reason,
      })
      .where(eq(courses.id, courseId));
    const isHidden = reason !== null;
    if (isHidden !== (course.moderatedAt !== null)) await courseModerated(tx, course, isHidden);
  });

/** Stores a file for a course, runs the change, and removes the file if that fails. */
async function withFile(
  storage: FileStorage,
  courseId: string,
  file: ReturnType<typeof checkFile>,
  change: (path: string) => Managed,
): Managed {
  const path = `${courseId}/${file.name}`;
  await storage.upload(BUCKET, path, file.content, file.mimeType);
  try {
    return await change(path);
  } catch (error) {
    await storage.remove(BUCKET, [path]);
    throw error;
  }
}

export async function setCover(
  db: Database,
  storage: FileStorage,
  request: FastifyRequest,
  courseId: string,
): Managed {
  // Refuses strangers before anything is stored.
  await getManagedCourse(db, request, courseId);
  const type = request.headers["content-type"];
  const file = checkFile(request.body, type, COURSE_FILE_MIME_TYPES.IMAGE);
  return withFile(storage, courseId, file, (path) =>
    replaceCover(db, storage, request, courseId, path),
  );
}

export const replaceCover = (
  db: Database,
  storage: FileStorage,
  request: FastifyRequest,
  courseId: string,
  coverPath: string | null,
) =>
  changeCourse(db, request, courseId, "update", async (tx, course) => {
    await tx.update(courses).set({ coverPath }).where(eq(courses.id, courseId));
    // Last, so a failure undoes the change above.
    if (course.coverPath) await storage.remove(BUCKET, [course.coverPath]);
  });

type Ordered = typeof courseModules | typeof courseLessons;

const siblings = (table: Ordered, parentId: string) =>
  and(
    eq(table === courseLessons ? courseLessons.moduleId : courseModules.courseId, parentId),
    isNull(table.archivedAt),
  );

/** Numbers the live modules of a course, or lessons of a module, from 1 in one statement. */
async function renumber(
  tx: Transaction,
  table: Ordered,
  parentId: string,
  moved?: { id: string; position: number },
) {
  const rows = await tx
    .select({ id: table.id })
    .from(table)
    .where(siblings(table, parentId))
    .orderBy(asc(table.position));
  const ids = rows.map(({ id }) => id).filter((id) => id !== moved?.id);
  if (moved) ids.splice(moved.position - 1, 0, moved.id);
  if (ids.length === 0) return;
  const order = sql.join(
    ids.map((id) => sql`${id}::uuid`),
    sql`, `,
  );
  await tx
    .update(table)
    .set({ position: sql`array_position(array[${order}], ${table.id})` })
    .where(inArray(table.id, ids));
}

export const addModule = (db: Database, request: FastifyRequest, courseId: string, title: string) =>
  changeCourse(db, request, courseId, "update", async (tx) => {
    const count = await tx.$count(courseModules, siblings(courseModules, courseId));
    if (count >= MAX_MODULES_PER_COURSE) {
      throw limitReached(`A course can have up to ${MAX_MODULES_PER_COURSE} modules`);
    }
    await tx.insert(courseModules).values({ courseId, title, position: count + 1 });
  });

/** Finds the course of a module. Archived modules look as if they do not exist. */
async function changeModule(
  db: Database,
  request: FastifyRequest,
  moduleId: string,
  change: (tx: Transaction, course: CourseRow) => Promise<void>,
): Managed {
  const live = and(eq(courseModules.id, moduleId), isNull(courseModules.archivedAt));
  const [found] = await db
    .select({ courseId: courseModules.courseId })
    .from(courseModules)
    .where(live);
  if (!found) throw notFound("Module not found");
  return changeCourse(db, request, found.courseId, "update", async (tx, course) => {
    if ((await tx.$count(courseModules, live)) === 0) throw notFound("Module not found");
    await change(tx, course);
  });
}

export const renameModule = (
  db: Database,
  request: FastifyRequest,
  moduleId: string,
  title: string,
) =>
  changeModule(db, request, moduleId, async (tx) => {
    await tx.update(courseModules).set({ title }).where(eq(courseModules.id, moduleId));
  });

export const moveModule = (
  db: Database,
  request: FastifyRequest,
  moduleId: string,
  position: number,
) =>
  changeModule(db, request, moduleId, (tx, course) =>
    renumber(tx, courseModules, course.id, { id: moduleId, position }),
  );

const archived = () => ({ archivedAt: new Date(), position: null });

/** Progress points to lessons, so they are archived instead of deleted. */
async function afterRemoval(tx: Transaction, course: CourseRow) {
  if (course.status === "PUBLISHED" && (await countLessons(tx, course.id)) === 0) {
    throw courseEmpty();
  }
  await completeFinishedEnrollments(tx, course.id);
}

export const removeModule = (db: Database, request: FastifyRequest, moduleId: string) =>
  changeModule(db, request, moduleId, async (tx, course) => {
    await tx.update(courseLessons).set(archived()).where(siblings(courseLessons, moduleId));
    await tx.update(courseModules).set(archived()).where(eq(courseModules.id, moduleId));
    await renumber(tx, courseModules, course.id);
    await afterRemoval(tx, course);
  });

export const addLesson = (
  db: Database,
  request: FastifyRequest,
  moduleId: string,
  input: CourseLessonInput,
) =>
  changeModule(db, request, moduleId, async (tx, course) => {
    const count = await tx.$count(courseLessons, siblings(courseLessons, moduleId));
    if (count >= MAX_LESSONS_PER_MODULE) {
      throw limitReached(`A module can have up to ${MAX_LESSONS_PER_MODULE} lessons`);
    }
    await tx
      .insert(courseLessons)
      .values({ ...input, moduleId, courseId: course.id, position: count + 1 });
    if (course.status === "PUBLISHED" && !course.moderatedAt) await courseUpdated(tx, course);
  });

type LessonRow = typeof courseLessons.$inferSelect;

async function changeLesson(
  db: Database,
  request: FastifyRequest,
  lessonId: string,
  change: (tx: Transaction, lesson: LessonRow, course: CourseRow) => Promise<void>,
): Managed {
  const live = and(eq(courseLessons.id, lessonId), isNull(courseLessons.archivedAt));
  const [found] = await db
    .select({ courseId: courseLessons.courseId })
    .from(courseLessons)
    .where(live);
  if (!found) throw notFound("Lesson not found");
  return changeCourse(db, request, found.courseId, "update", async (tx, course) => {
    const [lesson] = await tx.select().from(courseLessons).where(live);
    if (!lesson) throw notFound("Lesson not found");
    await change(tx, lesson, course);
  });
}

export const saveLesson = (
  db: Database,
  request: FastifyRequest,
  lessonId: string,
  input: CourseLessonInput,
) =>
  changeLesson(db, request, lessonId, async (tx) => {
    await tx.update(courseLessons).set(input).where(eq(courseLessons.id, lessonId));
  });

export const moveLesson = (
  db: Database,
  request: FastifyRequest,
  lessonId: string,
  position: number,
) =>
  changeLesson(db, request, lessonId, (tx, lesson) =>
    renumber(tx, courseLessons, lesson.moduleId, { id: lessonId, position }),
  );

export const removeLesson = (db: Database, request: FastifyRequest, lessonId: string) =>
  changeLesson(db, request, lessonId, async (tx, lesson, course) => {
    await tx.update(courseLessons).set(archived()).where(eq(courseLessons.id, lessonId));
    await renumber(tx, courseLessons, lesson.moduleId);
    await afterRemoval(tx, course);
  });

type NewResource = Omit<typeof courseResources.$inferInsert, "lessonId" | "position">;

const addResource = (
  db: Database,
  request: FastifyRequest,
  lessonId: string,
  resource: NewResource,
) =>
  changeLesson(db, request, lessonId, async (tx) => {
    const own = eq(courseResources.lessonId, lessonId);
    if ((await tx.$count(courseResources, own)) >= MAX_RESOURCES_PER_LESSON) {
      throw limitReached(`A lesson can have up to ${MAX_RESOURCES_PER_LESSON} materials`);
    }
    const [last] = await tx
      .select({ position: sql<number>`coalesce(max(${courseResources.position}), 0)` })
      .from(courseResources)
      .where(own);
    await tx
      .insert(courseResources)
      .values({ ...resource, lessonId, position: last!.position + 1 });
  });

export const addLink = (
  db: Database,
  request: FastifyRequest,
  lessonId: string,
  { type, title, url }: ResourceLinkInput,
) => addResource(db, request, lessonId, { type, title, externalUrl: url });

export async function addFile(
  db: Database,
  storage: FileStorage,
  request: FastifyRequest,
  lessonId: string,
  { type, title }: ResourceFileQuery,
): Managed {
  const [lesson] = await db
    .select({ courseId: courseLessons.courseId })
    .from(courseLessons)
    .where(eq(courseLessons.id, lessonId));
  if (!lesson) throw notFound("Lesson not found");
  // Refuses strangers before anything is stored.
  await getManagedCourse(db, request, lesson.courseId);
  const declaredType = request.headers["content-type"];
  const file = checkFile(request.body, declaredType, COURSE_FILE_MIME_TYPES[type]);
  return withFile(storage, lesson.courseId, file, (storagePath) =>
    addResource(db, request, lessonId, {
      type,
      title,
      storagePath,
      mimeType: file.mimeType,
      sizeBytes: file.content.length,
    }),
  );
}

export async function removeResource(
  db: Database,
  storage: FileStorage,
  request: FastifyRequest,
  resourceId: string,
): Managed {
  const [found] = await db
    .select({ lessonId: courseResources.lessonId })
    .from(courseResources)
    .where(eq(courseResources.id, resourceId));
  if (!found) throw notFound("Material not found");
  return changeLesson(db, request, found.lessonId, async (tx) => {
    const [removed] = await tx
      .delete(courseResources)
      .where(eq(courseResources.id, resourceId))
      .returning({ storagePath: courseResources.storagePath });
    if (!removed) throw notFound("Material not found");
    if (removed.storagePath) await storage.remove(BUCKET, [removed.storagePath]);
  });
}
