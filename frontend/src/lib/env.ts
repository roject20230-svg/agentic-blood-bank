/**
 * Typed access to build-time environment variables (Vite `VITE_*`).
 * Read env here only, so a missing variable has one obvious default.
 */
export const env = {
  /** Base URL of the Django API, without a trailing slash. */
  apiUrl: (import.meta.env.VITE_API_URL ?? "http://localhost:8000/api").replace(/\/$/, ""),
  /**
   * Use the in-browser mock API instead of the Django API: handy for frontend
   * work without a backend. Off by default; set VITE_USE_MOCKS=true to enable.
   */
  useMocks: import.meta.env.VITE_USE_MOCKS === "true",
} as const;
