"use client";

import { AccountArea } from "@/components/account-area";
import { ServiceManager } from "@/components/service-manager";
import { Message } from "@/components/ui/message";

export default function ServicesPage() {
  return (
    <AccountArea title="Services" permission="service.manage">
      {(account) =>
        account.roles.includes("TUTOR") ? (
          <ServiceManager tutorId={account.id} />
        ) : (
          <Message tone="error">You are not a tutor.</Message>
        )
      }
    </AccountArea>
  );
}
