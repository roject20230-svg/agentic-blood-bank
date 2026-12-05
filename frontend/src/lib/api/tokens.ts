/**
 * Where the JWTs live.
 *
 * Why this split: the short-lived access token stays in memory only (an XSS
 * script cannot read it from storage), while the refresh token is kept in
 * localStorage so a page reload does not log the user out. On reload, the
 * first API call gets a fresh access token through the refresh endpoint.
 */

const REFRESH_KEY = "bb.refresh";

/** The pair returned by login and refresh. */
export interface TokenPair {
  access: string;
  refresh: string;
}

type Listener = (loggedIn: boolean) => void;

let accessToken: string | null = null;
const listeners = new Set<Listener>();

function readRefresh(): string | null {
  try {
    return localStorage.getItem(REFRESH_KEY);
  } catch {
    return null; // storage disabled (private mode); behave as logged out
  }
}

/** In-memory token store with change notifications (used by the auth feature). */
export const tokenStore = {
  /** Current access token, or null. */
  getAccess: (): string | null => accessToken,

  /** Current refresh token, or null. */
  getRefresh: (): string | null => readRefresh(),

  /** Save a new pair (after login or refresh) and notify listeners. */
  set(tokens: TokenPair): void {
    accessToken = tokens.access;
    try {
      localStorage.setItem(REFRESH_KEY, tokens.refresh);
    } catch {
      /* storage disabled: the session simply ends on reload */
    }
    listeners.forEach((fn) => fn(true));
  },

  /** Forget both tokens (logout or failed refresh) and notify listeners. */
  clear(): void {
    accessToken = null;
    try {
      localStorage.removeItem(REFRESH_KEY);
    } catch {
      /* nothing to clear */
    }
    listeners.forEach((fn) => fn(false));
  },

  /**
   * Listen to login/logout changes.
   * @returns an unsubscribe function.
   */
  subscribe(fn: Listener): () => void {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};
