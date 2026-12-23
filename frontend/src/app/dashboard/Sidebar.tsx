/**
 * Dashboard sidebar.
 * - Desktop (lg): full width with labels.
 * - Tablet (md): collapsible to icons only (choice remembered).
 * - Phone: a drawer opened from the topbar (see DashboardLayout).
 * - Named groups (admin) open and close; the group of the current page is always open.
 * Active item: red + bold, with an indicator bar that slides (shared layout).
 */
import { LayoutGroup, m } from "motion/react";
import { useId, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useRoutePath } from "@/app/paths";
import { Icon, Logo } from "@/design-system";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/cn";
import type { NavEntry, NavGroup } from "./navigation";
import { useDashPath } from "./paths";

interface SidebarProps {
  groups: readonly NavGroup[];
  collapsed: boolean;
  onToggleCollapsed?: () => void;
  /** Called after a link is chosen (closes the phone drawer). */
  onNavigate?: () => void;
  layoutId: string;
}

export function Sidebar({ groups, collapsed, onToggleCollapsed, onNavigate, layoutId }: SidebarProps) {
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
          <div className="flex flex-col gap-2">
            {groups.map((group, i) => (
              <GroupSection key={group.id} group={group} collapsed={collapsed} first={i === 0}>
                {group.items.map((item) => (
                  <SidebarLink key={item.path} item={item} collapsed={collapsed} onNavigate={onNavigate} />
                ))}
              </GroupSection>
            ))}
          </div>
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

const OPEN_KEY = "bb.sidebar.open";

function readOpen(): string[] {
  try {
    return JSON.parse(localStorage.getItem(OPEN_KEY) ?? "[]") as string[];
  } catch {
    return [];
  }
}

/** A plain list, or a heading that opens and closes its list (remembered). */
function GroupSection({ group, collapsed, first, children }: { group: NavGroup; collapsed: boolean; first: boolean; children: ReactNode }) {
  const listId = useId();
  const { pathname } = useLocation();
  const path = pathname.split("/").slice(2).join("/");
  const hasCurrent = group.items.some((item) => (item.end ? path === item.path : path === item.path || path.startsWith(`${item.path}/`)));
  const [opened, setOpened] = useState(() => readOpen().includes(group.id));
  const list = (
    <ul id={listId} className="flex flex-col gap-1">
      {children}
    </ul>
  );
  if (!group.label) return list;
  if (collapsed) return <div className={cn(!first && "border-t border-border pt-2")}>{list}</div>;

  const open = first || hasCurrent || opened;
  const toggle = () => {
    const next = !opened;
    setOpened(next);
    try {
      const others = readOpen().filter((id) => id !== group.id);
      localStorage.setItem(OPEN_KEY, JSON.stringify(next ? [...others, group.id] : others));
    } catch {
      /* not remembered */
    }
  };
  return (
    <div className={cn(!first && "border-t border-border pt-2")}>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={listId}
        disabled={first || hasCurrent}
        className="flex h-10 w-full items-center justify-between rounded-sm px-3 text-sm font-bold text-muted enabled:hover:text-brand"
      >
        {group.label}
        {!first && !hasCurrent && <Icon name="chevron-down" size={16} className={cn("transition-transform duration-150", open && "rotate-180")} />}
      </button>
      {open && list}
    </div>
  );
}

function SidebarLink({ item, collapsed, onNavigate }: { item: NavEntry; collapsed: boolean; onNavigate?: () => void }) {
  const dash = useDashPath();
  return (
    <li>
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
  );
}
