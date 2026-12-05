/**
 * The logged-in user, kept next to the token store.
 *
 * Tokens live in lib/api/tokens.ts; this file only caches the non-secret
 * profile (name, role) so the header can greet the user after a reload.
 * When tokens are cleared (logout or failed refresh) the profile is cleared too.
 */
import { useSyncExternalStore } from "react";
import { tokenStore } from "@/lib/api";
import type { SessionUser } from "./types";

const USER_KEY = "bb.user";
const listeners = new Set<() => void>();

function readUser(): SessionUser | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw && tokenStore.getRefresh() ? (JSON.parse(raw) as SessionUser) : null;
  } catch {
    return null;
  }
}

let current: SessionUser | null = readUser();

function emit() {
  listeners.forEach((listener) => listener());
}

/** Read/write the cached profile. */
export const session = {
  getUser: () => current,
  setUser(user: SessionUser | null) {
    current = user;
    try {
      if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
      else localStorage.removeItem(USER_KEY);
    } catch {
      /* storage disabled: session lasts for this tab only */
    }
    emit();
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

// Logging out (or an expired refresh token) anywhere also forgets the profile.
tokenStore.subscribe((loggedIn) => {
  if (!loggedIn) session.setUser(null);
});

/** The logged-in user, or null. Re-renders when it changes. */
export function useSessionUser(): SessionUser | null {
  return useSyncExternalStore(session.subscribe, session.getUser, () => null);
}
