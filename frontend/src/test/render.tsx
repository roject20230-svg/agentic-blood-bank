/**
 * Test helper for screen components (Vitest + Testing Library, jsdom).
 *
 * Renders a page inside the real providers (dictionary, TanStack Query, toasts,
 * router) and answers API calls from a small route table instead of the network,
 * so a test exercises the real API client, hooks and components together.
 *
 *   const api = mockApi({ "GET /hospital/requests/": () => ({ count: 0, results: [] }) });
 *   renderPage(<MyRequestsPage />, { path: "/en/dashboard/hospital" });
 *   expect(api.calls).toContain("GET /hospital/requests/");
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ToastProvider } from "@/design-system";
import { ar } from "@/i18n/ar";
import { en } from "@/i18n/en";
import { I18nContext } from "@/i18n/I18nProvider";
import { dirOf, type Lang } from "@/i18n/lang";

type Handler = (body: unknown, url: URL) => unknown;
/** A thrown `{ status, body }` from a handler becomes an HTTP error response. */
export interface HttpError {
  status: number;
  body: unknown;
}

export function mockApi(routes: Record<string, Handler>) {
  const calls: string[] = [];
  const bodies: Record<string, unknown> = {};
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const path = url.pathname.replace(/^\/api/, "");
    const key = `${init?.method ?? "GET"} ${path}`;
    calls.push(key);
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    bodies[key] = body;
    const handler = routes[key];
    if (!handler) return new Response(JSON.stringify({ error: { code: "not_found", message: key } }), { status: 404 });
    try {
      return new Response(JSON.stringify(handler(body, url)), { status: 200, headers: { "Content-Type": "application/json" } });
    } catch (error) {
      const e = error as HttpError;
      return new Response(JSON.stringify(e.body), { status: e.status, headers: { "Content-Type": "application/json" } });
    }
  }) as typeof fetch;
  return { calls, bodies };
}

interface Options {
  /** Current URL, e.g. "/ar/dashboard/hospital/requests/HR-1". */
  path: string;
  /** Route pattern when the page reads params, e.g. "/:lang/dashboard/hospital/requests/:code". */
  route?: string;
}

export function renderPage(ui: ReactElement, { path, route }: Options) {
  const lang = (path.split("/")[1] === "ar" ? "ar" : "en") as Lang;
  document.documentElement.lang = lang;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <I18nContext.Provider value={{ lang, dir: dirOf(lang), t: lang === "ar" ? ar : en }}>
        <ToastProvider>
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route path={route ?? path.split("?")[0]} element={ui} />
              <Route path="*" element={<p>navigated</p>} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </I18nContext.Provider>
    </QueryClientProvider>,
  );
}

/** Paginated wrapper used by list endpoints. */
export const page = <T,>(results: T[]) => ({ count: results.length, next: null, previous: null, results });
