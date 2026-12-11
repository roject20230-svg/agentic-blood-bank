/**
 * Entry point: global styles, providers and the router.
 *
 * /en and /ar are prerendered at build time (scripts/prerender.mjs), so their
 * HTML already shows the home page before any JS runs. There React *hydrates*
 * that HTML: it keeps the existing DOM (no re-paint, no layout shift, the hero
 * animations do not restart) and only attaches events. Every other URL gets
 * the empty index.html shell and is rendered normally.
 */
import { StrictMode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { AppProviders } from "@/app/providers";
import { routes } from "@/app/router";
import { loadDictionary } from "@/i18n";
import "@/design-system/global.css";

const container = document.getElementById("root");
if (!container) throw new Error("index.html must contain <div id=\"root\">.");

const router = createBrowserRouter(routes);

const app = (
  <StrictMode>
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>
  </StrictMode>
);

if (container.hasChildNodes()) {
  // Load the page's dictionary first (already preloaded by index.html), so hydration runs in
  // one pass without suspending. Otherwise API answers could arrive mid-hydration and the
  // client would render data the prerendered HTML does not have (a hydration mismatch).
  // (`.then`, not top-level await: a top-level await in the entry makes Rollup split it into dozens of chunks.)
  void loadDictionary(document.documentElement.lang === "en" ? "en" : "ar").then(() => hydrateRoot(container, app));
} else {
  createRoot(container).render(app);
}
