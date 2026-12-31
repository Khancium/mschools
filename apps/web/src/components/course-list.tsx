"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CourseDetailsForm } from "@/components/course-details-form";
import { CourseTable } from "@/components/course-table";
import { Button } from "@/components/ui/button";
import { Loading, Message } from "@/components/ui/message";
import { api, errorMessage } from "@/lib/api";

/** All courses of one tutor, with a form for a new one. */
export function CourseList({ tutorId }: { tutorId: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [isAdding, setIsAdding] = useState(false);
  const { data, error } = useQuery({
    queryKey: ["managed-courses", tutorId],
    queryFn: () => api.managedCourses.list(tutorId),
  });
  if (error) return <Message tone="error">{errorMessage(error)}</Message>;
  if (!data) return <Loading />;
  return (
    <>
      <CourseTable courses={data} empty="No courses yet." />
      {isAdding ? (
        <CourseDetailsForm
          title="New course"
          submitLabel="Create draft"
          save={(input) => api.managedCourses.create(tutorId, input)}
          onSaved={(course) => {
            queryClient.setQueryData(["managed-course", course.id], course);
            void queryClient.invalidateQueries({ queryKey: ["managed-courses"] });
            router.push(`/teaching/courses/${course.id}`);
          }}
        />
      ) : (
        <Button className="justify-self-start" onClick={() => setIsAdding(true)}>
          Add a course
        </Button>
      )}
    </>
  );
}
