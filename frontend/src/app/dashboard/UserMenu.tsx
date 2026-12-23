/** Avatar button → menu with Profile and Log out (keyboard: Escape closes, focus returns). */
import { AnimatePresence, m } from "motion/react";
import { useEffect, useId, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useRoutePath } from "@/app/paths";
import { Icon, useToast } from "@/design-system";
import { useLogout } from "@/features/auth/hooks/useAuth";
import { useSessionUser } from "@/features/auth/session";
import { OPEN_TOUR_EVENT } from "@/features/guide/tourState";
import { useI18n } from "@/i18n";
import { SHARED_PATHS, useDashPath } from "./paths";

export function UserMenu() {
  const { t } = useI18n();
  const user = useSessionUser();
  const dash = useDashPath();
  const to = useRoutePath();
  const navigate = useNavigate();
  const toast = useToast();
  const logout = useLogout();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onClick = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  if (!user) return null;
  const initials = `${user.first_name[0] ?? user.username[0] ?? "?"}${user.last_name[0] ?? ""}`.toUpperCase();

  return (
    <div ref={ref} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 rounded-full p-1 pe-2 transition-colors hover:bg-blush"
      >
        <span className="flex size-9 items-center justify-center rounded-full bg-brand text-sm font-bold text-surface" aria-hidden="true">
          {initials}
        </span>
        <span className="sr-only md:not-sr-only md:block md:text-start md:leading-tight">
          <span className="block text-sm font-semibold text-ink">{user.first_name || user.username}</span>
          <span className="block text-xs text-muted">{t.dashboard.roles[user.role]}</span>
        </span>
        <span className="sr-only">{t.dashboard.topbar.account}</span>
      </button>
      <AnimatePresence>
        {open && (
          <m.div
            id={menuId}
            role="menu"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="absolute end-0 top-full z-40 mt-2 w-52 overflow-hidden rounded-md border border-border bg-surface py-1 shadow-overlay"
          >
            <Link
              role="menuitem"
              to={dash(SHARED_PATHS.profile)}
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 px-4 py-2.5 text-sm text-ink hover:bg-blush/60"
            >
              <Icon name="user" size={18} />
              {t.dashboard.topbar.profile}
            </Link>
            <button
              role="menuitem"
              type="button"
              onClick={() => {
                setOpen(false);
                window.dispatchEvent(new Event(OPEN_TOUR_EVENT));
              }}
              className="flex w-full items-center gap-2 px-4 py-2.5 text-sm text-ink hover:bg-blush/60"
            >
              <Icon name="play" size={18} />
              {t.guide.tour.open}
            </button>
            <button
              role="menuitem"
              type="button"
              onClick={() =>
                logout.mutate(undefined, {
                  onSettled: () => {
                    toast.show({ tone: "info", title: t.auth.logout.done });
                    navigate(to("home"), { replace: true });
                  },
                })
              }
              className="flex w-full items-center gap-2 px-4 py-2.5 text-sm text-ink hover:bg-blush/60"
            >
              <Icon name="log-out" size={18} />
              {t.dashboard.topbar.logout}
            </button>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
