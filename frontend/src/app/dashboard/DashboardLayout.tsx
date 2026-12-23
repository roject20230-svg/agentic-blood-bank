/**
 * DashboardLayout: sidebar + topbar + the role screen (Figma "UI 06 · Dashboards").
 * The whole tree requires a logged-in user; each screen adds its role guard.
 */
import { AnimatePresence, m } from "motion/react";
import { lazy, Suspense, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Outlet, ScrollRestoration, useLocation } from "react-router-dom";
import { Skeleton, SkeletonText, usePageEnter } from "@/design-system";
import { useDialogBehavior } from "@/design-system/Modal/useDialogBehavior";
import { useSessionUser } from "@/features/auth/session";
import { Tour } from "@/features/guide/components/Tour";
import { useMe } from "@/features/profile/api";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/cn";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { navigationFor } from "./navigation";
import { RequireRole } from "./RequireRole";
import { useIdleLogout } from "./useIdleLogout";
import { useWakeAgents } from "./useWakeAgents";

/** The assistant is for visitors and donors only: never in staff, hospital, lab or admin dashboards. */
const AssistantWidget = lazy(() => import("@/features/assistant").then((mod) => ({ default: mod.AssistantWidget })));
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

const COLLAPSE_KEY = "bb.sidebar.collapsed";

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === "1";
  } catch {
    return false;
  }
}

export function DashboardLayout() {
  return (
    <RequireRole>
      <DashboardFrame />
    </RequireRole>
  );
}

function DashboardFrame() {
  const { t, dir } = useI18n();
  const user = useSessionUser();
  useMe(); // refresh the cached profile (role changes apply on next load)
  useIdleLogout(user?.role); // team accounts: logged out after 15 idle minutes
  useWakeAgents(user?.role); // the AI agents look at the stock when the team arrives
  const location = useLocation();
  const pageEnter = usePageEnter(location.pathname);
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawerId = useId();
  const groups = user ? navigationFor(user.role, t) : [];

  useEffect(() => setDrawerOpen(false), [location.pathname]);

  const toggleCollapsed = () =>
    setCollapsed((value) => {
      try {
        localStorage.setItem(COLLAPSE_KEY, value ? "0" : "1");
      } catch {
        /* not remembered */
      }
      return !value;
    });

  return (
    <div className="flex min-h-dvh bg-page">
      {user && <Tour key={user.role} role={user.role} />}
      <a
        href="#dashboard-main"
        className="sr-only rounded-sm bg-brand px-4 py-2 font-semibold text-surface focus:not-sr-only focus:fixed focus:start-4 focus:top-2 focus:z-[70]"
      >
        {t.a11y.skipToContent}
      </a>
      {/* Tablet/desktop sidebar: icons-only when collapsed (md), full on lg unless collapsed. */}
      <aside
        className={cn(
          "sticky top-0 hidden h-dvh shrink-0 border-e border-border bg-surface print:hidden md:block",
          collapsed ? "w-[4.5rem]" : "w-[4.5rem] lg:w-64",
        )}
      >
        <SidebarResponsive groups={groups} collapsed={collapsed} onToggle={toggleCollapsed} />
      </aside>

      <AnimatePresence>
        {drawerOpen && (
          <MobileDrawer id={drawerId} onClose={() => setDrawerOpen(false)} dir={dir}>
            <Sidebar groups={groups} collapsed={false} onNavigate={() => setDrawerOpen(false)} layoutId="sidebar-mobile" />
          </MobileDrawer>
        )}
      </AnimatePresence>

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onOpenMenu={() => setDrawerOpen(true)} menuOpen={drawerOpen} menuId={drawerId} />
        <main id="dashboard-main" tabIndex={-1} className="flex-1 px-4 py-6 outline-none sm:px-6 lg:px-8">
          <Suspense fallback={<ScreenFallback label={t.a11y.loading} />}>
            <div key={location.pathname} className={cn(pageEnter, "mx-auto max-w-[90rem]")}>
              <Outlet />
            </div>
          </Suspense>
        </main>
      </div>
      {user?.role === "donor" && (
        <Suspense fallback={null}>
          <AssistantWidget />
        </Suspense>
      )}
      <ScrollRestoration />
    </div>
  );
}

/** On md the sidebar is icons-only; on lg it follows the remembered choice. */
function SidebarResponsive({ groups, collapsed, onToggle }: { groups: ReturnType<typeof navigationFor>; collapsed: boolean; onToggle: () => void }) {
  const isLarge = useMediaQuery("(min-width: 1024px)");
  return <Sidebar groups={groups} collapsed={!isLarge || collapsed} onToggleCollapsed={isLarge ? onToggle : undefined} layoutId="sidebar-desktop" />;
}

function MobileDrawer({ id, onClose, dir, children }: { id: string; onClose: () => void; dir: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const { t } = useI18n();
  useDialogBehavior(ref, onClose);
  const offscreen = dir === "rtl" ? "100%" : "-100%";
  return (
    <div className="fixed inset-0 z-50 md:hidden">
      <m.div className="absolute inset-0 bg-scrim" aria-hidden="true" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
      <m.div
        ref={ref}
        id={id}
        role="dialog"
        aria-modal="true"
        aria-label={t.dashboard.nav.label}
        className="absolute inset-y-0 start-0 w-72 max-w-[85vw] bg-surface shadow-overlay"
        initial={{ x: offscreen }}
        animate={{ x: 0 }}
        exit={{ x: offscreen }}
        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      >
        {children}
      </m.div>
    </div>
  );
}

function ScreenFallback({ label }: { label: string }) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className="flex flex-col gap-4">
      <Skeleton className="h-9 w-64" />
      <SkeletonText lines={2} className="max-w-xl" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((k) => (
          <Skeleton key={k} className="h-24" />
        ))}
      </div>
      <Skeleton className="h-72" />
    </div>
  );
}
