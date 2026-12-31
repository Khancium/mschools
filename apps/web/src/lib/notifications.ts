import { useQuery } from "@tanstack/react-query";
import { api } from "./api";

export const notificationsKey = ["notifications"];

export function useUnreadCount() {
  const { data } = useQuery({
    queryKey: [...notificationsKey, "unread-count"],
    queryFn: async () => (await api.notifications({ filter: "unread", pageSize: 1 })).meta.total,
    refetchInterval: 60_000,
  });
  return data ?? 0;
}
