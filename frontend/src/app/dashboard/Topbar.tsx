/**
 * Dashboard topbar: menu button (phones), donor search (staff/admin), bell,
 * language switch (keeps the same page) and the avatar menu.
 */
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Icon, Input } from "@/design-system";
import { useSessionUser } from "@/features/auth/session";
import { useI18n } from "@/i18n";
import { LanguageSwitch } from "../layouts/LanguageSwitch";
import { NotificationBell } from "./NotificationBell";
import { STAFF_PATHS, useDashPath } from "./paths";
import { UserMenu } from "./UserMenu";

interface TopbarProps {
  onOpenMenu: () => void;
  menuOpen: boolean;
  menuId: string;
}

export function Topbar({ onOpenMenu, menuOpen, menuId }: TopbarProps) {
  const { t } = useI18n();
  const user = useSessionUser();
  const dash = useDashPath();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const canSearchDonors = user?.role === "staff" || user?.role === "admin";

  const onSearch = (event: FormEvent) => {
    event.preventDefault();
    const q = query.trim();
    navigate(dash(q ? `${STAFF_PATHS.donors}?search=${encodeURIComponent(q)}` : STAFF_PATHS.donors));
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-surface px-4 print:hidden sm:px-6">
      <button
        type="button"
        onClick={onOpenMenu}
        aria-label={t.dashboard.nav.open}
        aria-expanded={menuOpen}
        aria-controls={menuId}
        className="rounded-sm p-2 text-ink hover:bg-blush md:hidden"
      >
        <Icon name="menu" size={22} />
      </button>
      {canSearchDonors ? (
        <>
        <Link to={dash(STAFF_PATHS.donors)} aria-label={t.dashboard.topbar.search} className="rounded-sm p-2 text-ink hover:bg-blush sm:hidden">
          <Icon name="search" size={22} />
        </Link>
        <form role="search" onSubmit={onSearch} className="hidden max-w-md flex-1 sm:block">
          <label className="sr-only" htmlFor="topbar-search">
            {t.dashboard.topbar.search}
          </label>
          <Input
            id="topbar-search"
            type="search"
            leadingIcon="search"
            placeholder={t.dashboard.topbar.searchPlaceholder}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </form>
        </>
      ) : (
        <div className="flex-1" />
      )}
      {canSearchDonors && <div className="flex-1 sm:hidden" />}
      <div className="ms-auto flex items-center gap-2">
        <LanguageSwitch className="hidden sm:inline-flex" />
        <NotificationBell />
        <UserMenu />
      </div>
    </header>
  );
}
