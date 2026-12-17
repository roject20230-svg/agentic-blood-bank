/** Login/logout mutations that keep the token store and session profile in sync. */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { refreshTokens, tokenStore } from "@/lib/api";
import { env } from "@/lib/env";
import { authApi } from "../api";
import { session } from "../session";
import { isMfaChallenge, type LoginResponse, type Portal } from "../types";

function keep({ access, refresh, user }: LoginResponse) {
  tokenStore.set({ access, refresh });
  session.setUser(user);
}

/** Log in; stores tokens and the profile, unless a team account still needs its code (FR-01b). */
export function useLogin() {
  return useMutation({
    mutationFn: ({ username, password, portal }: { username: string; password: string; portal: Portal }) =>
      authApi.login(username, password, portal),
    onSuccess: (result) => {
      if (!isMfaChallenge(result)) keep(result);
    },
  });
}

/** FR-01b second step: send the authenticator code; on success stores tokens and the profile. */
export function useLoginMfa() {
  return useMutation({
    mutationFn: ({ mfaToken, code }: { mfaToken: string; code: string }) => authApi.loginMfa(mfaToken, code),
    onSuccess: keep,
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
      // After a reload only the refresh token exists. Refresh FIRST (rotation replaces the
      // refresh token), then send the current one: sending the old one would leave the
      // new token valid on the server after logout.
      // (Mock tokens cannot be refreshed: skip in mock mode.)
      if (!env.useMocks && !tokenStore.getAccess()) await refreshTokens();
      const refresh = tokenStore.getRefresh();
      if (refresh) await authApi.logout(refresh).catch(() => undefined);
    },
    onSettled: () => {
      tokenStore.clear();
      queryClient.clear();
    },
  });
}

/** Set a new password from the emailed link. */
export function usePasswordResetConfirm() {
  return useMutation({
    mutationFn: ({ uid, token, password }: { uid: string; token: string; password: string }) =>
      authApi.confirmPasswordReset(uid, token, password),
  });
}

/** Request a password-reset email. */
export function usePasswordReset() {
  return useMutation({ mutationFn: (email: string) => authApi.requestPasswordReset(email) });
}
