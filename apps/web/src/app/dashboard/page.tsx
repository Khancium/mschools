"use client";

import { useQuery } from "@tanstack/react-query";
import { AccountArea } from "@/components/account-area";
import { Loading, Message } from "@/components/ui/message";
import { api, errorMessage } from "@/lib/api";

export default function DashboardPage() {
  return <AccountArea title="Dashboard">{() => <Overview />}</AccountArea>;
}

function Overview() {
  const { data, error } = useQuery({ queryKey: ["overview"], queryFn: api.overview });
  if (error) return <Message tone="error">{errorMessage(error)}</Message>;
  if (!data) return <Loading />;
  const items = [
    ["Upcoming lessons", data.upcomingBookings],
    ["Active courses", data.activeEnrollments],
    ["Unread notifications", data.unreadNotifications],
  ] as const;
  return (
    <dl className="grid gap-4 sm:grid-cols-3">
      {items.map(([label, value]) => (
        <div key={label} className="rounded-xl border bg-card p-6">
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="text-3xl font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
