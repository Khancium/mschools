import {
  courseEnrollments,
  courseLessons,
  lessonProgress,
  type Transaction,
} from "@mschools/database";
import { and, eq, sql } from "drizzle-orm";

/** Completes active enrolments in which every lesson of the course is done. */
export async function completeFinishedEnrollments(
  tx: Transaction,
  courseId: string,
  enrollmentId?: string,
) {
  const live = sql`${courseLessons.courseId} = ${courseId} and ${courseLessons.archivedAt} is null`;
  await tx
    .update(courseEnrollments)
    .set({ status: "COMPLETED", completedAt: new Date() })
    .where(
      and(
        eq(courseEnrollments.courseId, courseId),
        eq(courseEnrollments.status, "ACTIVE"),
        enrollmentId ? eq(courseEnrollments.id, enrollmentId) : undefined,
        sql`exists (select 1 from ${courseLessons} where ${live})`,
        sql`not exists (
          select 1 from ${courseLessons} where ${live} and not exists (
            select 1 from ${lessonProgress}
            where ${lessonProgress.lessonId} = ${courseLessons.id}
              and ${lessonProgress.enrollmentId} = ${courseEnrollments.id}
          )
        )`,
      ),
    );
}
