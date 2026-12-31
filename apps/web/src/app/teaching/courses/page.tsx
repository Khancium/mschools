"use client";

import { AccountArea } from "@/components/account-area";
import { CourseList } from "@/components/course-list";
import { Message } from "@/components/ui/message";

export default function TeachingCoursesPage() {
  return (
    <AccountArea title="My courses" permission="course.manage">
      {(account) =>
        account.roles.includes("TUTOR") ? (
          <CourseList tutorId={account.id} />
        ) : (
          <Message tone="error">You are not a tutor.</Message>
        )
      }
    </AccountArea>
  );
}
