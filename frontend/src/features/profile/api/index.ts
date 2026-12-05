/** Own profile (GET/PATCH /api/me/). Keeps the cached session in sync. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { session } from "@/features/auth/session";
import type { SessionUser } from "@/features/auth/types";
import { apiClient } from "@/lib/api";

export type ProfileChanges = Partial<Pick<SessionUser, "first_name" | "last_name" | "email" | "phone" | "preferred_language">>;

const KEY = ["me"] as const;

export const profileApi = {
  me: () => apiClient.get<SessionUser>("/me/"),
  update: (changes: ProfileChanges) => apiClient.patch<SessionUser>("/me/", changes),
};

/** Fresh profile from the server (role changes by an admin apply on next load). */
export function useMe() {
  return useQuery({
    queryKey: KEY,
    queryFn: async () => {
      const me = await profileApi.me();
      session.setUser(me);
      return me;
    },
    staleTime: 5 * 60_000,
  });
}

export function useUpdateProfile() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: profileApi.update,
    onSuccess: (me) => {
      session.setUser(me);
      client.setQueryData(KEY, me);
    },
  });
}
