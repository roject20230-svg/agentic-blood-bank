/**
 * Prerender the home page for /en and /ar (runs after `vite build`, see package.json).
 *
 * Why: on phones React can only draw the page after its JS downloads and runs,
 * so Lighthouse saw a blank screen for seconds. Now the home page HTML (navbar,
 * hero, the rest in its first-render state) is already inside
 * dist/en/index.html and dist/ar/index.html, each with its own lang/dir and
 * only its own language. main.tsx hydrates it (same markup, no layout shift).
 * Every other URL still gets the plain dist/index.html shell.
 *
 * Steps:
 * 1. Build src/prerender.tsx for Node (Vite SSR build, temporary folder).
 * 2. Render /en and /ar with it.
 * 3. Write the HTML into a copy of dist/index.html per language.
 *
 * vercel.json rewrites /en and /ar to these files.
 */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));
const dist = `${root}dist`;
const ssrOut = `${root}node_modules/.cache/prerender`;

await build({
  root,
  logLevel: "warn",
  build: {
    ssr: "src/prerender.tsx",
    outDir: ssrOut,
    emptyOutDir: true,
    copyPublicDir: false,
    // The browser build's "vendor" chunk split is irrelevant in Node.
    rollupOptions: { output: { manualChunks: () => undefined } },
  },
});

const { renderHome, homeTitle } = await import(pathToFileURL(`${ssrOut}/prerender.js`).href);
const shell = await readFile(`${dist}/index.html`, "utf8");

const NOSCRIPT = "<noscript>This website needs JavaScript. · يحتاج هذا الموقع إلى تفعيل JavaScript.</noscript>";
const NOSCRIPT_TEXT = { en: "This website needs JavaScript.", ar: "يحتاج هذا الموقع إلى تفعيل JavaScript." };

const escapeHtml = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Replace exactly one occurrence of `search`, or fail the build (index.html changed shape). */
function replaceOnce(html, search, replacement) {
  const parts = html.split(search);
  if (parts.length !== 2) throw new Error(`prerender: expected one ${JSON.stringify(search)} in dist/index.html.`);
  return parts.join(replacement);
}

for (const lang of ["en", "ar"]) {
  const body = await renderHome(lang);
  let html = shell;
  html = replaceOnce(html, '<html lang="ar" dir="rtl">', `<html lang="${lang}" dir="${lang === "ar" ? "rtl" : "ltr"}">`);
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(await homeTitle(lang))}</title>`);
  html = replaceOnce(html, '<div id="root"></div>', `<div id="root">${body}</div>`);
  // One language per page: the shell's bilingual <noscript> keeps only this language.
  html = replaceOnce(html, NOSCRIPT, `<noscript>${NOSCRIPT_TEXT[lang]}</noscript>`);
  await mkdir(`${dist}/${lang}`, { recursive: true });
  await writeFile(`${dist}/${lang}/index.html`, html);
  console.log(`prerender: dist/${lang}/index.html (${(Buffer.byteLength(html) / 1024).toFixed(1)} kB)`);
}

await rm(ssrOut, { recursive: true, force: true });
