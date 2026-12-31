import {
  courseCategories,
  courseEnrollments,
  courseLessons,
  courseModules,
  courseResources,
  courses,
  type Database,
  languages,
  type Transaction,
  tutorProfiles,
  userProfiles,
  users,
} from "@mschools/database";
import type {
  CourseCard,
  CourseResource,
  CourseSummary,
  ManagedCourse,
  PublicCourse,
} from "@mschools/types";
import type { AdminCourseListQuery, CourseListQuery } from "@mschools/validation";
import { and, asc, desc, eq, ilike, inArray, isNull, or, type SQL, sql } from "drizzle-orm";
import { escapeLike } from "../../utils/sql.js";

type Db = Database | Transaction;
export type CourseRow = typeof courses.$inferSelect;
export type WithCover<T> = Omit<T, "coverUrl"> & { coverPath: string | null };

/** In the catalog, and open to new students. */
export const isListed = and(
  eq(courses.status, "PUBLISHED"),
  isNull(courses.moderatedAt),
  eq(tutorProfiles.status, "ACTIVE"),
  eq(users.status, "ACTIVE"),
);

/** Lessons of an archived module are archived with it. */
export const lessonCount = sql<number>`(
  select count(*)::int from ${courseLessons}
  where ${courseLessons.courseId} = ${courses.id} and ${courseLessons.archivedAt} is null
)`;
const studentCount = sql<number>`(
  select count(*)::int from ${courseEnrollments}
  where ${courseEnrollments.courseId} = ${courses.id}
    and ${courseEnrollments.status} in ('ACTIVE', 'COMPLETED')
)`;

const cardColumns = {
  slug: courses.slug,
  title: courses.title,
  coverPath: courses.coverPath,
  level: courses.level,
  category: courseCategories.name,
  language: languages.name,
  tutorName: userProfiles.fullName,
  tutorSlug: tutorProfiles.slug,
  lessonCount,
};

export const listCourseCategories = (db: Database) =>
  db
    .select({ id: courseCategories.id, name: courseCategories.name })
    .from(courseCategories)
    .where(eq(courseCategories.isActive, true))
    .orderBy(asc(courseCategories.name));

export async function listCourses(
  db: Database,
  { page, pageSize, search, language, level, categoryId }: CourseListQuery,
): Promise<{ courses: WithCover<CourseCard>[]; total: number }> {
  const pattern = search && `%${escapeLike(search)}%`;
  const where = and(
    isListed,
    pattern ? or(ilike(courses.title, pattern), ilike(userProfiles.fullName, pattern)) : undefined,
    language ? eq(courses.languageCode, language) : undefined,
    level && eq(courses.level, level),
    categoryId ? eq(courses.categoryId, categoryId) : undefined,
  );
  const [rows, counted] = await Promise.all([
    db
      .select(cardColumns)
      .from(courses)
      .innerJoin(courseCategories, eq(courseCategories.id, courses.categoryId))
      .innerJoin(languages, eq(languages.code, courses.languageCode))
      .innerJoin(tutorProfiles, eq(tutorProfiles.userId, courses.creatorId))
      .innerJoin(users, eq(users.id, courses.creatorId))
      .innerJoin(userProfiles, eq(userProfiles.userId, courses.creatorId))
      .where(where)
      .orderBy(desc(courses.publishedAt), asc(courses.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(courses)
      .innerJoin(tutorProfiles, eq(tutorProfiles.userId, courses.creatorId))
      .innerJoin(users, eq(users.id, courses.creatorId))
      .innerJoin(userProfiles, eq(userProfiles.userId, courses.creatorId))
      .where(where),
  ]);
  return { courses: rows, total: counted[0]?.total ?? 0 };
}

export async function findPublicCourse(
  db: Database,
  slug: string,
): Promise<WithCover<PublicCourse> | undefined> {
  const [found] = await db
    .select({
      ...cardColumns,
      id: courses.id,
      description: courses.description,
      objectives: courses.objectives,
    })
    .from(courses)
    .innerJoin(courseCategories, eq(courseCategories.id, courses.categoryId))
    .innerJoin(languages, eq(languages.code, courses.languageCode))
    .innerJoin(tutorProfiles, eq(tutorProfiles.userId, courses.creatorId))
    .innerJoin(users, eq(users.id, courses.creatorId))
    .innerJoin(userProfiles, eq(userProfiles.userId, courses.creatorId))
    .where(and(eq(courses.slug, slug), isListed));
  if (!found) return undefined;
  const modules = await loadModules(db, found.id);
  return {
    ...found,
    // Modules without lessons are still being written.
    modules: modules
      .filter(({ lessons }) => lessons.length > 0)
      .map(({ id, title, lessons }) => ({
        id,
        title,
        lessons: lessons.map((lesson) => ({
          id: lesson.id,
          title: lesson.title,
          isPreview: lesson.isPreview,
        })),
      })),
  };
}

/** Modules and lessons in order, without archived ones. */
export async function loadModules(db: Db, courseId: string) {
  const [modules, lessons] = [
    await db
      .select({ id: courseModules.id, title: courseModules.title })
      .from(courseModules)
      .where(and(eq(courseModules.courseId, courseId), isNull(courseModules.archivedAt)))
      .orderBy(asc(courseModules.position)),
    await db
      .select({
        id: courseLessons.id,
        moduleId: courseLessons.moduleId,
        title: courseLessons.title,
        content: courseLessons.content,
        isPreview: courseLessons.isPreview,
      })
      .from(courseLessons)
      .where(and(eq(courseLessons.courseId, courseId), isNull(courseLessons.archivedAt)))
      .orderBy(asc(courseLessons.position)),
  ];
  return modules.map((module) => ({
    ...module,
    lessons: lessons.filter(({ moduleId }) => moduleId === module.id),
  }));
}

export async function loadResources(
  db: Db,
  lessonIds: string[],
): Promise<(CourseResource & { lessonId: string })[]> {
  return db
    .select({
      id: courseResources.id,
      lessonId: courseResources.lessonId,
      type: courseResources.type,
      title: courseResources.title,
      externalUrl: courseResources.externalUrl,
      sizeBytes: courseResources.sizeBytes,
    })
    .from(courseResources)
    .where(inArray(courseResources.lessonId, lessonIds))
    .orderBy(asc(courseResources.position), asc(courseResources.createdAt));
}

export async function toManagedCourse(
  db: Db,
  course: CourseRow,
): Promise<WithCover<ManagedCourse>> {
  const modules = await loadModules(db, course.id);
  const resources = await loadResources(
    db,
    modules.flatMap(({ lessons }) => lessons.map(({ id }) => id)),
  );
  return {
    id: course.id,
    tutorId: course.creatorId,
    slug: course.slug,
    status: course.status,
    coverPath: course.coverPath,
    moderationReason: course.moderatedAt && course.moderationReason,
    title: course.title,
    description: course.description,
    categoryId: course.categoryId,
    languageCode: course.languageCode,
    level: course.level,
    objectives: course.objectives,
    modules: modules.map(({ id, title, lessons }) => ({
      id,
      title,
      lessons: lessons.map((lesson) => ({
        id: lesson.id,
        title: lesson.title,
        content: lesson.content,
        isPreview: lesson.isPreview,
        resources: resources
          .filter(({ lessonId }) => lessonId === lesson.id)
          .map(({ lessonId: _, ...resource }) => resource),
      })),
    })),
  };
}

const summaries = (db: Database, where: SQL | undefined) =>
  db
    .select({
      id: courses.id,
      title: courses.title,
      status: courses.status,
      isHidden: sql<boolean>`${courses.moderatedAt} is not null`,
      tutorName: userProfiles.fullName,
      lessonCount,
      studentCount,
    })
    .from(courses)
    .innerJoin(userProfiles, eq(userProfiles.userId, courses.creatorId))
    .where(where)
    .orderBy(desc(courses.createdAt), asc(courses.id))
    .$dynamic();

export const listTutorCourses = (db: Database, tutorId: string): Promise<CourseSummary[]> =>
  summaries(db, eq(courses.creatorId, tutorId));

export async function listAllCourses(
  db: Database,
  { page, pageSize, search, status }: AdminCourseListQuery,
): Promise<{ courses: CourseSummary[]; total: number }> {
  const pattern = search && `%${escapeLike(search)}%`;
  const where = and(
    status && eq(courses.status, status),
    pattern ? or(ilike(courses.title, pattern), ilike(userProfiles.fullName, pattern)) : undefined,
  );
  const [rows, counted] = await Promise.all([
    summaries(db, where)
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(courses)
      .innerJoin(userProfiles, eq(userProfiles.userId, courses.creatorId))
      .where(where),
  ]);
  return { courses: rows, total: counted[0]?.total ?? 0 };
}
