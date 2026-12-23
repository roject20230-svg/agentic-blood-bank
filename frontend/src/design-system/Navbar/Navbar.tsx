/**
 * Navbar: the sticky top bar of the public website.
 *
 * - Sticky; once the page scrolls, a soft shadow fades in (an IntersectionObserver
 *   watches a 1px sentinel, so there is no scroll listener and no shadow animation).
 * The page links are visible on every screen size:
 * - Desktop (xl+, 1280px): one row: logo | links with sliding underline | actions.
 * - Tablet / small laptop (md to xl): logo | actions, with the links in a second row.
 * - Phone: logo | quick actions | menu button, with the links in a second row that
 *   scrolls sideways (the current page is scrolled into view). The menu panel holds
 *   the links and the actions; it closes on navigation, Escape, or the button.
 *
 * Content comes from props (the app passes translated links), so the
 * component stays reusable for the dashboards' top bar.
 */
import { AnimatePresence, LayoutGroup, m } from "motion/react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/cn";
import { Icon } from "../Icon";
import { NavLink } from "../NavLink";

export interface NavItem {
  to: string;
  label: string;
  /** Exact match only (for the home link). */
  end?: boolean;
}

export interface NavbarProps {
  /** Usually <Link to="/en"><Logo/></Link>. */
  brand: ReactNode;
  items: readonly NavItem[];
  /** Buttons on the end side on desktop (login, CTA, language switch). */
  actions?: ReactNode;
  /** Buttons inside the mobile menu panel (defaults to `actions`). */
  mobileActions?: ReactNode;
  /** Always-visible controls next to the mobile menu button (e.g. language switch). */
  mobileQuickActions?: ReactNode;
}

/** Sticky site header with responsive navigation. */
export function Navbar({ brand, items, actions, mobileActions = actions, mobileQuickActions }: NavbarProps) {
  const { t } = useI18n();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const scrolled = useScrolled();
  const panelId = useId();
  const stripRef = useActiveLinkInView(location.pathname);

  // Close the mobile menu whenever the page changes.
  useEffect(() => setMenuOpen(false), [location.pathname]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setMenuOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  return (
    <>
      <div ref={scrolled.sentinelRef} className="h-px" aria-hidden="true" />
      <header className="sticky top-0 z-40 border-b border-border bg-page">
        {/* shadow layer: only its opacity changes */}
        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-0 shadow-card transition-opacity duration-200",
            scrolled.value ? "opacity-100" : "opacity-0",
          )}
        />
        <div className="container-site relative flex h-16 items-center justify-between gap-6 xl:h-20">
          <div className="shrink-0">{brand}</div>

          <nav aria-label={t.a11y.mainNav} className="hidden xl:block">
            <LayoutGroup id="navbar-desktop">
              <ul className="flex items-center gap-5 2xl:gap-8">
                {items.map((item) => (
                  <li key={item.to}>
                    <NavLink to={item.to} end={item.end}>
                      {item.label}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </LayoutGroup>
          </nav>

          <div className="hidden items-center gap-3 md:flex">{actions}</div>

          <div className="flex items-center gap-2 md:hidden">
            {mobileQuickActions}
            <button
              type="button"
              className="rounded-sm p-2 text-ink transition-colors hover:bg-blush hover:text-brand-deep"
              aria-expanded={menuOpen}
              aria-controls={panelId}
              aria-label={menuOpen ? t.a11y.closeMenu : t.a11y.openMenu}
              onClick={() => setMenuOpen((open) => !open)}
            >
              <Icon name={menuOpen ? "x" : "menu"} size={24} />
            </button>
          </div>
        </div>

        {/* Links row below xl. Hidden while the phone menu is open: the panel covers it. */}
        <nav aria-label={t.a11y.mainNav} className={cn("relative xl:hidden", menuOpen && "max-md:invisible")}>
          <LayoutGroup id="navbar-strip">
            <ul
              ref={stripRef}
              className="container-site flex items-center gap-5 overflow-x-auto pb-1 [scrollbar-width:none] md:justify-between [&::-webkit-scrollbar]:hidden"
            >
              {items.map((item) => (
                <li key={item.to} className="shrink-0 whitespace-nowrap">
                  <NavLink to={item.to} end={item.end}>
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </LayoutGroup>
        </nav>

        <AnimatePresence>
          {menuOpen && (
            <m.div
              id={panelId}
              className="absolute inset-x-0 top-16 border-b border-border bg-page shadow-raised md:hidden"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
            >
              <nav aria-label={t.a11y.mainNav} className="container-site py-4">
                <LayoutGroup id="navbar-mobile">
                  <ul className="flex flex-col">
                    {items.map((item) => (
                      <li key={item.to}>
                        <NavLink to={item.to} end={item.end} layout="stack" className="ps-4">
                          {item.label}
                        </NavLink>
                      </li>
                    ))}
                  </ul>
                </LayoutGroup>
                {mobileActions && <div className="mt-4 flex flex-col gap-3 border-t border-border pt-4">{mobileActions}</div>}
              </nav>
            </m.div>
          )}
        </AnimatePresence>
      </header>
    </>
  );
}

/** Scrolls the links row sideways so the current page's link is visible (never moves the page). */
function useActiveLinkInView(pathname: string) {
  const ref = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const strip = ref.current;
    const active = strip?.querySelector('[aria-current="page"]');
    if (!strip || !active) return;
    const stripBox = strip.getBoundingClientRect();
    const linkBox = active.getBoundingClientRect();
    strip.scrollLeft += linkBox.left + linkBox.width / 2 - (stripBox.left + stripBox.width / 2);
  }, [pathname]);
  return ref;
}

/** True once the 1px sentinel above the header has scrolled out of view. */
function useScrolled() {
  const sentinelRef = useRef<HTMLDivElement>(null);
  const [value, setValue] = useState(false);
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return undefined;
    const observer = new IntersectionObserver(([entry]) => setValue(entry ? !entry.isIntersecting : false));
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, []);
  return { sentinelRef, value };
}
