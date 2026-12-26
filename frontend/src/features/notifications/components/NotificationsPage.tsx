/** S-60 Notifications: all in-app notifications, unread first filter, mark read. */
import { Link } from "react-router-dom";
import { PageHeading } from "@/app/dashboard/PageHeading";
import { useDashPath } from "@/app/dashboard/paths";
import { Alert, Button, Card, EmptyState, Pagination, SegmentedControl, Skeleton } from "@/design-system";
import { useI18n } from "@/i18n";
import { formatRelative } from "@/lib/dates";
import { cn } from "@/lib/cn";
import { useUrlState } from "@/lib/useUrlState";
import { useMarkRead, useNotifications, useOpenNotification } from "../api";

export function NotificationsPage() {
  const { t, lang } = useI18n();
  const s = t.dashboard.notificationsPage;
  const dash = useDashPath();
  const state = useUrlState();
  const unread = state.get("unread") === "1";
  const list = useNotifications({ page: state.page, unread });
  const markRead = useMarkRead();
  const openNotification = useOpenNotification();

  return (
    <>
      <PageHeading title={s.title} lead={s.lead} actions={<Button variant="outline" loading={markRead.isPending} onClick={() => markRead.mutate(undefined)}>{s.markAllRead}</Button>} />
      <SegmentedControl className="mb-4" label={s.filterLabel} hideLabel value={unread ? "unread" : "all"} onChange={(v) => state.set({ unread: v === "unread" ? "1" : undefined })} options={[{ value: "all", label: s.all }, { value: "unread", label: s.unreadOnly }]} />
      <Card padding="none">
        {list.isPending && <div className="p-5"><Skeleton className="h-48" /></div>}
        {list.isError && <div className="p-5"><Alert tone="danger" title={t.errors.loadFailed} /></div>}
        {list.data?.results.length === 0 && <EmptyState title={s.empty} />}
        <ul className="divide-y divide-border">
          {list.data?.results.map((n) => (
            <li key={n.id} className={cn("flex flex-wrap items-start justify-between gap-3 px-5 py-4", !n.read && "bg-blush/30")}>
              <div className="flex min-w-0 gap-3">
                <span className={cn("mt-2 size-2 shrink-0 rounded-full", n.read ? "bg-border" : "bg-brand")} aria-hidden="true" />
                <div>
                  <p className="font-semibold text-ink">{n.title[lang]}</p>
                  {n.body[lang] && <p className="text-sm text-muted">{n.body[lang]}</p>}
                  <time dateTime={n.created_at} className="text-xs text-muted">{formatRelative(n.created_at, lang)}</time>
                </div>
              </div>
              <div className="flex gap-2">
                {n.link && <Link to={dash(n.link)} onClick={() => openNotification(n)} className="rounded-sm px-2 py-1 text-sm font-semibold text-brand hover:bg-blush">{s.open}</Link>}
                {!n.read && <Button size="sm" variant="ghost" onClick={() => markRead.mutate([n.id])}>{s.markRead}</Button>}
              </div>
            </li>
          ))}
        </ul>
        {list.data && list.data.count > 20 && <Pagination page={state.page} pageSize={20} total={list.data.count} onPageChange={state.setPage} />}
      </Card>
    </>
  );
}
