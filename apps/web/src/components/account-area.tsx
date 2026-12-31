"use client";

import type { CurrentAccount } from "@mschools/types";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect } from "react";
import { Navigation } from "@/components/navigation";
import { Button } from "@/components/ui/button";
import { Loading, Message } from "@/components/ui/message";
import { signOut, useAccount } from "@/lib/account";
import { errorMessage } from "@/lib/api";

interface AccountAreaProps {
  title: string;
  /** Hides the page from accounts that the backend would refuse anyway. */
  permission?: string;
  children: (account: CurrentAccount) => ReactNode;
}

/** Layout for signed-in pages. The backend makes the actual access decisions. */
export function AccountArea({ title, permission, children }: AccountAreaProps) {
  const router = useRouter();
  const { data, error } = useAccount();
  const state = data?.state;

  useEffect(() => {
    if (state === "signed-out") router.replace("/login");
    if (state === "unregistered") router.replace("/complete-registration");
  }, [state, router]);

  if (error) {
    return (
      <main className="mx-auto max-w-md p-6">
        <Message tone="error">{errorMessage(error)}</Message>
      </main>
    );
  }
  if (data?.state === "inactive") {
    return (
      <main className="mx-auto grid max-w-md gap-4 p-6">
        <Message tone="error">This account is not active. Contact support for help.</Message>
        <Button variant="outline" onClick={() => void signOut()}>
          Sign out
        </Button>
      </main>
    );
  }
  if (data?.state !== "ready") return <Loading />;

  const { account } = data;
  return (
    <>
      <Navigation account={account} />
      <main className="mx-auto grid w-full max-w-4xl gap-6 p-6">
        <h1 className="text-2xl font-semibold">{title}</h1>
        {permission && !account.permissions.includes(permission) ? (
          <Message tone="error">You do not have access to this page.</Message>
        ) : (
          children(account)
        )}
      </main>
    </>
  );
}
