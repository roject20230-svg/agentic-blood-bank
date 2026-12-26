/**
 * Topbar bell: unread count badge (polled every minute) and a small panel with
 * the latest notifications. Escape / outside click closes it.
 */
import { AnimatePresence, m } from "motion/react";
import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Icon } from "@/design-system";
import { useMarkRead, useNotifications, useOpenNotification, useUnreadCount } from "@/features/notifications/api";
import { formatNumber, interpolate, useI18n } from "@/i18n";
import { formatRelative } from "@/lib/dates";
import { cn } from "@/lib/cn";
import { SHARED_PATHS, useDashPath } from "./paths";

export function NotificationBell() {
  const { t, lang } = useI18n();
  const dash = useDashPath();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const ref = useRef<HTMLDivElement>(null);
  const unread = useUnreadCount();
  const latest = useNotifications({ page_size: 5 }, open);
  const markRead = useMarkRead();
  const openNotification = useOpenNotification();
  const count = unread.data?.count ?? 0;

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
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

  const label = count ? `${t.dashboard.topbar.notifications} (${interpolate(t.dashboard.topbar.unread, { count: formatNumber(count, lang) })})` : t.dashboard.topbar.notifications;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="relative rounded-full p-2 text-ink transition-colors hover:bg-blush hover:text-brand-deep"
      >
        <Icon name="bell" size={22} />
        <span className="sr-only">{label}</span>
        {count > 0 && (
          <span aria-hidden="true" className="absolute -end-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1 text-[11px] font-bold text-surface">
            {formatNumber(Math.min(count, 99), lang)}
          </span>
        )}
      </button>
      <AnimatePresence>
        {open && (
          <m.div
            id={panelId}
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="absolute end-0 top-full z-40 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-md border border-border bg-surface shadow-overlay"
          >
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <p className="font-semibold text-ink">{t.dashboard.topbar.notifications}</p>
              {count > 0 && (
                <button type="button" className="text-sm font-semibold text-brand hover:text-brand-deep" onClick={() => markRead.mutate(undefined)}>
                  {t.dashboard.topbar.markAllRead}
                </button>
              )}
            </div>
            <ul className="max-h-80 divide-y divide-border overflow-y-auto">
              {latest.data?.results.length === 0 && <li className="px-4 py-6 text-center text-sm text-muted">{t.dashboard.topbar.none}</li>}
              {latest.data?.results.map((n) => (
                <li key={n.id}>
                  <Link
                    to={n.link ? dash(n.link) : dash(SHARED_PATHS.notifications)}
                    onClick={() => {
                      setOpen(false);
                      openNotification(n);
                    }}
                    className={cn("flex gap-3 px-4 py-3 transition-colors hover:bg-blush/50", !n.read && "bg-blush/30")}
                  >
                    <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.read ? "bg-transparent" : "bg-brand")} aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-ink">{n.title[lang]}</span>
                      {n.body[lang] && <span className="block text-xs text-muted">{n.body[lang]}</span>}
                      <span className="block text-xs text-muted">{formatRelative(n.created_at, lang)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <Link
              to={dash(SHARED_PATHS.notifications)}
              onClick={() => setOpen(false)}
              className="block border-t border-border px-4 py-3 text-center text-sm font-semibold text-brand hover:bg-blush/50"
            >
              {t.dashboard.topbar.seeAll}
            </Link>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
