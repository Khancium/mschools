import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CourseCover } from "@/components/course-cover";
import { Card } from "@/components/ui/card";
import { courseLevelLabel } from "@/lib/labels";
import { getPublicCourse } from "@/lib/public-api";
import { EnrollButton } from "./enroll-button";

interface Props {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const course = await getPublicCourse((await params).slug);
  if (!course) return { title: "Course not found | mschools" };
  return { title: `${course.title} | mschools`, description: course.description.slice(0, 160) };
}

export default async function CoursePage({ params }: Props) {
  const course = await getPublicCourse((await params).slug);
  if (!course) notFound();
  return (
    <>
      <Link href="/courses" className="text-sm underline">
        All courses
      </Link>
      <div className="grid items-start gap-6 sm:grid-cols-2">
        <CourseCover url={course.coverUrl} title={course.title} />
        <div className="grid gap-3">
          <h1 className="text-2xl font-semibold">{course.title}</h1>
          <p className="text-sm text-muted-foreground">
            {course.language}, {courseLevelLabel[course.level]}, {course.category}
          </p>
          <p className="text-sm">
            by{" "}
            <Link href={`/tutors/${course.tutorSlug}`} className="underline">
              {course.tutorName}
            </Link>
          </p>
          <EnrollButton courseId={course.id} slug={course.slug} />
        </div>
      </div>
      <Card title="About this course">
        <p className="text-sm whitespace-pre-line">{course.description}</p>
      </Card>
      {course.objectives.length > 0 && (
        <Card title="What you will learn">
          <ul className="list-disc pl-5 text-sm">
            {course.objectives.map((objective, index) => (
              <li key={index}>{objective}</li>
            ))}
          </ul>
        </Card>
      )}
      <Card title="Lessons">
        {course.modules.map((module) => (
          <section key={module.id} className="grid gap-2 text-sm">
            <h3 className="font-semibold">{module.title}</h3>
            <ol className="grid list-decimal gap-1 pl-5">
              {module.lessons.map((lesson) => (
                <li key={lesson.id}>
                  {lesson.isPreview ? (
                    <Link href={`/lessons/${lesson.id}`} className="underline">
                      {lesson.title} (preview)
                    </Link>
                  ) : (
                    lesson.title
                  )}
                </li>
              ))}
            </ol>
          </section>
        ))}
      </Card>
    </>
  );
}
