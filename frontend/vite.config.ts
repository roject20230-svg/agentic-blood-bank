/**
 * Vite build config.
 * - `@/` points to `src/` so imports stay short and stable when files move.
 * - Every page is split by React.lazy in src/app/router.tsx.
 * - `test`: Vitest runs the pure-logic unit tests (`*.test.ts`, Node) and the screen tests
 *   (`*.test.tsx`, jsdom via a `@vitest-environment jsdom` comment) under src.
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
 * - the dictionary chunk of the page's language (src/i18n/en.ts or ar.ts);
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
        const bundle = ctx.bundle ?? {};
        const files = Object.keys(bundle);
        const find = (part: string, ext: string) => files.find((f) => f.includes(part) && f.endsWith(ext));
        const chunkOf = (source: string) =>
          Object.values(bundle).find(
            (item) => item.type === "chunk" && (item.facadeModuleId ?? "").replaceAll("\\", "/").endsWith(source),
          )?.fileName;
        const latin = find("cairo-latin-wght-normal", ".woff2");
        const arabic = find("cairo-arabic-wght-normal", ".woff2");
        // The <picture> serves AVIF first, so preload exactly that file (browsers without
        // AVIF ignore a preload with type="image/avif" and avoid a double download).
        const hero = find("cell-cluster-291-", ".avif");
        const dictEn = chunkOf("/src/i18n/en.ts");
        const dictAr = chunkOf("/src/i18n/ar.ts");
        if (!latin || !arabic || !hero || !dictEn || !dictAr) {
          throw new Error("preload-critical: a font, hero image or dictionary chunk was not found in the build.");
        }
        const script =
          `<script>(function(){function p(a){var l=document.createElement("link");l.rel="preload";` +
          `for(var k in a)l[k]=a[k];document.head.appendChild(l)}` +
          `var f={as:"font",type:"font/woff2",crossOrigin:"anonymous"};` +
          `var ar=document.documentElement.lang==="ar";` +
          `p({rel:"modulepreload",href:ar?"/${dictAr}":"/${dictEn}"});` +
          `p(Object.assign({href:"/${latin}"},f));` +
          `if(ar)p(Object.assign({href:"/${arabic}"},f));` +
          `if(/^\\/(en|ar)?\\/?$/.test(location.pathname))p({as:"image",type:"image/avif",fetchPriority:"high",` +
          `imageSrcset:"/${hero} 291w",imageSizes:"(min-width: 640px) 291px, 240px"})})()</script>`;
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
  // `/api` is forwarded to the local Django server, so the site can also use
  // VITE_API_URL=http://localhost:5173/api (same origin: no CORS, works in strict browsers).
  server: { port: 5173, proxy: { "/api": "http://localhost:8000" } },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    // Makes localStorage/sessionStorage work in jsdom tests on Node 22 and Node 25+.
    setupFiles: ["./src/test/setup.ts"],
    // Screen tests render whole pages in jsdom; on a busy laptop or CI runner some take >5 s.
    testTimeout: 15_000,
  },
  build: {
    target: "es2022",
    // Never inline raster images as base64: each <picture> lists AVIF + WebP + PNG, so
    // inlining put all three into the JS (and three times into the prerendered HTML) when the
    // browser needs only one. As files they are fetched once, in the format used, and cached.
    assetsInlineLimit: (file) => (/\.(png|jpe?g|webp|avif)$/i.test(file) ? false : undefined),
    rollupOptions: {
      output: { manualChunks: vendorChunk },
    },
  },
});
