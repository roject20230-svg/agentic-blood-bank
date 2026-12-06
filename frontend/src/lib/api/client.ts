/**
 * The single HTTP client for the Django API.
 *
 * - Sends JSON and parses JSON; throws `ApiError` for every failure.
 * - Adds `Authorization: Bearer <access>` when a token is present.
 * - On 401 it refreshes the token ONCE (shared by parallel requests) and
 *   retries; if refresh fails the user is logged out locally.
 *
 * Feature `api/` modules call `apiClient.get/post/...`; components never call fetch.
 */
import { env } from "@/lib/env";
import { ApiError, toApiError } from "./errors";
import { tokenStore, type TokenPair } from "./tokens";

/** Options for one request. */
export interface RequestOptions {
  /** "blob" for file downloads (CSV export); JSON by default. */
  responseType?: "json" | "blob";
  /** JSON-serialisable body. */
  body?: unknown;
  /** Query-string parameters; undefined values are skipped. */
  query?: Record<string, string | number | boolean | undefined>;
  /** Send the access token (default true). Public endpoints may set false. */
  auth?: boolean;
  /** Abort signal (TanStack Query passes one to cancel stale requests). */
  signal?: AbortSignal;
}

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/** In-flight refresh, shared so ten parallel 401s trigger one refresh call. */
let refreshing: Promise<boolean> | null = null;

function buildUrl(path: string, query?: RequestOptions["query"]): string {
  const url = new URL(`${env.apiUrl}${path.startsWith("/") ? path : `/${path}`}`);
  Object.entries(query ?? {}).forEach(([key, value]) => {
    if (value !== undefined) url.searchParams.set(key, String(value));
  });
  return url.toString();
}

async function send(method: Method, path: string, options: RequestOptions): Promise<Response> {
  // The page language (set on <html> by I18nProvider): Django then returns any
  // server-written message (e.g. password policy) in Arabic or English to match.
  const headers: Record<string, string> = {
    Accept: "application/json",
    "Accept-Language": document.documentElement.lang || "ar",
  };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  const access = options.auth === false ? null : tokenStore.getAccess();
  if (access) headers.Authorization = `Bearer ${access}`;

  try {
    return await fetch(buildUrl(path, options.query), {
      method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    });
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === "AbortError") throw cause;
    throw new ApiError(0, "network_error", "Could not reach the server.");
  }
}

/**
 * Ask the API for a new token pair using the stored refresh token.
 * @returns true if new tokens were stored, false if the session is over.
 */
export function refreshTokens(): Promise<boolean> {
  if (refreshing) return refreshing;
  const refresh = tokenStore.getRefresh();
  if (!refresh) return Promise.resolve(false);

  refreshing = (async () => {
    try {
      const res = await send("POST", "/auth/refresh/", { body: { refresh }, auth: false });
      if (res.status === 401) {
        tokenStore.clear(); // the session really ended (expired, blacklisted, user disabled)
        return false;
      }
      if (!res.ok) return false; // 429/5xx: temporary, keep the session and let the caller fail
      tokenStore.set((await res.json()) as TokenPair);
      return true;
    } catch {
      return false; // network error: keep tokens, the user may be offline for a moment
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

async function request<T>(method: Method, path: string, options: RequestOptions = {}): Promise<T> {
  const useAuth = options.auth !== false;

  // After a reload only the refresh token exists: get an access token first.
  if (useAuth && !tokenStore.getAccess() && tokenStore.getRefresh()) await refreshTokens();

  let res = await send(method, path, options);
  if (res.status === 401 && useAuth && tokenStore.getRefresh() && (await refreshTokens())) {
    res = await send(method, path, options);
  }
  if (!res.ok) throw await toApiError(res);
  if (res.status === 204) return undefined as T;
  if (options.responseType === "blob") return (await res.blob()) as T;
  return (await res.json()) as T;
}

/** Typed helpers. Generic `T` is the expected JSON response type. */
export const apiClient = {
  get: <T>(path: string, options?: Omit<RequestOptions, "body">) => request<T>("GET", path, options),
  /** Download a file (e.g. a CSV export) with the user's session. */
  download: (path: string, query?: RequestOptions["query"]) => request<Blob>("GET", path, { query, responseType: "blob" }),
  post: <T>(path: string, body?: unknown, options?: RequestOptions) => request<T>("POST", path, { ...options, body }),
  put: <T>(path: string, body?: unknown, options?: RequestOptions) => request<T>("PUT", path, { ...options, body }),
  patch: <T>(path: string, body?: unknown, options?: RequestOptions) => request<T>("PATCH", path, { ...options, body }),
  delete: <T = void>(path: string, options?: RequestOptions) => request<T>("DELETE", path, options),
};
