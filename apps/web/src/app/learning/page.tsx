"use client";

import Link from "next/link";
import { AccountArea } from "@/components/account-area";
import { CourseCover } from "@/components/course-cover";
import { Progress } from "@/components/progress";
import { buttonVariants } from "@/components/ui/button";
import { Loading, Message } from "@/components/ui/message";
import { errorMessage } from "@/lib/api";
import { useEnrollments } from "@/lib/learning";

export default function LearningPage() {
  return (
    <AccountArea title="My learning" permission="course.enroll">
      {() => <MyCourses />}
    </AccountArea>
  );
}

function MyCourses() {
  const { data, error } = useEnrollments();
  if (error) return <Message tone="error">{errorMessage(error)}</Message>;
  if (!data) return <Loading />;
  return (
    <>
      {data.length === 0 && (
        <p className="text-sm text-muted-foreground">You are not enrolled in a course yet.</p>
      )}
      <ul className="grid gap-4 sm:grid-cols-2">
        {data.map((course) => (
          <li
            key={course.id}
            className="grid content-start gap-3 rounded-xl border bg-card p-4 text-sm"
          >
            <CourseCover url={course.coverUrl} title={course.courseTitle} />
            {course.isAvailable ? (
              <Link href={`/learning/${course.id}`} className="text-lg font-semibold underline">
                {course.courseTitle}
              </Link>
            ) : (
              <>
                <strong className="text-lg">{course.courseTitle}</strong>
                <p>This course is not available at the moment.</p>
              </>
            )}
            <p className="text-muted-foreground">by {course.tutorName}</p>
            <Progress completed={course.completedLessons} total={course.lessonCount} />
          </li>
        ))}
      </ul>
      <Link href="/courses" className={buttonVariants({ className: "justify-self-start" })}>
        Browse courses
      </Link>
    </>
  );
}
