"use client";

import { COURSE_STATUSES, type CourseStatus } from "@mschools/constants";
import type { AdminCourseListQuery } from "@mschools/validation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { AccountArea } from "@/components/account-area";
import { CourseTable } from "@/components/course-table";
import { Pager } from "@/components/pager";
import { Button } from "@/components/ui/button";
import { FilterField, InputField } from "@/components/ui/field";
import { Loading, Message } from "@/components/ui/message";
import { api, errorMessage } from "@/lib/api";
import { courseStatusLabel } from "@/lib/labels";

export default function AdminCoursesPage() {
  return (
    <AccountArea title="All courses" permission="report.view">
      {() => <AllCourses />}
    </AccountArea>
  );
}

function AllCourses() {
  const [query, setQuery] = useState<Partial<AdminCourseListQuery>>({ page: 1 });
  const { data, error } = useQuery({
    queryKey: ["managed-courses", "all", query],
    queryFn: () => api.admin.courses(query),
    placeholderData: keepPreviousData,
  });
  const search = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const text = (name: string) => String(values.get(name) ?? "").trim() || undefined;
    setQuery({
      page: 1,
      search: text("search"),
      status: text("status") as CourseStatus | undefined,
    });
  };
  return (
    <>
      <form onSubmit={search} className="grid items-end gap-4 sm:grid-cols-[1fr_auto_auto]">
        <InputField label="Title or tutor" name="search" type="search" maxLength={100} />
        <FilterField
          label="Status"
          name="status"
          options={COURSE_STATUSES.map((status) => ({
            value: status,
            label: courseStatusLabel[status],
          }))}
        />
        <Button type="submit">Search</Button>
      </form>
      {error && <Message tone="error">{errorMessage(error)}</Message>}
      {!data && !error && <Loading />}
      {data && (
        <>
          <CourseTable courses={data.data} empty="No courses match." />
          <Pager meta={data.meta} onPage={(page) => setQuery({ ...query, page })} />
        </>
      )}
    </>
  );
}
