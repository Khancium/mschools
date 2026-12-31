"use client";

import type { CourseStatus } from "@mschools/constants";
import type { ManagedCourse } from "@mschools/types";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import { type FormEvent, useState } from "react";
import { AccountArea } from "@/components/account-area";
import { CourseCover } from "@/components/course-cover";
import { CourseDetailsForm } from "@/components/course-details-form";
import { FileButton } from "@/components/file-button";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { InputField } from "@/components/ui/field";
import { Loading, Message } from "@/components/ui/message";
import { api, errorMessage } from "@/lib/api";
import { courseStatusLabel } from "@/lib/labels";
import { CourseContent } from "./course-content";
import { Students } from "./students";
import { useCourseChange } from "./use-course-change";

export default function EditCoursePage() {
  const { id } = useParams<{ id: string }>();
  return (
    <AccountArea title="Edit course" permission="course.manage">
      {(account) => (
        <CourseEditor
          id={id}
          accountId={account.id}
          isAdmin={account.permissions.includes("report.view")}
        />
      )}
    </AccountArea>
  );
}

function CourseEditor({
  id,
  accountId,
  isAdmin,
}: {
  id: string;
  accountId: string;
  isAdmin: boolean;
}) {
  const { data: course, error } = useQuery({
    queryKey: ["managed-course", id],
    queryFn: () => api.managedCourses.get(id),
    refetchOnWindowFocus: false,
  });
  const details = useCourseChange(id, (saved: ManagedCourse) => Promise.resolve(saved));
  if (error) return <Message tone="error">{errorMessage(error)}</Message>;
  if (!course) return <Loading />;
  const isOwner = course.tutorId === accountId;
  return (
    <>
      <Link href={isOwner ? "/teaching/courses" : "/admin/courses"} className="text-sm underline">
        {isOwner ? "All my courses" : "All courses"}
      </Link>
      <Publication course={course} />
      {isAdmin && !isOwner && <Moderation course={course} />}
      <CourseDetailsForm
        title="Details"
        submitLabel="Save details"
        course={course}
        save={(input) => api.managedCourses.save(id, input)}
        onSaved={(saved) => details.mutate(saved)}
      />
      <Cover course={course} />
      <CourseContent course={course} />
      <Students course={course} />
    </>
  );
}

const statusExplanation: Record<CourseStatus, string> = {
  DRAFT: "Only you and administrators can see this course.",
  PUBLISHED: "Students can find this course and enrol. Enrolling is free until payments exist.",
  ARCHIVED: "New students cannot enrol. Students who are enrolled keep their access.",
};

function Publication({ course }: { course: ManagedCourse }) {
  const change = useCourseChange(course.id, (status: "PUBLISHED" | "ARCHIVED") =>
    api.managedCourses.setStatus(course.id, status),
  );
  return (
    <Card
      title={`${course.title}: ${courseStatusLabel[course.status]}`}
      description={statusExplanation[course.status]}
    >
      {course.moderationReason && (
        <Message tone="error">
          An administrator has hidden this course: {course.moderationReason}
        </Message>
      )}
      {change.error && <Message tone="error">{errorMessage(change.error)}</Message>}
      <div className="flex flex-wrap items-center gap-3">
        {course.status !== "PUBLISHED" && (
          <Button disabled={change.isPending} onClick={() => change.mutate("PUBLISHED")}>
            Publish
          </Button>
        )}
        {course.status !== "ARCHIVED" && (
          <Button
            variant="outline"
            disabled={change.isPending}
            onClick={() => change.mutate("ARCHIVED")}
          >
            Archive
          </Button>
        )}
        {course.status === "PUBLISHED" && !course.moderationReason && (
          <Link href={`/courses/${course.slug}`} className="text-sm underline">
            View public page
          </Link>
        )}
      </div>
    </Card>
  );
}

function Moderation({ course }: { course: ManagedCourse }) {
  const change = useCourseChange(course.id, (reason: string | null) =>
    api.admin.moderateCourse(course.id, reason),
  );
  const hide = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    change.mutate(String(new FormData(event.currentTarget).get("reason") ?? ""));
  };
  return (
    <Card
      title="Moderation"
      description="A hidden course is closed to everyone except its tutor and administrators. The tutor sees the reason."
    >
      {change.error && <Message tone="error">{errorMessage(change.error)}</Message>}
      {course.moderationReason ? (
        <Button
          className="justify-self-start"
          disabled={change.isPending}
          onClick={() => change.mutate(null)}
        >
          Show course again
        </Button>
      ) : (
        <form onSubmit={hide} className="grid items-end gap-4 sm:grid-cols-[1fr_auto]">
          <InputField label="Reason" name="reason" required minLength={3} maxLength={500} />
          <Button type="submit" variant="destructive" disabled={change.isPending}>
            Hide course
          </Button>
        </form>
      )}
    </Card>
  );
}

function Cover({ course }: { course: ManagedCourse }) {
  const [file, setFile] = useState<string | null>(null);
  const upload = useCourseChange(course.id, (image: File) =>
    api.managedCourses.setCover(course.id, image),
  );
  const remove = useCourseChange(course.id, () => api.managedCourses.removeCover(course.id));
  const isPending = upload.isPending || remove.isPending;
  const error = upload.error ?? remove.error;
  return (
    <Card title="Cover" description="JPEG, PNG or WebP, up to 2 MB.">
      <div className="max-w-sm">
        <CourseCover url={course.coverUrl} title={course.title} />
      </div>
      {error && <Message tone="error">{errorMessage(error)}</Message>}
      <div className="flex flex-wrap items-center gap-3">
        <FileButton
          label="Upload cover"
          accept="image/jpeg,image/png,image/webp"
          disabled={isPending}
          onFile={(image) => {
            setFile(image.name);
            upload.mutate(image);
          }}
        />
        {course.coverUrl && (
          <Button variant="ghost" disabled={isPending} onClick={() => remove.mutate(undefined)}>
            Remove cover
          </Button>
        )}
        {upload.isPending && <span className="text-sm">Uploading {file}…</span>}
      </div>
    </Card>
  );
}
