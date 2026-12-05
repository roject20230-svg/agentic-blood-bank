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
import { defineConfig, type Plugin } from "vite";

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

/**
 * Faster first paint on phones (Lighthouse mobile). React draws the page only
 * after its JS loads, so the browser finds the fonts and the hero image late.
 * This build-only plugin adds a tiny inline script to index.html that preloads
 * them while the JS downloads:
 * - the Cairo Latin font on every page, plus the Arabic subset on Arabic pages;
 * - the hero blood-cell image (the LCP element on phones) on the home page only
 *   (/, /en, /ar), so other pages do not pay for it.
 * It runs after the lang/dir script, so `documentElement.lang` is already set.
 */
function preloadCritical(): Plugin {
  return {
    name: "preload-critical",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(html, ctx) {
        const files = Object.keys(ctx.bundle ?? {});
        const find = (part: string, ext: string) => files.find((f) => f.includes(part) && f.endsWith(ext));
        const latin = find("cairo-latin-wght-normal", ".woff2");
        const arabic = find("cairo-arabic-wght-normal", ".woff2");
        const small = find("cell-cluster-240-", ".webp");
        const large = find("cell-cluster-291-", ".webp");
        if (!latin || !arabic || !small || !large) return html;
        const script =
          `<script>(function(){function p(a){var l=document.createElement("link");l.rel="preload";` +
          `for(var k in a)l[k]=a[k];document.head.appendChild(l)}` +
          `var f={as:"font",type:"font/woff2",crossOrigin:"anonymous"};` +
          `p(Object.assign({href:"/${latin}"},f));` +
          `if(document.documentElement.lang==="ar")p(Object.assign({href:"/${arabic}"},f));` +
          `if(/^\\/(en|ar)?\\/?$/.test(location.pathname))p({as:"image",type:"image/webp",fetchPriority:"high",` +
          `imageSrcset:"/${small} 240w, /${large} 291w",imageSizes:"(min-width: 640px) 291px, 240px"})})()</script>`;
        return html.replace("</title>", `</title>\n    ${script}`);
      },
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), preloadCritical()],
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
