/**
 * Build-time prerender of the home page (S-01) in each language.
 *
 * Used only by scripts/prerender.mjs after `vite build`, never in the browser.
 * It renders the real app (same providers, same route table as main.tsx) for
 * /en or /ar to HTML, waiting for the lazy dictionary. The result goes into
 * dist/en/index.html and dist/ar/index.html, so phones see the navbar and the
 * hero before the JS has downloaded; main.tsx then hydrates that same markup.
 *
 * Data from the API (stats, critical groups) is not fetched here: those parts
 * render in their loading state, exactly like the browser's first render.
 */
import { prerenderToNodeStream } from "react-dom/static";
import { createStaticHandler, createStaticRouter, StaticRouterProvider } from "react-router-dom";
import { AppProviders } from "@/app/providers";
import { routes } from "@/app/router";
import { loadDictionary } from "@/i18n";
import type { Lang } from "@/i18n/lang";

/** HTML of `<div id="root">`'s content for the home page in `lang`. */
export async function renderHome(lang: Lang): Promise<string> {
  const handler = createStaticHandler(routes);
  const context = await handler.query(new Request(`http://localhost/${lang}`));
  if (context instanceof Response) throw new Error(`prerender: /${lang} answered with a redirect.`);
  const router = createStaticRouter(handler.dataRoutes, context);
  const errors: unknown[] = [];

  const { prelude } = await prerenderToNodeStream(
    <AppProviders>
      {/* hydrate={false}: no loader data to pass to the browser router. */}
      <StaticRouterProvider router={router} context={context} hydrate={false} />
    </AppProviders>,
    // Any render error would ship a half-rendered page: fail the build instead.
    { onError: (error) => void errors.push(error) },
  );
  if (errors.length > 0) throw errors[0];
  const chunks: Buffer[] = [];
  for await (const chunk of prelude) chunks.push(Buffer.from(chunk as Uint8Array));
  return Buffer.concat(chunks).toString("utf8");
}

/** The home page's tab title in `lang` (what useDocumentTitle sets in the browser). */
export async function homeTitle(lang: Lang): Promise<string> {
  return (await loadDictionary(lang)).meta.siteName;
}
