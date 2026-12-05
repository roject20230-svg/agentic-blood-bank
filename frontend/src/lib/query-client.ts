/**
 * TanStack Query defaults for the whole app.
 * - Do not retry 4xx errors (the request is wrong; retrying only spams the API).
 * - Retry network/5xx twice: the free Render server may be waking up.
 */
import { QueryClient } from "@tanstack/react-query";
import { ApiError } from "@/lib/api";

const MAX_RETRIES = 2;

/** Decide whether a failed query should be retried. */
function shouldRetry(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError && error.isClientError) return false;
  return failureCount < MAX_RETRIES;
}

/** Create the app's QueryClient (one per app; tests can create their own). */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        retry: shouldRetry,
      },
      mutations: { retry: false },
    },
  });
}
