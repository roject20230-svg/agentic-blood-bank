/** Recent screening results (S-40 companion): what the lab passed or discarded, newest first. */
import { useNavigate } from "react-router-dom";
import { PageHeading } from "@/app/dashboard/PageHeading";
import { labUnitPath, useDashPath } from "@/app/dashboard/paths";
import { Badge, BloodGroupTag, Code, DataTable, SelectField, type Column } from "@/design-system";
import { dateTime } from "@/features/staff/components/shared";
import { useI18n } from "@/i18n";
import { useUrlState } from "@/lib/useUrlState";
import { useLabResults } from "../api";
import type { ScreeningResult } from "../types";

export function LabResultsPage() {
  const { t, lang } = useI18n();
  const s = t.lab.results;
  const dash = useDashPath();
  const navigate = useNavigate();
  const state = useUrlState({});
  const results = useLabResults(state.query);

  const columns: Column<ScreeningResult>[] = [
    { key: "unit", header: s.columns.unit, render: (r) => <Code>{r.unit_number}</Code> },
    { key: "group", header: s.columns.group, render: (r) => <BloodGroupTag group={r.confirmed_group} size="sm" /> },
    {
      key: "reactive",
      header: s.columns.reactive,
      render: (r) => (r.reactive_markers.length ? r.reactive_markers.map((m) => t.lab.record.markerNames[m]).join(lang === "ar" ? "، " : ", ") : s.noneReactive),
    },
    {
      key: "decision",
      header: s.columns.decision,
      render: (r) => <Badge tone={r.decision === "pass" ? "success" : "danger"} dot>{s.decisions[r.decision]}</Badge>,
    },
    { key: "reason", header: s.columns.reason, render: (r) => r.discard_reason || t.dashboard.common.none },
    { key: "at", header: s.columns.at, render: (r) => dateTime(r.recorded_at, lang) },
  ];

  return (
    <>
      <PageHeading title={s.title} lead={s.lead} />
      <DataTable
        caption={s.title}
        columns={columns}
        rows={results.data?.results}
        getRowId={(r) => r.unit_number}
        isLoading={results.isPending}
        isError={results.isError}
        onRetry={() => results.refetch()}
        emptyTitle={s.empty}
        onRowClick={(r) => navigate(dash(labUnitPath(r.unit_number)))}
        pagination={{ page: state.page, pageSize: 20, total: results.data?.count ?? 0, onPageChange: state.setPage }}
        toolbar={
          <SelectField
            label={s.decisionFilter}
            fieldClassName="min-w-48"
            value={state.get("decision")}
            onChange={(e) => state.set({ decision: e.target.value })}
            placeholder={s.all}
            options={(["pass", "discard"] as const).map((v) => ({ value: v, label: s.decisions[v] }))}
          />
        }
      />
    </>
  );
}
