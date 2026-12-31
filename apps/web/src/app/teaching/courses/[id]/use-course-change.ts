import type { ManagedCourse } from "@mschools/types";
import { useMutation, useQueryClient } from "@tanstack/react-query";

/** Every change returns the whole course, which replaces the one on screen. */
export function useCourseChange<T>(id: string, change: (input: T) => Promise<ManagedCourse>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: (course) => {
      queryClient.setQueryData(["managed-course", id], course);
      for (const key of ["managed-courses", "courses", "course-lesson"]) {
        void queryClient.invalidateQueries({ queryKey: [key] });
      }
    },
  });
}
