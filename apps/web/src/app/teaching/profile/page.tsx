"use client";

import { AccountArea } from "@/components/account-area";
import { TutorProfileEditor } from "@/components/tutor-profile-editor";
import { Message } from "@/components/ui/message";

export default function TutorProfilePage() {
  return (
    <AccountArea title="Tutor profile" permission="tutor_profile.manage">
      {(account) =>
        account.roles.includes("TUTOR") ? (
          <TutorProfileEditor tutorId={account.id} />
        ) : (
          <Message tone="error">You are not a tutor.</Message>
        )
      }
    </AccountArea>
  );
}
