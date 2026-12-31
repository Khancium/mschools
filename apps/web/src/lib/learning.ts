import type { EnrollmentDetail } from "@mschools/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";

export const useEnrollments = (enabled = true) =>
  useQuery({ queryKey: ["enrollments"], queryFn: api.enrollments, enabled });

export const useEnrollment = (id: string | undefined) =>
  useQuery({
    queryKey: ["enrollment", id],
    queryFn: () => api.enrollment(id!),
    enabled: id !== undefined,
  });

export function useLessonCompletion(enrollmentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { lessonId: string; isCompleted: boolean }) =>
      api.setLessonCompleted(enrollmentId, input.lessonId, input.isCompleted),
    onSuccess: (enrollment: EnrollmentDetail) => {
      queryClient.setQueryData(["enrollment", enrollmentId], enrollment);
      void queryClient.invalidateQueries({ queryKey: ["enrollments"] });
      void queryClient.invalidateQueries({ queryKey: ["overview"] });
    },
  });
}
