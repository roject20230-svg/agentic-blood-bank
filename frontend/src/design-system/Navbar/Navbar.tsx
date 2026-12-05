/**
 * Navbar: the sticky top bar of the public website.
 *
 * - Sticky; once the page scrolls, a soft shadow fades in (an IntersectionObserver
 *   watches a 1px sentinel, so there is no scroll listener and no shadow animation).
 * - Desktop (lg+): logo | links with sliding underline | actions.
 * - Mobile: logo | menu button; the menu panel fades/slides in, closes on
 *   navigation, Escape, or the button.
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
        <div className="relative mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-4 sm:px-6 lg:h-18 lg:px-8">
          <div className="shrink-0">{brand}</div>

          <nav aria-label={t.a11y.mainNav} className="hidden lg:block">
            <LayoutGroup id="navbar-desktop">
              <ul className="flex items-center gap-6">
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

          <div className="hidden items-center gap-3 lg:flex">{actions}</div>

          <div className="flex items-center gap-2 lg:hidden">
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

        <AnimatePresence>
          {menuOpen && (
            <m.div
              id={panelId}
              className="absolute inset-x-0 top-full border-b border-border bg-page shadow-raised lg:hidden"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
            >
              <nav aria-label={t.a11y.mainNav} className="mx-auto max-w-7xl px-4 py-4 sm:px-6">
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
