/**
 * SiteLayout: the public website frame (Navbar + page + Footer).
 *
 * - Skip link for keyboard users.
 * - Pages load lazily inside <Suspense> with a light skeleton.
 * - On navigation, focus moves to <main> (screen readers start at the new
 *   page, not at the old link) and the page fades in (opacity/transform only).
 */
import { lazy, Suspense, useEffect, useRef } from "react";
import { Link, Outlet, ScrollRestoration, useLocation } from "react-router-dom";
import { useRoutePath } from "@/app/paths";
import { Footer, Logo, Navbar, Skeleton, SkeletonText, usePageEnter, type FooterColumn, type NavItem } from "@/design-system";
import { interpolate, useI18n } from "@/i18n";
import { AnnouncementBar } from "./AnnouncementBar";
import { BackToTop } from "./BackToTop";
import { HeaderActions } from "./HeaderActions";
import { LanguageSwitch } from "./LanguageSwitch";

/** Website assistant (FR-61): its own chunk, so the first page paint does not wait for it. */
const AssistantWidget = lazy(() => import("@/features/assistant").then((m) => ({ default: m.AssistantWidget })));

/** Public site frame used by every /en/* and /ar/* page. */
export function SiteLayout() {
  const { t } = useI18n();
  const to = useRoutePath();
  const location = useLocation();
  const mainRef = useFocusOnNavigate(location.pathname);
  const pageEnter = usePageEnter(location.pathname);

  const items: NavItem[] = [
    { to: to("home"), label: t.nav.home, end: true },
    { to: to("eligibility"), label: t.nav.eligibility },
    { to: to("whereToDonate"), label: t.nav.whereToDonate },
    { to: to("verifyVan"), label: t.nav.verifyVan },
    { to: to("urgentRequest"), label: t.nav.urgentRequest },
  ];

  const columns: FooterColumn[] = [
    {
      title: t.footer.donateTitle,
      links: [
        { to: to("eligibility"), label: t.nav.eligibility },
        { to: to("donorSignup"), label: t.nav.becomeDonor },
        { to: to("whereToDonate"), label: t.nav.whereToDonate },
      ],
    },
    {
      title: t.footer.helpTitle,
      links: [
        { to: to("verifyVan"), label: t.nav.verifyVan },
        { to: to("urgentRequest"), label: t.nav.urgentRequest },
        { to: to("urgentStatus"), label: t.footer.trackRequest },
        { to: to("login"), label: t.nav.login },
        { to: to("staffLogin"), label: t.nav.staffLogin },
      ],
    },
    {
      title: t.footer.legalTitle,
      links: [
        { to: to("privacy"), label: t.footer.privacy },
        { to: to("forgotPassword"), label: t.footer.forgotPassword },
      ],
    },
  ];

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only rounded-sm bg-brand px-4 py-2 font-semibold text-surface focus:not-sr-only focus:fixed focus:start-4 focus:top-2 focus:z-[70]"
      >
        {t.a11y.skipToContent}
      </a>

      <AnnouncementBar />

      <Navbar
        brand={
          <Link to={to("home")} className="rounded-sm">
            <Logo size={44} />
          </Link>
        }
        items={items}
        actions={
          <>
            <LanguageSwitch />
            <HeaderActions />
          </>
        }
        mobileQuickActions={<LanguageSwitch />}
        mobileActions={<HeaderActions stacked />}
      />

      <main id="main" ref={mainRef} tabIndex={-1} className="min-h-dvh flex-1 outline-none">
        <Suspense fallback={<PageFallback label={t.a11y.loading} />}>
          {/* Route transition: CSS 200 ms fade (not motion), skipped on the first page so it paints at once. */}
          <div key={location.pathname} className={pageEnter}>
            <Outlet />
          </div>
        </Suspense>
      </main>

      <Footer
        brand={<Logo size={52} inverted />}
        about={t.footer.about}
        columns={columns}
        bottom={interpolate(t.footer.rights, { year: new Date().getFullYear() })}
      />
      <BackToTop />
      <Suspense fallback={null}>
        <AssistantWidget />
      </Suspense>
      <ScrollRestoration />
    </div>
  );
}

/** Move focus to <main> after client-side navigation (not on the first load). */
function useFocusOnNavigate(pathname: string) {
  const mainRef = useRef<HTMLElement>(null);
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    mainRef.current?.focus({ preventScroll: true });
  }, [pathname]);
  return mainRef;
}

/** Skeleton shown while a lazy page chunk downloads. */
function PageFallback({ label }: { label: string }) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className="container-site flex flex-col gap-6 py-16">
      <Skeleton className="h-10 w-2/3 max-w-xl" />
      <SkeletonText lines={3} className="max-w-2xl" />
      <Skeleton className="h-56 w-full" />
    </div>
  );
}
