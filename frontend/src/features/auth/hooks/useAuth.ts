/** Login/logout mutations that keep the token store and session profile in sync. */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { tokenStore } from "@/lib/api";
import { authApi } from "../api";
import { session } from "../session";

/** Log in; on success stores tokens and the profile. */
export function useLogin() {
  return useMutation({
    mutationFn: ({ username, password }: { username: string; password: string }) => authApi.login(username, password),
    onSuccess: ({ access, refresh, user }) => {
      tokenStore.set({ access, refresh });
      session.setUser(user);
    },
  });
}

/**
 * Log out: tell the server to blacklist the refresh token, then forget
 * everything locally even if the server call fails (the user asked to leave).
 */
export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const refresh = tokenStore.getRefresh();
      if (refresh) await authApi.logout(refresh).catch(() => undefined);
    },
    onSettled: () => {
      tokenStore.clear();
      queryClient.clear();
    },
  });
}

/** Request a password-reset email. */
export function usePasswordReset() {
  return useMutation({ mutationFn: (email: string) => authApi.requestPasswordReset(email) });
}
