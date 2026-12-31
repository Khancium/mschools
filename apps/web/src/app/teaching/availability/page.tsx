"use client";

import { AccountArea } from "@/components/account-area";
import { AvailabilityEditor } from "@/components/availability-editor";
import { Message } from "@/components/ui/message";

export default function AvailabilityPage() {
  return (
    <AccountArea title="Availability" permission="availability.manage">
      {(account) =>
        account.roles.includes("TUTOR") ? (
          <AvailabilityEditor tutorId={account.id} />
        ) : (
          <Message tone="error">You are not a tutor.</Message>
        )
      }
    </AccountArea>
  );
}
