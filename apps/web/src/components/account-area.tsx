"use client";

import type { CurrentAccount } from "@mschools/types";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Loading, Message } from "@/components/ui/message";
import { signOut, useAccount } from "@/lib/account";
import { errorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";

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

function Navigation({ account }: { account: CurrentAccount }) {
  const pathname = usePathname();
  const can = (permission: string) => account.permissions.includes(permission);
  const isOrdinaryUser = account.roles.every((role) => role === "USER");
  const links = [
    { href: "/dashboard", label: "Dashboard" },
    { href: "/profile", label: "Profile" },
    ...(isOrdinaryUser ? [{ href: "/apply", label: "Become a tutor" }] : []),
    ...(can("report.view") ? [{ href: "/admin", label: "Admin" }] : []),
    ...(can("application.review") ? [{ href: "/admin/applications", label: "Applications" }] : []),
    ...(can("user.manage") ? [{ href: "/admin/users", label: "Users" }] : []),
    ...(can("settings.manage") ? [{ href: "/admin/settings", label: "Settings" }] : []),
    ...(can("audit.view") ? [{ href: "/admin/audit", label: "Audit log" }] : []),
  ];
  return (
    <header className="border-b">
      <nav className="mx-auto flex w-full max-w-4xl flex-wrap items-center gap-4 px-6 py-3 text-sm">
        <span className="font-semibold">mschools</span>
        {links.map(({ href, label }) => {
          const current =
            pathname === href || (href !== "/admin" && pathname.startsWith(`${href}/`));
          return (
            <Link
              key={href}
              href={href}
              aria-current={current ? "page" : undefined}
              className={cn(
                "text-muted-foreground hover:text-foreground",
                current && "text-foreground",
              )}
            >
              {label}
            </Link>
          );
        })}
        <Button variant="ghost" className="ml-auto" onClick={() => void signOut()}>
          Sign out
        </Button>
      </nav>
    </header>
  );
}
