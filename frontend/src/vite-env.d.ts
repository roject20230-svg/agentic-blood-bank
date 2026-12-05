/// <reference types="vite/client" />

/** Environment variables available at build time (see .env.example). */
interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  /** "false" to call the real API instead of the mock layer. */
  readonly VITE_USE_MOCKS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
