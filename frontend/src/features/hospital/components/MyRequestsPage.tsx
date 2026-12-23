/** S-20 My requests: KPI cards, then the hospital's own requests (status filter + search). FR-26. */
import { NextSteps } from "@/features/guide/components/NextSteps";
import { hospitalSteps } from "@/features/guide/logic";
import { useNavigate } from "react-router-dom";
import { PageHeading } from "@/app/dashboard/PageHeading";
import { HOSPITAL_PATHS, hospitalRequestPath, useDashPath } from "@/app/dashboard/paths";
import { ButtonLink, Code, DataTable, Input, KpiCard, SelectField, type Column } from "@/design-system";
import { NeedCell, RequestStatusBadge, UrgencyBadge, dateTime } from "@/features/staff/components/shared";
import { formatNumber, useI18n } from "@/i18n";
import { useUrlState } from "@/lib/useUrlState";
import { useHospitalSummary, useOwnRequests } from "../api";
import type { OwnRequest, RequestStatus } from "../types";

const STATUSES: RequestStatus[] = ["pending", "partial", "reserved", "issued", "rejected", "cancelled"];
const DEFAULTS = { status: "all" };

export function MyRequestsPage() {
  const { t, lang } = useI18n();
  const s = t.hospital.list;
  const dash = useDashPath();
  const navigate = useNavigate();
  const state = useUrlState(DEFAULTS);
  const summary = useHospitalSummary();
  const requests = useOwnRequests(state.query);
  const k = summary.data;

  const columns: Column<OwnRequest>[] = [
    { key: "code", header: s.columns.code, render: (r) => <Code>{r.code}</Code> },
    { key: "need", header: s.columns.need, render: (r) => <NeedCell units={r.units} group={r.blood_group} component={r.component} /> },
    { key: "urgency", header: s.columns.urgency, render: (r) => <UrgencyBadge urgency={r.urgency} /> },
    { key: "needed", header: s.columns.neededBy, sortKey: "needed_by", render: (r) => dateTime(r.needed_by, lang) },
    {
      key: "progress",
      header: s.columns.progress,
      align: "end",
      render: (r) => (
        <span dir="ltr">
          {formatNumber(r.status === "issued" ? r.issued_count : r.reserved_count, lang)}/{formatNumber(r.units, lang)}
        </span>
      ),
    },
    { key: "file", header: s.columns.fileNo, render: (r) => <span dir="ltr">{r.patient_ref}</span> },
    { key: "status", header: s.columns.status, render: (r) => <RequestStatusBadge status={r.status} /> },
  ];

  return (
    <>
      <PageHeading
        title={s.title}
        lead={k ? `${k.hospital[lang]} · ${s.lead}` : s.lead}
        actions={<ButtonLink to={dash(HOSPITAL_PATHS.newRequest)} leadingIcon="plus">{s.newRequest}</ButtonLink>}
      />
      <NextSteps steps={k && hospitalSteps(k, t, (n) => formatNumber(n, lang))} />
      <section aria-label={t.hospital.nav.requests} className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <KpiCard label={t.hospital.kpis.open} value={k?.open} icon="hospital" tone="brand" />
        <KpiCard label={t.hospital.kpis.pending} value={k?.pending} icon="clock" tone={k?.pending ? "warning" : "neutral"} />
        <KpiCard label={t.hospital.kpis.issuedMonth} value={k?.issued_this_month} icon="check" tone="success" />
        <KpiCard
          label={t.hospital.kpis.urgent}
          value={k?.urgent_to_confirm}
          icon="alert-triangle"
          tone={k?.urgent_to_confirm ? "danger" : "neutral"}
          to={dash(HOSPITAL_PATHS.urgent)}
        />
      </section>
      <DataTable
        caption={s.title}
        columns={columns}
        rows={requests.data?.results}
        getRowId={(r) => r.code}
        isLoading={requests.isPending}
        isError={requests.isError}
        onRetry={() => requests.refetch()}
        emptyTitle={s.empty}
        sort={state.sort}
        onSortChange={state.setSort}
        onRowClick={(r) => navigate(dash(hospitalRequestPath(r.code)))}
        pagination={{ page: state.page, pageSize: 20, total: requests.data?.count ?? 0, onPageChange: state.setPage }}
        toolbar={
          <>
            <SelectField
              label={s.statusFilter}
              fieldClassName="min-w-48"
              value={state.get("status")}
              onChange={(e) => state.set({ status: e.target.value === "all" ? undefined : e.target.value })}
              options={[
                { value: "all", label: s.allStatuses },
                { value: "open", label: s.open },
                ...STATUSES.map((value) => ({ value, label: t.dashboard.common.requestStatus[value] })),
              ]}
            />
            <label className="flex min-w-56 flex-1 flex-col gap-1.5 text-sm font-semibold text-ink">
              {t.dashboard.common.search}
              <Input type="search" leadingIcon="search" placeholder={s.searchPlaceholder} value={state.get("search")} onChange={(e) => state.set({ search: e.target.value })} />
            </label>
          </>
        }
      />
    </>
  );
}
