/**
 * Helpers for the optional mock API layer (VITE_USE_MOCKS=true).
 *
 * Every feature's `api/` module exposes one interface with two implementations:
 * `http` (real Django endpoints) and `mock` (this helper + data in src/mocks).
 * Components and hooks only see the interface, so switching to the real
 * backend is a config change (VITE_USE_MOCKS=false), not a code change.
 */
import { ApiError } from "@/lib/api";

/** Realistic latency so loading states are visible during development. */
const DEFAULT_DELAY_MS = 450;

/**
 * Resolve `produce()` after a short delay, like a network call.
 * `produce` may throw an ApiError to simulate a server error.
 */
export async function mockRespond<T>(produce: () => T, delayMs: number = DEFAULT_DELAY_MS): Promise<T> {
  await new Promise((resolve) => setTimeout(resolve, delayMs));
  return produce();
}

/** Build the same ApiError the real API would return (standard error format). */
export function mockError(status: number, code: string, message: string, fields?: Record<string, string[]>): ApiError {
  return new ApiError(status, code, message, fields ? { fields } : {});
}
