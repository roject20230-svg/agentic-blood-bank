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
import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from "react";
import type { RouteObject } from "react-router-dom";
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
const CreateAccountPage = lazyPage(() => import("@/features/auth"), "CreateAccountPage");
const StaffLoginPage = lazyPage(() => import("@/features/auth"), "StaffLoginPage");
const HospitalLoginPage = lazyPage(() => import("@/features/auth"), "HospitalLoginPage");
const AdminLoginPage = lazyPage(() => import("@/features/auth"), "AdminLoginPage");
const RequestAccessPage = lazyPage(() => import("@/features/team-access"), "RequestAccessPage");
const AccessRequestsPage = lazyPage(() => import("@/features/team-access"), "AccessRequestsPage");
const ForgotPasswordPage = lazyPage(() => import("@/features/auth"), "ForgotPasswordPage");
const ResetPasswordPage = lazyPage(() => import("@/features/auth"), "ResetPasswordPage");
const WhereToDonatePage = lazyPage(() => import("@/features/where-to-donate"), "WhereToDonatePage");
const VerifyVanPage = lazyPage(() => import("@/features/verify-van"), "VerifyVanPage");
const UrgentRequestPage = lazyPage(() => import("@/features/urgent-request"), "UrgentRequestPage");
const UrgentStatusPage = lazyPage(() => import("@/features/urgent-request"), "UrgentStatusPage");
const PrivacyPage = lazyPage(() => import("@/features/privacy"), "PrivacyPage");
const StyleGuidePage = lazyPage(() => import("@/features/style-guide"), "StyleGuidePage");

// Dashboards (Figma "UI 06 · Dashboards"): the shell and each role feature are separate
// chunks, so public visitors never download dashboard code.
const dashboard = () => import("./dashboard");
const DashboardLayout = lazyPage(dashboard, "DashboardLayout");
const DashboardHome = lazyPage(dashboard, "DashboardHome");
const RequireRole = lazy(async () => ({ default: (await dashboard()).RequireRole }));
const staff = () => import("@/features/staff");
const TodayPage = lazyPage(staff, "TodayPage");
const DonorsPage = lazyPage(staff, "DonorsPage");
const NewDonorPage = lazyPage(staff, "NewDonorPage");
const RecordDonationPage = lazyPage(staff, "RecordDonationPage");
const UnitLabelPage = lazyPage(staff, "UnitLabelPage");
const InventoryPage = lazyPage(staff, "InventoryPage");
const RequestsPage = lazyPage(staff, "RequestsPage");
const UrgentPage = lazyPage(staff, "UrgentPage");
const MobileUnitsPage = lazyPage(staff, "MobileUnitsPage");
const OutreachPage = lazyPage(staff, "OutreachPage");
const hospital = () => import("@/features/hospital");
const MyRequestsPage = lazyPage(hospital, "MyRequestsPage");
const NewRequestPage = lazyPage(hospital, "NewRequestPage");
const RequestDetailPage = lazyPage(hospital, "RequestDetailPage");
const UrgentConfirmPage = lazyPage(hospital, "UrgentConfirmPage");
const donorPortal = () => import("@/features/donor-portal");
const DonorHomePage = lazyPage(donorPortal, "DonorHomePage");
const DonationHistoryPage = lazyPage(donorPortal, "DonationHistoryPage");
const CertificatePage = lazyPage(donorPortal, "CertificatePage");
const PreferencesPage = lazyPage(donorPortal, "PreferencesPage");
const donorSelf = () => import("@/features/donor-self-service");
const BookingPage = lazyPage(donorSelf, "BookingPage");
const PrivacyCentrePage = lazyPage(donorSelf, "PrivacyCentrePage");
const lab = () => import("@/features/lab");
const ScreeningQueuePage = lazyPage(lab, "ScreeningQueuePage");
const RecordResultsPage = lazyPage(lab, "RecordResultsPage");
const LabResultsPage = lazyPage(lab, "LabResultsPage");
const adminPages = () => import("@/features/admin");
const AdminOverviewPage = lazyPage(adminPages, "AdminOverviewPage");
const ForecastsPage = lazyPage(adminPages, "ForecastsPage");
const ReportsPage = lazyPage(adminPages, "ReportsPage");
const UsersPage = lazyPage(adminPages, "UsersPage");
const SettingsPage = lazyPage(adminPages, "SettingsPage");
const HospitalsPage = lazyPage(adminPages, "HospitalsPage");
const AuditLogPage = lazyPage(adminPages, "AuditLogPage");
const MessageLogPage = lazyPage(adminPages, "MessageLogPage");
const WhatsAppPage = lazyPage(adminPages, "WhatsAppPage");
const DemoShowPage = lazyPage(() => import("@/features/guide"), "DemoShowPage");
const AgentsPage = lazyPage(() => import("@/features/agents"), "AgentsPage");
const NotificationsPage = lazyPage(() => import("@/features/notifications"), "NotificationsPage");
const ProfilePage = lazyPage(() => import("@/features/profile"), "ProfilePage");

/** Staff screens S-30 … S-38 (admins may use them too, like the API). */
const staffRoutes: RouteObject[] = [
  { index: true, element: <TodayPage /> },
  { path: "donors", element: <DonorsPage /> },
  { path: "donors/new", element: <NewDonorPage /> },
  { path: "donations/new", element: <RecordDonationPage /> },
  { path: "units/:unitNumber/label", element: <UnitLabelPage /> },
  { path: "inventory", element: <InventoryPage /> },
  { path: "requests", element: <RequestsPage /> },
  { path: "urgent", element: <UrgentPage /> },
  { path: "mobile-units", element: <MobileUnitsPage /> },
  { path: "outreach", element: <OutreachPage /> },
  { path: "agents", element: <AgentsPage /> }, // S-57 AI agents decision log
];

/** Hospital requester screens S-20 … S-23 (own hospital only, enforced by the API). */
const hospitalRoutes: RouteObject[] = [
  { index: true, element: <MyRequestsPage /> },
  { path: "requests/new", element: <NewRequestPage /> },
  { path: "requests/:code", element: <RequestDetailPage /> },
  { path: "urgent", element: <UrgentConfirmPage /> },
];

/** Donor screens S-10 … S-12 (own data only, enforced by the API). */
const donorRoutes: RouteObject[] = [
  { index: true, element: <DonorHomePage /> },
  { path: "donations", element: <DonationHistoryPage /> },
  { path: "donations/:id/certificate", element: <CertificatePage /> },
  { path: "preferences", element: <PreferencesPage /> },
  { path: "booking", element: <BookingPage /> }, // FR-49
  { path: "privacy", element: <PrivacyCentrePage /> }, // FR-57
];

/** Lab screens S-40, S-41 (admins may use them too, like the API). */
const labRoutes: RouteObject[] = [
  { index: true, element: <ScreeningQueuePage /> },
  { path: "units/:unitNumber", element: <RecordResultsPage /> },
  { path: "results", element: <LabResultsPage /> },
];

/** Admin screens S-50 … S-56. */
const adminRoutes: RouteObject[] = [
  { index: true, element: <AdminOverviewPage /> },
  { path: "forecasts", element: <ForecastsPage /> },
  { path: "reports", element: <ReportsPage /> },
  { path: "users", element: <UsersPage /> },
  { path: "access-requests", element: <AccessRequestsPage /> }, // S-58 FR-02b
  { path: "hospitals", element: <HospitalsPage /> }, // S-59 official phones + locations (FR-02b, FR-47)
  { path: "settings", element: <SettingsPage /> },
  { path: "demo", element: <DemoShowPage /> }, // S-62 live demo of the agents
  { path: "audit-log", element: <AuditLogPage /> },
  { path: "whatsapp", element: <WhatsAppPage /> }, // S-63 link WhatsApp by QR code
  { path: "messages", element: <MessageLogPage /> },
];

const dashboardRoutes: RouteObject = {
  path: "dashboard",
  element: (
    <Suspense fallback={null}>
      <DashboardLayout />
    </Suspense>
  ),
  children: [
    {
      errorElement: <RouteErrorPage />,
      children: [
        { index: true, element: <DashboardHome /> },
        { path: "staff", element: <RequireRole roles={["staff", "admin"]} />, children: staffRoutes },
        { path: "hospital", element: <RequireRole roles={["requester"]} />, children: hospitalRoutes },
        { path: "donor", element: <RequireRole roles={["donor"]} />, children: donorRoutes },
        { path: "lab", element: <RequireRole roles={["lab", "admin"]} />, children: labRoutes },
        { path: "admin", element: <RequireRole roles={["admin"]} />, children: adminRoutes },
        { path: "notifications", element: <NotificationsPage /> },
        { path: "profile", element: <ProfilePage /> },
        { path: "*", element: <NotFoundPage /> },
      ],
    },
  ],
};

/** Public website screens (Figma "UI 05 · Website"). */
const PAGES: Record<Exclude<RouteKey, "home">, ComponentType> = {
  eligibility: EligibilityPage, // S-02
  donorSignup: DonorSignupPage, // S-03
  createAccount: CreateAccountPage, // S-04e create an account (donor, or a team/hospital request)
  login: LoginPage, // S-04 donor login
  staffLogin: StaffLoginPage, // S-04b medical team login
  hospitalLogin: HospitalLoginPage, // S-04c hospital login
  adminLogin: AdminLoginPage, // S-04f administrators only
  teamAccess: RequestAccessPage, // S-04d request a team account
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

/**
 * The route table. main.tsx turns it into the browser router; the build-time
 * prerender (src/prerender.tsx) renders /en and /ar from the same table.
 */
export const routes: RouteObject[] = [
  { path: "/", element: <RootRedirect /> },
  {
    path: ":lang",
    element: <LangRoute />,
    children: [
      dashboardRoutes,
      {
        element: <SiteLayout />,
        children: [{ errorElement: <RouteErrorPage />, children: pageRoutes }],
      },
    ],
  },
];
