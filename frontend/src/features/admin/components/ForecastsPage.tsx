/** S-51 Forecasts: 7- and 30-day demand per group, the model used and its MAE. Read from storage only. */
import { lazy, Suspense } from "react";
import { PageHeading } from "@/app/dashboard/PageHeading";
import { Alert, Badge, BloodGroupTag, Card, CardTitle, DataTable, EmptyState, Skeleton, type Column } from "@/design-system";
import { shortDate } from "@/features/staff/components/shared";
import { formatNumber, interpolate, useI18n } from "@/i18n";
import { apiErrorText } from "@/lib/apiErrorText";
import { useForecasts } from "../api";
import type { ForecastRow } from "../types";

const GroupedBars = lazy(() => import("./Charts"));

export function ForecastsPage() {
  const { t, lang } = useI18n();
  const s = t.admin.forecasts;
  const forecasts = useForecasts();
  const f = forecasts.data;
  const num = (value: string | number, digits = 0) => formatNumber(Number(value), lang, { maximumFractionDigits: digits });

  const columns: Column<ForecastRow>[] = [
    { key: "group", header: s.columns.group, render: (r) => <BloodGroupTag group={r.blood_group} size="sm" /> },
    { key: "next7", header: s.columns.next7, align: "end", render: (r) => <span className="font-semibold">{num(r.next_7_days)}</span> },
    { key: "next30", header: s.columns.next30, align: "end", render: (r) => <span className="font-semibold">{num(r.next_30_days)}</span> },
    { key: "last30", header: s.columns.last30, align: "end", render: (r) => num(r.recent_30_days) },
    { key: "model", header: s.columns.model, render: (r) => <Badge tone={r.model === "moving_average" ? "neutral" : "info"}>{s.models[r.model]}</Badge> },
    { key: "mae", header: s.columns.mae, align: "end", render: (r) => (r.mae === null ? t.dashboard.common.none : num(r.mae, 2)) },
  ];

  return (
    <>
      <PageHeading title={s.title} lead={s.lead} />
      {forecasts.isError && <Alert tone="danger">{apiErrorText(t, forecasts.error)}</Alert>}
      {!f ? (
        !forecasts.isError && <Skeleton className="h-96" />
      ) : !f.run_date ? (
        <EmptyState icon="activity" title={s.none} />
      ) : (
        <>
          <section className="mb-6 grid gap-4 md:grid-cols-3">
            <Card>
              <p className="text-sm text-muted">{interpolate(s.runDate, { date: shortDate(f.run_date, lang) })}</p>
              <p className="mt-1 text-sm text-muted">{s.model}</p>
              <p className="text-xl font-bold text-ink">{f.model ? s.models[f.model] : t.dashboard.common.none}</p>
            </Card>
            <Card>
              <p className="text-sm text-muted">{s.mae}</p>
              <p className="text-xl font-bold text-ink" dir="auto">
                {f.mean_mae === null ? t.dashboard.common.none : interpolate(s.maeValue, { mae: num(f.mean_mae, 2) })}
              </p>
              <p className="mt-1 text-xs text-muted">{s.maeHelp}</p>
            </Card>
            <Card variant="blush">
              <p className="font-semibold text-ink">{s.explainTitle}</p>
              <p className="mt-1 text-sm text-muted">{s.explain}</p>
            </Card>
          </section>
          <Card className="mb-6">
            <CardTitle as="h2">{s.chart}</CardTitle>
            <Suspense fallback={<Skeleton className="mt-4 h-64" />}>
              <div className="mt-4">
                <GroupedBars
                  label={s.chart}
                  xKey="group"
                  data={f.rows.map((r) => ({ group: r.blood_group, next: Number(r.next_30_days), last: r.recent_30_days }))}
                  series={[
                    { key: "last", label: s.columns.last30, color: "--color-border-strong" },
                    { key: "next", label: s.columns.next30, color: "--color-brand" },
                  ]}
                />
              </div>
            </Suspense>
          </Card>
          <DataTable caption={s.title} columns={columns} rows={f.rows} getRowId={(r) => r.blood_group} emptyTitle={s.none} />
        </>
      )}
    </>
  );
}
