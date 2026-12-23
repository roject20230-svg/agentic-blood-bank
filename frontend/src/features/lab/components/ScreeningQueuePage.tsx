/** S-40 Screening queue: units waiting for tests; filters; short groups first by default. FR-24. */
import { NextSteps } from "@/features/guide/components/NextSteps";
import { labSteps } from "@/features/guide/logic";
import { useNavigate } from "react-router-dom";
import { PageHeading } from "@/app/dashboard/PageHeading";
import { LAB_PATHS, labUnitPath, useDashPath } from "@/app/dashboard/paths";
import { BLOOD_GROUPS, Badge, BloodGroupTag, ButtonLink, Code, DataTable, Input, KpiCard, SelectField, type Column } from "@/design-system";
import { shortDate } from "@/features/staff/components/shared";
import type { Component } from "@/features/staff/types";
import { formatNumber, interpolate, useI18n } from "@/i18n";
import { useUrlState } from "@/lib/useUrlState";
import { useLabSummary, useScreeningQueue } from "../api";
import { daysSince } from "../logic";
import type { QueueUnit } from "../types";

const COMPONENTS: Component[] = ["whole", "rbc", "platelets", "plasma"];
const ORDERS = ["urgency", "collected_on", "expires_on"] as const;

export function ScreeningQueuePage() {
  const { t, lang } = useI18n();
  const s = t.lab.queue;
  const c = t.dashboard.common;
  const dash = useDashPath();
  const navigate = useNavigate();
  const state = useUrlState({});
  const summary = useLabSummary();
  const queue = useScreeningQueue(state.query);
  const k = summary.data;
  const first = queue.data?.results[0];
  const order = state.get("ordering") || "urgency";

  const columns: Column<QueueUnit>[] = [
    { key: "unit", header: s.columns.unit, render: (u) => <Code>{u.unit_number}</Code> },
    { key: "group", header: s.columns.group, render: (u) => <BloodGroupTag group={u.blood_group} size="sm" /> },
    { key: "component", header: s.columns.component, render: (u) => c.components[u.component] },
    {
      key: "collected",
      header: s.columns.collected,
      render: (u) => (
        <span>
          {shortDate(u.collected_on, lang)}
          {daysSince(u.collected_on) > 0 && (
            <span className="ms-1 text-xs text-muted">({interpolate(s.waitingDays, { days: formatNumber(daysSince(u.collected_on), lang) })})</span>
          )}
        </span>
      ),
    },
    { key: "expires", header: s.columns.expires, render: (u) => shortDate(u.expires_on, lang) },
    {
      key: "need",
      header: s.columns.need,
      render: (u) => (u.need ? <Badge tone={u.need === "critical" ? "danger" : "warning"} dot>{s.need[u.need]}</Badge> : c.none),
    },
    {
      key: "actions",
      header: <span className="sr-only">{c.actions}</span>,
      align: "end",
      render: (u) => (
        <ButtonLink to={dash(labUnitPath(u.unit_number))} size="sm" variant="outline" onClick={(e) => e.stopPropagation()}>
          {s.record}
        </ButtonLink>
      ),
    },
  ];

  return (
    <>
      <PageHeading title={s.title} lead={s.lead} />
      <NextSteps steps={k && queue.data && labSteps(k, first ? labUnitPath(first.unit_number) : null, t, (n) => formatNumber(n, lang))} />
      <section aria-label={t.lab.nav.queue} className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <KpiCard label={t.lab.kpis.waiting} value={k?.waiting} icon="activity" tone={k?.waiting ? "warning" : "neutral"} />
        <KpiCard label={t.lab.kpis.oldest} value={k?.oldest_waiting_days} icon="clock" tone={k && k.oldest_waiting_days > 2 ? "danger" : "neutral"} />
        <KpiCard label={t.lab.kpis.tested} value={k?.tested_today} icon="check" tone="success" to={dash(LAB_PATHS.results)} />
        <KpiCard label={t.lab.kpis.discarded} value={k?.discarded_today} icon="x" tone={k?.discarded_today ? "danger" : "neutral"} />
      </section>
      <DataTable
        caption={s.title}
        columns={columns}
        rows={queue.data?.results}
        getRowId={(u) => u.unit_number}
        isLoading={queue.isPending}
        isError={queue.isError}
        onRetry={() => queue.refetch()}
        emptyTitle={s.empty}
        onRowClick={(u) => navigate(dash(labUnitPath(u.unit_number)))}
        pagination={{ page: state.page, pageSize: 20, total: queue.data?.count ?? 0, onPageChange: state.setPage }}
        toolbar={
          <>
            <label className="flex min-w-48 flex-1 flex-col gap-1.5 text-sm font-semibold text-ink">
              {c.search}
              <Input type="search" leadingIcon="search" dir="ltr" placeholder={s.searchPlaceholder} value={state.get("search")} onChange={(e) => state.set({ search: e.target.value })} />
            </label>
            <SelectField label={s.columns.group} value={state.get("blood_group")} onChange={(e) => state.set({ blood_group: e.target.value })} placeholder={c.all} options={BLOOD_GROUPS.map((g) => ({ value: g, label: g.replace("-", "−") }))} />
            <SelectField label={s.columns.component} value={state.get("component")} onChange={(e) => state.set({ component: e.target.value })} placeholder={c.all} options={COMPONENTS.map((v) => ({ value: v, label: c.components[v] }))} />
            <SelectField
              label={s.order}
              value={order}
              onChange={(e) => state.set({ ordering: e.target.value === "urgency" ? undefined : e.target.value })}
              options={ORDERS.map((v) => ({ value: v, label: s.orders[v] }))}
            />
          </>
        }
      />
    </>
  );
}
