"use client";

import type { ManagedCourse } from "@mschools/types";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pager } from "@/components/pager";
import { Button } from "@/components/ui/button";
import { Loading, Message } from "@/components/ui/message";
import { Table } from "@/components/ui/table";
import { api, errorMessage } from "@/lib/api";
import { enrollmentStatusLabel } from "@/lib/labels";
import { formatDay, useTimeZone } from "@/lib/time";

export function Students({ course }: { course: ManagedCourse }) {
  const queryClient = useQueryClient();
  const timeZone = useTimeZone();
  const [page, setPage] = useState(1);
  const { data, error } = useQuery({
    queryKey: ["course-students", course.id, page],
    queryFn: () => api.managedCourses.students(course.id, { page }),
    placeholderData: keepPreviousData,
  });
  const access = useMutation({
    mutationFn: (input: { id: string; hasAccess: boolean }) =>
      api.managedCourses.setAccess(input.id, input.hasAccess),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["course-students", course.id] }),
  });
  const lessonCount = course.modules.reduce((sum, { lessons }) => sum + lessons.length, 0);
  const problem = error ?? access.error;
  return (
    <>
      <h2 className="text-xl font-semibold">Students</h2>
      {problem && <Message tone="error">{errorMessage(problem)}</Message>}
      {(!data || !timeZone) && !error && <Loading />}
      {data && timeZone && (
        <>
          <Table
            headings={["Name", "Enrolled", "Progress", "Status", "Access"]}
            empty={data.data.length === 0 && "No students yet."}
          >
            {data.data.map((student) => {
              const isRevoked = student.status === "REVOKED";
              return (
                <tr key={student.enrollmentId}>
                  <td>{student.studentName}</td>
                  <td>{formatDay(student.enrolledAt, timeZone)}</td>
                  <td>
                    {student.completedLessons} of {lessonCount}
                  </td>
                  <td>{enrollmentStatusLabel[student.status]}</td>
                  <td>
                    {student.status !== "WITHDRAWN" && (
                      <Button
                        variant="ghost"
                        aria-label={`${isRevoked ? "Restore" : "Remove"} access of ${student.studentName}`}
                        disabled={access.isPending}
                        onClick={() =>
                          access.mutate({ id: student.enrollmentId, hasAccess: isRevoked })
                        }
                      >
                        {isRevoked ? "Restore" : "Remove"}
                      </Button>
                    )}
                  </td>
                </tr>
              );
            })}
          </Table>
          <Pager meta={data.meta} onPage={setPage} />
        </>
      )}
    </>
  );
}
