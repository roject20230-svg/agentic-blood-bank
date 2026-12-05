/// <reference types="vite/client" />

/** Environment variables available at build time (see .env.example). */
interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
