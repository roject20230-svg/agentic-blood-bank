/**
 * Vite build config.
 * - `@/` points to `src/` so imports stay short and stable when files move.
 * - Every page is split by React.lazy in src/app/router.tsx.
 * - `test`: Vitest runs the pure-logic unit tests (every `*.test.ts` under src) in Node.
 */
/// <reference types="vitest/config" />
import { fileURLToPath, URL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const VENDOR = /\/node_modules\/(react|react-dom|scheduler|react-router|react-router-dom|@tanstack)\//;

/**
 * React, the router and TanStack Query rarely change: keep them in one
 * long-cached "vendor" chunk. `motion` is left to Rollup on purpose, so its
 * heavy animation features stay in the lazily loaded chunk
 * (see src/design-system/motion/features.ts).
 */
function vendorChunk(id: string): string | undefined {
  return VENDOR.test(id.replaceAll("\\", "/")) ? "vendor" : undefined;
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  server: { port: 5173 },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
  build: {
    target: "es2022",
    rollupOptions: {
      output: { manualChunks: vendorChunk },
    },
  },
});
