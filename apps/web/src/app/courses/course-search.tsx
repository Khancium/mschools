"use client";

import { COURSE_LEVELS, type CourseLevel } from "@mschools/constants";
import type { CourseListQuery } from "@mschools/validation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { type FormEvent, useState } from "react";
import { CourseCover } from "@/components/course-cover";
import { Pager } from "@/components/pager";
import { Button } from "@/components/ui/button";
import { FilterField, InputField } from "@/components/ui/field";
import { Loading, Message } from "@/components/ui/message";
import { api, errorMessage } from "@/lib/api";
import { courseLevelLabel } from "@/lib/labels";
import { useCourseCategories, useLanguages } from "@/lib/options";

export function CourseSearch() {
  const [filters, setFilters] = useState<Partial<CourseListQuery>>({ page: 1 });
  const languages = useLanguages();
  const categories = useCourseCategories();
  const { data, error } = useQuery({
    queryKey: ["courses", filters],
    queryFn: () => api.courses(filters),
    placeholderData: keepPreviousData,
  });

  const applyFilters = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const text = (name: string) => String(values.get(name) ?? "").trim() || undefined;
    setFilters({
      page: 1,
      search: text("search"),
      language: text("language"),
      level: text("level") as CourseLevel | undefined,
      categoryId: text("categoryId"),
    });
  };

  return (
    <>
      <form onSubmit={applyFilters} className="grid items-end gap-4 sm:grid-cols-2 md:grid-cols-3">
        <InputField label="Title or tutor" name="search" type="search" maxLength={100} />
        <FilterField
          label="Language"
          name="language"
          options={languages.data?.map(({ code, name }) => ({ value: code, label: name }))}
        />
        <FilterField
          label="Level"
          name="level"
          options={COURSE_LEVELS.map((level) => ({ value: level, label: courseLevelLabel[level] }))}
        />
        <FilterField
          label="Category"
          name="categoryId"
          options={categories.data?.map(({ id, name }) => ({ value: id, label: name }))}
        />
        <Button type="submit" className="justify-self-start">
          Search
        </Button>
      </form>
      {error && <Message tone="error">{errorMessage(error)}</Message>}
      {!data && !error && <Loading />}
      {data && (
        <>
          {data.data.length === 0 && (
            <p className="text-sm text-muted-foreground">No courses match.</p>
          )}
          <ul className="grid gap-4 sm:grid-cols-2">
            {data.data.map((course) => (
              <li
                key={course.slug}
                className="grid content-start gap-3 rounded-xl border bg-card p-4 text-sm"
              >
                <CourseCover url={course.coverUrl} title={course.title} />
                <Link href={`/courses/${course.slug}`} className="text-lg font-semibold underline">
                  {course.title}
                </Link>
                <p className="text-muted-foreground">
                  {course.language}, {courseLevelLabel[course.level]}, {course.lessonCount}{" "}
                  {course.lessonCount === 1 ? "lesson" : "lessons"}
                </p>
                <p className="text-muted-foreground">by {course.tutorName}</p>
              </li>
            ))}
          </ul>
          <Pager meta={data.meta} onPage={(page) => setFilters({ ...filters, page })} />
        </>
      )}
    </>
  );
}
