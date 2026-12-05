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
// Home is the landing page: bundled with the shell (no extra round trip before the hero).
import { HomePage } from "@/features/home";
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

const EligibilityPage = lazyPage(() => import("@/features/eligibility"), "EligibilityPage");
const DonorSignupPage = lazyPage(() => import("@/features/donor-signup"), "DonorSignupPage");
const LoginPage = lazyPage(() => import("@/features/auth"), "LoginPage");
const ForgotPasswordPage = lazyPage(() => import("@/features/auth"), "ForgotPasswordPage");
const ResetPasswordPage = lazyPage(() => import("@/features/auth"), "ResetPasswordPage");
const WhereToDonatePage = lazyPage(() => import("@/features/where-to-donate"), "WhereToDonatePage");
const VerifyVanPage = lazyPage(() => import("@/features/verify-van"), "VerifyVanPage");
const UrgentRequestPage = lazyPage(() => import("@/features/urgent-request"), "UrgentRequestPage");
const UrgentStatusPage = lazyPage(() => import("@/features/urgent-request"), "UrgentStatusPage");
const PrivacyPage = lazyPage(() => import("@/features/privacy"), "PrivacyPage");
const StyleGuidePage = lazyPage(() => import("@/features/style-guide"), "StyleGuidePage");

/** Public website screens (Figma "UI 05 · Website"). */
const PAGES: Record<Exclude<RouteKey, "home">, ComponentType> = {
  eligibility: EligibilityPage, // S-02
  donorSignup: DonorSignupPage, // S-03
  login: LoginPage, // S-04
  forgotPassword: ForgotPasswordPage, // S-05
  resetPassword: ResetPasswordPage, // S-05 email link
  whereToDonate: WhereToDonatePage, // S-06
  verifyVan: VerifyVanPage, // S-07
  urgentRequest: UrgentRequestPage, // S-08
  urgentStatus: UrgentStatusPage, // S-09
  privacy: PrivacyPage, // S-90
  styleGuide: StyleGuidePage, // hidden /_ui
};

const pageRoutes: RouteObject[] = [
  { index: true, element: <HomePage /> },
  ...(Object.entries(PAGES) as [Exclude<RouteKey, "home">, ComponentType][]).map(([key, Page]) => ({
    path: ROUTES[key],
    element: <Page />,
  })),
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
