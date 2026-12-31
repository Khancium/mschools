"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, buttonVariants } from "@/components/ui/button";
import { Message } from "@/components/ui/message";
import { useAccount } from "@/lib/account";
import { api, errorMessage } from "@/lib/api";
import { useEnrollments } from "@/lib/learning";

export function EnrollButton({ courseId, slug }: { courseId: string; slug: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: account } = useAccount();
  const isReady = account?.state === "ready";
  const enrollments = useEnrollments(isReady);
  const enroll = useMutation({
    mutationFn: () => api.enroll(courseId),
    onSuccess: (enrollment) => {
      queryClient.setQueryData(["enrollment", enrollment.id], enrollment);
      void queryClient.invalidateQueries({ queryKey: ["enrollments"] });
      void queryClient.invalidateQueries({ queryKey: ["overview"] });
      router.push(`/learning/${enrollment.id}`);
    },
  });

  if (!account || (isReady && enrollments.isPending)) return null;
  if (!isReady) {
    return (
      <Link href="/login" className={buttonVariants({ className: "justify-self-start" })}>
        Sign in to enrol
      </Link>
    );
  }
  const current = enrollments.data?.find(({ courseSlug }) => courseSlug === slug);
  if (current) {
    return (
      <Link
        href={`/learning/${current.id}`}
        className={buttonVariants({ className: "justify-self-start" })}
      >
        Continue learning
      </Link>
    );
  }
  return (
    <>
      <Button
        className="justify-self-start"
        disabled={enroll.isPending || enroll.isSuccess}
        onClick={() => enroll.mutate()}
      >
        Enrol
      </Button>
      {enroll.error && <Message tone="error">{errorMessage(enroll.error)}</Message>}
    </>
  );
}
