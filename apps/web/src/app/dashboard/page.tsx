"use client";

import { useQuery } from "@tanstack/react-query";
import { AccountArea } from "@/components/account-area";
import { Loading, Message } from "@/components/ui/message";
import { Stats } from "@/components/ui/table";
import { api, errorMessage } from "@/lib/api";

export default function DashboardPage() {
  return <AccountArea title="Dashboard">{() => <Overview />}</AccountArea>;
}

function Overview() {
  const { data, error } = useQuery({ queryKey: ["overview"], queryFn: api.overview });
  if (error) return <Message tone="error">{errorMessage(error)}</Message>;
  if (!data) return <Loading />;
  return (
    <Stats
      items={[
        ["Upcoming lessons", data.upcomingBookings],
        ["Active courses", data.activeEnrollments],
        ["Unread notifications", data.unreadNotifications],
      ]}
    />
  );
}
