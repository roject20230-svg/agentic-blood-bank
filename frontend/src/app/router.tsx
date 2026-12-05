/**
 * Route table of the whole app.
 *
 *   /                -> redirect to /ar or /en (remembered choice)
 *   /:lang           -> LangRoute (validates en|ar, provides i18n + toasts)
 *     SiteLayout     -> Navbar + page + Footer
 *       (errors)     -> RouteErrorPage keeps the layout if a page crashes
 *       index, can-i-donate, ..., _ui, *
 *
 * Every page is code-split with React.lazy, so the first visit downloads
 * only the shell plus the page being opened.
 */
import { lazy, type ComponentType, type LazyExoticComponent } from "react";
import { createBrowserRouter, type RouteObject } from "react-router-dom";
import { LangRoute, RootRedirect } from "./LangRoute";
import { SiteLayout } from "./layouts/SiteLayout";
import { NotFoundPage } from "./pages/NotFoundPage";
import { RouteErrorPage } from "./pages/RouteErrorPage";
import { ROUTES, type RouteKey } from "./paths";

/** React.lazy for a named export: `lazyPage(() => import("..."), "HomePage")`. */
function lazyPage<M extends Record<string, unknown>, K extends keyof M>(
  load: () => Promise<M>,
  name: K,
): LazyExoticComponent<ComponentType> {
  return lazy(async () => ({ default: (await load())[name] as ComponentType }));
}

const HomePage = lazyPage(() => import("@/features/home"), "HomePage");
const StyleGuidePage = lazyPage(() => import("@/features/style-guide"), "StyleGuidePage");
const ComingSoonPage = lazyPage(() => import("./pages/ComingSoonPage"), "ComingSoonPage");

/** Public screens built in Phase 2; they show "coming soon" until then. */
const PHASE_2_ROUTES: readonly RouteKey[] = [
  "eligibility",
  "donorSignup",
  "login",
  "forgotPassword",
  "whereToDonate",
  "verifyVan",
  "urgentRequest",
  "urgentStatus",
  "privacy",
];

const pageRoutes: RouteObject[] = [
  { index: true, element: <HomePage /> },
  ...PHASE_2_ROUTES.map((key) => ({ path: ROUTES[key], element: <ComingSoonPage /> })),
  { path: ROUTES.styleGuide, element: <StyleGuidePage /> },
  { path: "*", element: <NotFoundPage /> },
];

export const router = createBrowserRouter([
  { path: "/", element: <RootRedirect /> },
  {
    path: ":lang",
    element: <LangRoute />,
    children: [
      {
        element: <SiteLayout />,
        children: [{ errorElement: <RouteErrorPage />, children: pageRoutes }],
      },
    ],
  },
]);
