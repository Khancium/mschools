"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AccountArea } from "@/components/account-area";
import { LessonContent } from "@/components/lesson-content";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Loading, Message } from "@/components/ui/message";
import { api, errorMessage } from "@/lib/api";
import { useEnrollment, useEnrollments, useLessonCompletion } from "@/lib/learning";

export default function LessonPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <AccountArea title="Lesson" permission="course.browse">
      {() => <Lesson key={id} id={id} />}
    </AccountArea>
  );
}

function Lesson({ id }: { id: string }) {
  const { data: lesson, error } = useQuery({
    queryKey: ["course-lesson", id],
    queryFn: () => api.courseLesson(id),
  });
  const enrollments = useEnrollments();
  if (error) return <Message tone="error">{errorMessage(error)}</Message>;
  if (!lesson) return <Loading />;
  const enrollment = enrollments.data?.find(({ courseSlug }) => courseSlug === lesson.courseSlug);
  return (
    <>
      <Link
        href={enrollment ? `/learning/${enrollment.id}` : `/courses/${lesson.courseSlug}`}
        className="text-sm underline"
      >
        {lesson.courseTitle}
      </Link>
      <Card title={lesson.title}>
        <LessonContent content={lesson.content} resources={lesson.resources} />
      </Card>
      {enrollment && <Steps enrollmentId={enrollment.id} lessonId={id} />}
    </>
  );
}

function Steps({ enrollmentId, lessonId }: { enrollmentId: string; lessonId: string }) {
  const { data } = useEnrollment(enrollmentId);
  const completion = useLessonCompletion(enrollmentId);
  const lessons = data?.modules.flatMap((module) => module.lessons) ?? [];
  const index = lessons.findIndex((lesson) => lesson.id === lessonId);
  const current = lessons[index];
  if (!current) return null;
  const next = lessons[index + 1];
  return (
    <>
      {completion.error && <Message tone="error">{errorMessage(completion.error)}</Message>}
      <div className="flex flex-wrap gap-3">
        <Button
          variant={current.isCompleted ? "outline" : "default"}
          disabled={completion.isPending}
          onClick={() => completion.mutate({ lessonId, isCompleted: !current.isCompleted })}
        >
          {current.isCompleted ? "Mark as not completed" : "Mark as completed"}
        </Button>
        {next && (
          <Link href={`/lessons/${next.id}`} className={buttonVariants({ variant: "outline" })}>
            Next lesson: {next.title}
          </Link>
        )}
      </div>
    </>
  );
}
