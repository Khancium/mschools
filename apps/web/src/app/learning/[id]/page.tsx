"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AccountArea } from "@/components/account-area";
import { Progress } from "@/components/progress";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Loading, Message } from "@/components/ui/message";
import { api, errorMessage } from "@/lib/api";
import { useEnrollment } from "@/lib/learning";

export default function EnrolledCoursePage() {
  const { id } = useParams<{ id: string }>();
  return (
    <AccountArea title="My learning" permission="course.enroll">
      {() => <EnrolledCourse id={id} />}
    </AccountArea>
  );
}

function EnrolledCourse({ id }: { id: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data, error } = useEnrollment(id);
  const leave = useMutation({
    mutationFn: () => api.leaveCourse(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["enrollments"] });
      void queryClient.invalidateQueries({ queryKey: ["overview"] });
      router.push("/learning");
    },
  });
  if (error) return <Message tone="error">{errorMessage(error)}</Message>;
  if (!data) return <Loading />;
  if (!data.isAvailable) return <p>This course is not available at the moment.</p>;

  const next = data.modules.flatMap(({ lessons }) => lessons).find((item) => !item.isCompleted);
  return (
    <>
      <Link href="/learning" className="text-sm underline">
        All my courses
      </Link>
      <Card title={data.courseTitle} description={`by ${data.tutorName}`}>
        <Progress completed={data.completedLessons} total={data.lessonCount} />
        {data.status === "COMPLETED" && (
          <Message tone="success">You have completed this course.</Message>
        )}
        {next && (
          <p className="text-sm">
            Next:{" "}
            <Link href={`/lessons/${next.id}`} className="font-medium underline">
              {next.title}
            </Link>
          </p>
        )}
      </Card>
      {data.modules.map((module) => (
        <Card key={module.id} title={module.title}>
          <ol className="grid gap-2 text-sm">
            {module.lessons.map((lesson) => (
              <li key={lesson.id} className="flex gap-2">
                <span aria-hidden className="w-4">
                  {lesson.isCompleted ? "✓" : "○"}
                </span>
                <Link href={`/lessons/${lesson.id}`} className="underline">
                  {lesson.title}
                </Link>
                {lesson.isCompleted && <span className="sr-only">completed</span>}
              </li>
            ))}
          </ol>
        </Card>
      ))}
      {leave.error && <Message tone="error">{errorMessage(leave.error)}</Message>}
      <Button
        variant="outline"
        className="justify-self-start"
        disabled={leave.isPending}
        onClick={() => {
          if (window.confirm("Leave this course? Your progress is kept.")) leave.mutate();
        }}
      >
        Leave course
      </Button>
    </>
  );
}
