/**
 * Dashboard sidebar.
 * - Desktop (lg): full width with labels.
 * - Tablet (md): collapsible to icons only (choice remembered).
 * - Phone: a drawer opened from the topbar (see DashboardLayout).
 * Active item: red + bold, with an indicator bar that slides (shared layout).
 */
import { LayoutGroup, m } from "motion/react";
import { Link, NavLink } from "react-router-dom";
import { useRoutePath } from "@/app/paths";
import { Icon, Logo } from "@/design-system";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/cn";
import type { NavEntry } from "./navigation";
import { useDashPath } from "./paths";

interface SidebarProps {
  items: readonly NavEntry[];
  collapsed: boolean;
  onToggleCollapsed?: () => void;
  /** Called after a link is chosen (closes the phone drawer). */
  onNavigate?: () => void;
  layoutId: string;
}

export function Sidebar({ items, collapsed, onToggleCollapsed, onNavigate, layoutId }: SidebarProps) {
  const { t } = useI18n();
  const dash = useDashPath();
  const to = useRoutePath();
  return (
    <div className="flex h-full flex-col">
      <div className={cn("flex h-16 items-center border-b border-border px-4", collapsed && "justify-center px-2")}>
        <Link to={dash("")} className="rounded-sm" onClick={onNavigate}>
          <Logo size={36} withWordmark={!collapsed} />
        </Link>
      </div>
      <nav aria-label={t.dashboard.nav.label} className="flex-1 overflow-y-auto px-3 py-4">
        <LayoutGroup id={layoutId}>
          <ul className="flex flex-col gap-1">
            {items.map((item) => (
              <li key={item.path}>
                <NavLink
                  to={dash(item.path)}
                  end={item.end}
                  onClick={onNavigate}
                  title={collapsed ? item.label : undefined}
                  className={({ isActive }) =>
                    cn(
                      "relative flex h-11 items-center gap-3 rounded-sm px-3 text-nav transition-colors duration-150",
                      collapsed && "justify-center px-0",
                      isActive ? "bg-blush font-bold text-brand-deep" : "font-medium text-ink hover:bg-page hover:text-brand",
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && <m.span layoutId="sidebar-active" className="absolute inset-y-2 start-0 w-1 rounded-full bg-brand" />}
                      <Icon name={item.icon} size={20} />
                      <span className={cn(collapsed && "sr-only")}>{item.label}</span>
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </LayoutGroup>
      </nav>
      <div className="border-t border-border p-3">
        <Link
          to={to("home")}
          className={cn("flex h-10 items-center gap-3 rounded-sm px-3 text-sm text-muted hover:text-brand", collapsed && "justify-center px-0")}
          title={collapsed ? t.dashboard.nav.backToSite : undefined}
        >
          <Icon name="external-link" size={18} />
          <span className={cn(collapsed && "sr-only")}>{t.dashboard.nav.backToSite}</span>
        </Link>
        {onToggleCollapsed && (
          <button
            type="button"
            onClick={onToggleCollapsed}
            className={cn("mt-1 flex h-10 w-full items-center gap-3 rounded-sm px-3 text-sm text-muted hover:text-brand", collapsed && "justify-center px-0")}
            aria-label={collapsed ? t.dashboard.nav.expand : t.dashboard.nav.collapse}
          >
            <Icon name={collapsed ? "arrow-right" : "arrow-left"} size={18} />
            <span className={cn(collapsed && "sr-only")}>{collapsed ? t.dashboard.nav.expand : t.dashboard.nav.collapse}</span>
          </button>
        )}
      </div>
    </div>
  );
}
