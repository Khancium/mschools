"use client";

import type { CurrentAccount } from "@mschools/types";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button, buttonVariants } from "@/components/ui/button";
import { signOut, useAccount } from "@/lib/account";
import { useUnreadCount } from "@/lib/notifications";
import { cn } from "@/lib/utils";

/** For pages that everyone can see. Signed-in users keep their own navigation. */
export function PublicNavigation() {
  const { data } = useAccount();
  if (data?.state === "ready") return <Navigation account={data.account} />;
  return (
    <header className="border-b">
      <nav className="mx-auto flex w-full max-w-4xl flex-wrap items-center gap-4 px-6 py-3 text-sm">
        <Link href="/" className="font-semibold">
          mschools
        </Link>
        <Link href="/tutors" className="text-muted-foreground hover:text-foreground">
          Find a tutor
        </Link>
        <Link href="/courses" className="text-muted-foreground hover:text-foreground">
          Courses
        </Link>
        <Link href="/help" className="text-muted-foreground hover:text-foreground">
          Help
        </Link>
        <Link href="/login" className={buttonVariants({ variant: "ghost", className: "ml-auto" })}>
          Sign in
        </Link>
        <Link href="/register" className={buttonVariants()}>
          Create account
        </Link>
      </nav>
    </header>
  );
}

export function Navigation({ account }: { account: CurrentAccount }) {
  const pathname = usePathname();
  const can = (permission: string) => account.permissions.includes(permission);
  const isOrdinaryUser = account.roles.every((role) => role === "USER");
  const unread = useUnreadCount();
  const links = [
    { href: "/tutors", label: "Find a tutor" },
    { href: "/courses", label: "Courses" },
    { href: "/dashboard", label: "Dashboard" },
    { href: "/bookings", label: "Lessons" },
    { href: "/learning", label: "My learning" },
    { href: "/notifications", label: unread ? `Notifications (${unread})` : "Notifications" },
    { href: "/profile", label: "Profile" },
    ...(account.roles.includes("TUTOR")
      ? [
          { href: "/teaching/profile", label: "Tutor profile" },
          { href: "/teaching/services", label: "Services" },
          { href: "/teaching/availability", label: "Availability" },
          { href: "/teaching/courses", label: "My courses" },
        ]
      : []),
    ...(isOrdinaryUser ? [{ href: "/apply", label: "Become a tutor" }] : []),
    { href: "/help", label: "Help" },
    ...(can("report.view") ? [{ href: "/admin", label: "Admin" }] : []),
    ...(can("application.review") ? [{ href: "/admin/applications", label: "Applications" }] : []),
    ...(can("report.view") ? [{ href: "/admin/bookings", label: "Bookings" }] : []),
    ...(can("report.view") ? [{ href: "/admin/courses", label: "All courses" }] : []),
    ...(can("report.view") ? [{ href: "/admin/announcements", label: "Announcements" }] : []),
    ...(can("user.manage") ? [{ href: "/admin/users", label: "Users" }] : []),
    ...(can("settings.manage") ? [{ href: "/admin/settings", label: "Settings" }] : []),
    ...(can("audit.view") ? [{ href: "/admin/audit", label: "Audit log" }] : []),
  ];
  return (
    <header className="border-b">
      <nav className="mx-auto flex w-full max-w-4xl flex-wrap items-center gap-4 px-6 py-3 text-sm">
        <Link href="/" className="font-semibold">
          mschools
        </Link>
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
