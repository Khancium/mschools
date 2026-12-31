"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { AccountArea } from "@/components/account-area";
import { buttonVariants } from "@/components/ui/button";
import { Loading, Message } from "@/components/ui/message";
import { Stats } from "@/components/ui/table";
import { api, errorMessage } from "@/lib/api";

export default function AdminPage() {
  return (
    <AccountArea title="Administration" permission="report.view">
      {() => <Overview />}
    </AccountArea>
  );
}

function Overview() {
  const { data, error } = useQuery({
    queryKey: ["admin", "overview"],
    queryFn: api.admin.overview,
  });
  if (error) return <Message tone="error">{errorMessage(error)}</Message>;
  if (!data) return <Loading />;
  return (
    <>
      <Stats
        items={[
          ["Applications waiting", data.pendingApplications],
          ["Applications under review", data.applicationsUnderReview],
          ["Active users", data.activeUsers],
          ["Tutors", data.tutors],
          ["Suspended users", data.suspendedUsers],
        ]}
      />
      <Link
        href="/admin/applications"
        className={buttonVariants({ className: "justify-self-start" })}
      >
        Review applications
      </Link>
    </>
  );
}
