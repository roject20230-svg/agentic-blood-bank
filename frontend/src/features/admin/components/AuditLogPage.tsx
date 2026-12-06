/** S-55 Audit log: read-only, filterable by user, action and date. FR-05. */
import { PageHeading } from "@/app/dashboard/PageHeading";
import { Code, DataTable, Input, SelectField, TextField, type Column } from "@/design-system";
import { dateTime } from "@/features/staff/components/shared";
import { useI18n } from "@/i18n";
import { useUrlState } from "@/lib/useUrlState";
import { useAuditLog } from "../api";
import type { AuditRow } from "../types";

export function AuditLogPage() {
  const { t, lang } = useI18n();
  const s = t.admin.audit;
  const state = useUrlState({});
  const log = useAuditLog(state.query);

  const columns: Column<AuditRow>[] = [
    { key: "at", header: s.columns.at, render: (r) => <span className="whitespace-nowrap">{dateTime(r.created_at, lang)}</span> },
    { key: "actor", header: s.columns.actor, render: (r) => (r.actor ? <span dir="ltr">{r.actor}</span> : <span className="text-muted">{s.system}</span>) },
    { key: "action", header: s.columns.action, render: (r) => <Code>{r.action}</Code> },
    { key: "target", header: s.columns.target, render: (r) => <span dir="ltr" className="text-xs text-muted">{r.target || t.dashboard.common.none}</span> },
    {
      key: "details",
      header: s.columns.details,
      render: (r) =>
        Object.keys(r.details).length === 0 ? (
          t.dashboard.common.none
        ) : (
          <details className="max-w-xs">
            <summary className="cursor-pointer text-sm font-semibold text-brand">{s.showDetails}</summary>
            <pre dir="ltr" className="mt-2 overflow-x-auto rounded-md bg-page p-2 text-start text-xs">{JSON.stringify(r.details, null, 2)}</pre>
          </details>
        ),
    },
  ];

  return (
    <>
      <PageHeading title={s.title} lead={s.lead} />
      <DataTable
        caption={s.title}
        columns={columns}
        rows={log.data?.results}
        getRowId={(r) => String(r.id)}
        isLoading={log.isPending}
        isError={log.isError}
        onRetry={() => log.refetch()}
        emptyTitle={s.empty}
        pagination={{ page: state.page, pageSize: 20, total: log.data?.count ?? 0, onPageChange: state.setPage }}
        toolbar={
          <>
            <label className="flex min-w-44 flex-1 flex-col gap-1.5 text-sm font-semibold text-ink">
              {s.actor}
              <Input type="search" leadingIcon="user" dir="ltr" placeholder={s.actorPlaceholder} value={state.get("actor")} onChange={(e) => state.set({ actor: e.target.value })} />
            </label>
            <SelectField
              label={s.action}
              value={state.get("action")}
              onChange={(e) => state.set({ action: e.target.value })}
              placeholder={s.allActions}
              options={(log.data?.action_groups ?? []).map((g) => ({ value: g, label: (s.groups as Record<string, string>)[g] ?? g }))}
            />
            <TextField type="date" dir="ltr" label={s.from} value={state.get("date_from")} onChange={(e) => state.set({ date_from: e.target.value })} fieldClassName="w-44" />
            <TextField type="date" dir="ltr" label={s.to} value={state.get("date_to")} onChange={(e) => state.set({ date_to: e.target.value })} fieldClassName="w-44" />
          </>
        }
      />
    </>
  );
}
