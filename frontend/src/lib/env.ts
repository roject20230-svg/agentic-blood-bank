/**
 * Typed access to build-time environment variables (Vite `VITE_*`).
 * Read env here only, so a missing variable has one obvious default.
 */
export const env = {
  /** Base URL of the Django API, without a trailing slash. */
  apiUrl: (import.meta.env.VITE_API_URL ?? "http://localhost:8000/api").replace(/\/$/, ""),
} as const;
