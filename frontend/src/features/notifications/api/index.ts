/** Notifications API + hooks (bell, S-60). The unread count refreshes every minute. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, type Paginated } from "@/lib/api";
import type { AppNotification } from "../types";

const KEY = ["notifications"] as const;
const UNREAD_POLL_MS = 60_000;

export const notificationsApi = {
  list: (params: { page?: number; unread?: boolean; page_size?: number }) =>
    apiClient.get<Paginated<AppNotification>>("/notifications/", {
      query: { page: params.page, unread: params.unread ? "1" : undefined, page_size: params.page_size },
    }),
  unreadCount: () => apiClient.get<{ count: number }>("/notifications/unread-count/"),
  markRead: (ids?: number[]) => apiClient.post<{ updated: number }>("/notifications/read/", ids ? { ids } : {}),
};

export function useUnreadCount() {
  return useQuery({ queryKey: [...KEY, "unread"], queryFn: notificationsApi.unreadCount, refetchInterval: UNREAD_POLL_MS });
}

export function useNotifications(params: { page?: number; unread?: boolean; page_size?: number }, enabled = true) {
  return useQuery({ queryKey: [...KEY, "list", params], queryFn: () => notificationsApi.list(params), enabled });
}

export function useMarkRead() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (ids?: number[]) => notificationsApi.markRead(ids),
    onSuccess: () => client.invalidateQueries({ queryKey: KEY }),
  });
}

/** Opening a notification: mark it read and refresh every list, so what it announces is really there. */
export function useOpenNotification() {
  const client = useQueryClient();
  const markRead = useMarkRead();
  return (n: AppNotification) => {
    if (!n.read) markRead.mutate([n.id]);
    void client.invalidateQueries();
  };
}
