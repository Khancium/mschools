"use client";

import { NOTIFICATION_RESOURCE_PATHS } from "@mschools/constants";
import type { Notification } from "@mschools/types";
import type { NotificationListQuery } from "@mschools/validation";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { AccountArea } from "@/components/account-area";
import { Pager } from "@/components/pager";
import { Button } from "@/components/ui/button";
import { SelectField } from "@/components/ui/field";
import { Loading, Message } from "@/components/ui/message";
import { api, errorMessage } from "@/lib/api";
import { notificationsKey, useUnreadCount } from "@/lib/notifications";
import { formatDateTime, useTimeZone } from "@/lib/time";
import { cn } from "@/lib/utils";

export default function NotificationsPage() {
  return <AccountArea title="Notifications">{() => <Notifications />}</AccountArea>;
}

/** Changes a notification, then refreshes the lists and the number in the navigation. */
function useChange<T>(mutationFn: (input: T) => Promise<void>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: notificationsKey });
      await queryClient.invalidateQueries({ queryKey: ["overview"] });
    },
  });
}

function Notifications() {
  const [query, setQuery] = useState<Partial<NotificationListQuery>>({ page: 1, filter: "all" });
  const { data, error } = useQuery({
    queryKey: [...notificationsKey, query],
    queryFn: () => api.notifications(query),
    placeholderData: keepPreviousData,
    // Always up to date when the page opens, because the number next to the link is.
    staleTime: 0,
  });
  const unread = useUnreadCount();
  const markRead = useChange(api.markRead);
  const markAllRead = useChange(() => api.markAllRead());
  const problem = error ?? markRead.error ?? markAllRead.error;
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SelectField
          label="Show"
          value={query.filter}
          onChange={(event) =>
            setQuery({ page: 1, filter: event.target.value as NotificationListQuery["filter"] })
          }
        >
          <option value="all">All</option>
          <option value="unread">Unread</option>
        </SelectField>
        <Button
          variant="outline"
          disabled={unread === 0 || markAllRead.isPending}
          onClick={() => markAllRead.mutate(undefined)}
        >
          Mark all as read
        </Button>
      </div>
      {problem && <Message tone="error">{errorMessage(problem)}</Message>}
      {!data && !error && <Loading />}
      {data?.data.length === 0 && <p className="text-muted-foreground">No notifications.</p>}
      {data && data.data.length > 0 && (
        <>
          <ul className="grid gap-3">
            {data.data.map((notification) => (
              <Item
                key={notification.id}
                notification={notification}
                onRead={() => markRead.mutate(notification.id)}
              />
            ))}
          </ul>
          <Pager meta={data.meta} onPage={(page) => setQuery({ ...query, page })} />
        </>
      )}
    </>
  );
}

function Item({ notification, onRead }: { notification: Notification; onRead: () => void }) {
  const { title, body, resource, readAt, createdAt } = notification;
  const timeZone = useTimeZone();
  const isUnread = readAt === null;
  return (
    <li className={cn("grid gap-1 rounded-xl border p-4", isUnread && "border-ring bg-muted")}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 className={cn(isUnread && "font-semibold")}>
          {title}
          {isUnread && <span className="sr-only"> (unread)</span>}
        </h2>
        {timeZone && (
          <time dateTime={createdAt} className="text-sm text-muted-foreground">
            {formatDateTime(createdAt, timeZone)}
          </time>
        )}
      </div>
      <p className="text-sm break-words whitespace-pre-line">{body}</p>
      <div className="flex flex-wrap items-center gap-4 text-sm">
        {resource && (
          <Link
            href={NOTIFICATION_RESOURCE_PATHS[resource.type](resource.id)}
            className="underline"
            onClick={() => isUnread && onRead()}
          >
            Open
          </Link>
        )}
        {isUnread && (
          <button type="button" className="cursor-pointer underline" onClick={onRead}>
            Mark as read
          </button>
        )}
      </div>
    </li>
  );
}
