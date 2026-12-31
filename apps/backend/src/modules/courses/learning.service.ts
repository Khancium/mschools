import {
  courseEnrollments,
  courseLessons,
  courseResources,
  courses,
  type Database,
  lessonProgress,
  type Transaction,
  tutorProfiles,
  userProfiles,
  users,
} from "@mschools/database";
import type {
  CourseLesson,
  CourseStudent,
  Enrollment,
  EnrollmentDetail,
  FileLink,
} from "@mschools/types";
import type { PaginationQuery } from "@mschools/validation";
import { and, asc, desc, eq, inArray, isNull, type SQL, sql } from "drizzle-orm";
import type { FastifyRequest } from "fastify";
import { currentAccount } from "../../middleware/authenticate.js";
import { assertOwnerOrAdmin, isAdmin } from "../../middleware/authorize.js";
import { recordAudit } from "../../services/audit.js";
import type { FileStorage } from "../../services/file-storage.js";
import { AppError, forbidden, notFound } from "../../utils/errors.js";
import type { Account } from "../auth/auth.repository.js";
import { courseAccessChanged, courseEnrolled } from "../notifications/events.js";
import { lockAccount } from "../users/users.repository.js";
import {
  isListed,
  lessonCount,
  loadModules,
  loadResources,
  type WithCover,
} from "./courses.repository.js";
import { completeFinishedEnrollments } from "./progress.js";

const LINK_SECONDS = 3600;

/** Lessons that were archived later do not count. */
const completedLessons = sql<number>`(
  select count(*)::int from ${lessonProgress}
  inner join ${courseLessons} on ${courseLessons.id} = ${lessonProgress.lessonId}
  where ${lessonProgress.enrollmentId} = ${courseEnrollments.id}
    and ${courseLessons.archivedAt} is null
)`;

const isEnrolled = inArray(courseEnrollments.status, ["ACTIVE", "COMPLETED"]);

async function findEnrollments(
  db: Database | Transaction,
  where: SQL | undefined,
): Promise<(WithCover<Enrollment> & { courseId: string })[]> {
  const rows = await db
    .select({
      id: courseEnrollments.id,
      courseId: courses.id,
      courseSlug: courses.slug,
      courseTitle: courses.title,
      coverPath: courses.coverPath,
      tutorName: userProfiles.fullName,
      status: courseEnrollments.status,
      isAvailable: sql<boolean>`${courses.moderatedAt} is null`,
      enrolledAt: courseEnrollments.enrolledAt,
      completedAt: courseEnrollments.completedAt,
      lessonCount,
      completedLessons,
    })
    .from(courseEnrollments)
    .innerJoin(courses, eq(courses.id, courseEnrollments.courseId))
    .innerJoin(userProfiles, eq(userProfiles.userId, courses.creatorId))
    .where(and(where, isEnrolled))
    .orderBy(desc(courseEnrollments.enrolledAt));
  return rows.map((row) => ({
    ...row,
    enrolledAt: row.enrolledAt.toISOString(),
    completedAt: row.completedAt?.toISOString() ?? null,
  }));
}

export async function listEnrollments(
  db: Database,
  studentId: string,
): Promise<WithCover<Enrollment>[]> {
  const rows = await findEnrollments(db, eq(courseEnrollments.studentId, studentId));
  return rows.map(({ courseId: _, ...enrollment }) => enrollment);
}

/** Only the student sees an enrolment. */
export async function getEnrollment(
  db: Database | Transaction,
  studentId: string,
  id: string,
): Promise<WithCover<EnrollmentDetail>> {
  const [found] = await findEnrollments(
    db,
    and(eq(courseEnrollments.id, id), eq(courseEnrollments.studentId, studentId)),
  );
  if (!found) throw notFound("Course not found");
  const { courseId, ...enrollment } = found;
  const modules = await loadModules(db, courseId);
  const done = await db
    .select({ lessonId: lessonProgress.lessonId })
    .from(lessonProgress)
    .where(eq(lessonProgress.enrollmentId, id));
  const completed = new Set(done.map(({ lessonId }) => lessonId));
  return {
    ...enrollment,
    modules: modules
      .filter(({ lessons }) => lessons.length > 0)
      .map((module) => ({
        id: module.id,
        title: module.title,
        lessons: module.lessons.map(({ id: lessonId, title }) => ({
          id: lessonId,
          title,
          isCompleted: completed.has(lessonId),
        })),
      })),
  };
}

/**
 * Enrolling grants access and says nothing about payment. Paid courses need the
 * payment module. Enrolling again after leaving keeps the earlier progress.
 */
export async function enroll(
  db: Database,
  account: Account,
  courseId: string,
): Promise<WithCover<EnrollmentDetail>> {
  return db.transaction(async (tx) => {
    const student = await lockAccount(tx, account.id);
    if (student?.status !== "ACTIVE") throw forbidden();
    const [course] = await tx
      .select({ creatorId: courses.creatorId })
      .from(courses)
      .innerJoin(tutorProfiles, eq(tutorProfiles.userId, courses.creatorId))
      .innerJoin(users, eq(users.id, courses.creatorId))
      .where(and(eq(courses.id, courseId), isListed));
    if (!course) throw notFound("Course not found");
    if (course.creatorId === account.id) throw forbidden("You cannot enrol in your own course");

    const own = and(
      eq(courseEnrollments.courseId, courseId),
      eq(courseEnrollments.studentId, account.id),
    );
    const [existing] = await tx.select().from(courseEnrollments).where(own);
    if (existing?.status === "REVOKED") {
      throw new AppError(403, "ENROLLMENT_REVOKED", "Your access to this course was removed");
    }
    let id = existing?.id;
    if (existing?.status === "WITHDRAWN") {
      await tx
        .update(courseEnrollments)
        .set({ status: "ACTIVE", enrolledAt: new Date(), completedAt: null })
        .where(own);
      await completeFinishedEnrollments(tx, courseId, existing.id);
    }
    if (!existing) {
      const [created] = await tx
        .insert(courseEnrollments)
        .values({ courseId, studentId: account.id })
        .returning({ id: courseEnrollments.id });
      id = created!.id;
      await courseEnrolled(tx, id);
    }
    return getEnrollment(tx, account.id, id!);
  });
}

/** Locks an enrolment that gives the student access. */
async function lockEnrollment(tx: Transaction, studentId: string, id: string) {
  const [row] = await tx
    .select()
    .from(courseEnrollments)
    .where(
      and(eq(courseEnrollments.id, id), eq(courseEnrollments.studentId, studentId), isEnrolled),
    )
    .for("update");
  if (!row) throw notFound("Course not found");
  return row;
}

export const leaveCourse = (db: Database, studentId: string, id: string) =>
  db.transaction(async (tx) => {
    await lockEnrollment(tx, studentId, id);
    await tx
      .update(courseEnrollments)
      .set({ status: "WITHDRAWN" })
      .where(eq(courseEnrollments.id, id));
  });

export const setLessonCompleted = (
  db: Database,
  studentId: string,
  enrollmentId: string,
  lessonId: string,
  isCompleted: boolean,
): Promise<WithCover<EnrollmentDetail>> =>
  db.transaction(async (tx) => {
    const { courseId, status } = await lockEnrollment(tx, studentId, enrollmentId);
    const [lesson] = await tx
      .select({ id: courseLessons.id })
      .from(courseLessons)
      .innerJoin(courses, eq(courses.id, courseLessons.courseId))
      .where(
        and(
          eq(courseLessons.id, lessonId),
          eq(courseLessons.courseId, courseId),
          isNull(courseLessons.archivedAt),
          isNull(courses.moderatedAt),
        ),
      );
    if (!lesson) throw notFound("Lesson not found");
    if (isCompleted) {
      await tx
        .insert(lessonProgress)
        .values({ enrollmentId, lessonId, courseId })
        .onConflictDoNothing();
      await completeFinishedEnrollments(tx, courseId, enrollmentId);
    } else {
      const removed = await tx
        .delete(lessonProgress)
        .where(
          and(eq(lessonProgress.enrollmentId, enrollmentId), eq(lessonProgress.lessonId, lessonId)),
        )
        .returning({ lessonId: lessonProgress.lessonId });
      if (removed.length > 0 && status === "COMPLETED") {
        await tx
          .update(courseEnrollments)
          .set({ status: "ACTIVE", completedAt: null })
          .where(eq(courseEnrollments.id, enrollmentId));
      }
    }
    return getEnrollment(tx, studentId, enrollmentId);
  });

/** A live lesson that the account may open: as tutor, administrator, student or preview. */
async function findReadableLesson(db: Database, account: Account, lessonId: string) {
  const [found] = await db
    .select({
      lesson: courseLessons,
      course: courses,
      isListed: sql<boolean>`(${isListed})`,
    })
    .from(courseLessons)
    .innerJoin(courses, eq(courses.id, courseLessons.courseId))
    .innerJoin(tutorProfiles, eq(tutorProfiles.userId, courses.creatorId))
    .innerJoin(users, eq(users.id, courses.creatorId))
    .where(and(eq(courseLessons.id, lessonId), isNull(courseLessons.archivedAt)));
  if (!found) throw notFound("Lesson not found");
  const { lesson, course } = found;
  if (isAdmin(account) || course.creatorId === account.id) return found;

  if (!course.moderatedAt) {
    const enrolled = await db.$count(
      courseEnrollments,
      and(
        eq(courseEnrollments.courseId, course.id),
        eq(courseEnrollments.studentId, account.id),
        isEnrolled,
      ),
    );
    if (enrolled > 0 || (found.isListed && lesson.isPreview)) return found;
  }
  if (!found.isListed) throw notFound("Lesson not found");
  throw new AppError(403, "NOT_ENROLLED", "Enrol in the course to open this lesson");
}

export async function getLesson(
  db: Database,
  account: Account,
  lessonId: string,
): Promise<CourseLesson> {
  const { lesson, course } = await findReadableLesson(db, account, lessonId);
  const resources = await loadResources(db, [lessonId]);
  return {
    id: lesson.id,
    title: lesson.title,
    content: lesson.content,
    courseSlug: course.slug,
    courseTitle: course.title,
    resources: resources.map(({ lessonId: _, ...resource }) => resource),
  };
}

const EXTENSIONS: Record<string, string> = { "application/pdf": "pdf" };

/** Pictures and audio open in the page. Documents are saved under their title. */
export async function createResourceLink(
  db: Database,
  storage: FileStorage,
  account: Account,
  resourceId: string,
): Promise<FileLink> {
  const [resource] = await db
    .select()
    .from(courseResources)
    .where(eq(courseResources.id, resourceId));
  if (!resource?.storagePath) throw notFound("Material not found");
  await findReadableLesson(db, account, resource.lessonId);
  const extension = EXTENSIONS[resource.mimeType ?? ""];
  const url = await storage.signedUrl(
    "course-files",
    resource.storagePath,
    LINK_SECONDS,
    extension && `${resource.title}.${extension}`,
  );
  return { url, expiresInSeconds: LINK_SECONDS };
}

/** Everyone who has or had access, for the tutor of the course and administrators. */
export async function listStudents(
  db: Database,
  request: FastifyRequest,
  courseId: string,
  { page, pageSize }: PaginationQuery,
): Promise<{ students: CourseStudent[]; total: number }> {
  const [course] = await db
    .select({ creatorId: courses.creatorId })
    .from(courses)
    .where(eq(courses.id, courseId));
  if (!course) throw notFound("Course not found");
  assertOwnerOrAdmin(currentAccount(request), course.creatorId);
  const where = eq(courseEnrollments.courseId, courseId);
  const [rows, total] = await Promise.all([
    db
      .select({
        enrollmentId: courseEnrollments.id,
        studentName: userProfiles.fullName,
        status: courseEnrollments.status,
        enrolledAt: courseEnrollments.enrolledAt,
        completedAt: courseEnrollments.completedAt,
        completedLessons,
      })
      .from(courseEnrollments)
      .innerJoin(userProfiles, eq(userProfiles.userId, courseEnrollments.studentId))
      .where(where)
      .orderBy(desc(courseEnrollments.enrolledAt), asc(courseEnrollments.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db.$count(courseEnrollments, where),
  ]);
  return {
    students: rows.map((row) => ({
      ...row,
      enrolledAt: row.enrolledAt.toISOString(),
      completedAt: row.completedAt?.toISOString() ?? null,
    })),
    total,
  };
}

/** The tutor or an administrator removes a student's access, or gives it back. */
export const setEnrollmentAccess = (
  db: Database,
  request: FastifyRequest,
  enrollmentId: string,
  hasAccess: boolean,
) =>
  db.transaction(async (tx) => {
    const actor = currentAccount(request);
    const [found] = await tx
      .select({
        enrollment: courseEnrollments,
        creatorId: courses.creatorId,
        courseTitle: courses.title,
      })
      .from(courseEnrollments)
      .innerJoin(courses, eq(courses.id, courseEnrollments.courseId))
      .where(eq(courseEnrollments.id, enrollmentId))
      .for("update", { of: courseEnrollments });
    if (!found) throw notFound("Student not found");
    assertOwnerOrAdmin(actor, found.creatorId);

    const { status, courseId } = found.enrollment;
    if (status === "WITHDRAWN") {
      throw new AppError(409, "INVALID_STATUS", "This student has left the course");
    }
    if (hasAccess === (status !== "REVOKED")) return;
    await tx
      .update(courseEnrollments)
      .set({ status: hasAccess ? "ACTIVE" : "REVOKED", completedAt: null })
      .where(eq(courseEnrollments.id, enrollmentId));
    if (hasAccess) await completeFinishedEnrollments(tx, courseId, enrollmentId);
    const { studentId } = found.enrollment;
    await courseAccessChanged(tx, studentId, found.courseTitle, enrollmentId, hasAccess);
    if (actor.id !== found.creatorId) {
      await recordAudit(tx, request, {
        action: hasAccess ? "enrollment.restore" : "enrollment.revoke",
        resourceType: "course_enrollment",
        resourceId: enrollmentId,
        metadata: { courseId },
      });
    }
  });
