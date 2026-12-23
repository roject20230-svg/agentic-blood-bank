/** S-50 Overview: KPIs, stock by group, 6-month trend, units expiring soon. */
import { AgentStrip } from "@/features/guide/components/AgentStrip";
import { NextSteps } from "@/features/guide/components/NextSteps";
import { adminSteps } from "@/features/guide/logic";
import { useAccessRequests } from "@/features/team-access/api";
import { lazy, Suspense } from "react";
import { PageHeading } from "@/app/dashboard/PageHeading";
import { ADMIN_PATHS, STAFF_PATHS, useDashPath } from "@/app/dashboard/paths";
import { Alert, BloodGroupTag, Card, CardTitle, Code, KpiCard, Skeleton } from "@/design-system";
import { shortDate } from "@/features/staff/components/shared";
import type { StockRow } from "@/features/staff/types";
import { INTL_LOCALE, formatNumber, interpolate, useI18n } from "@/i18n";
import { apiErrorText } from "@/lib/apiErrorText";
import { useAdminKpis } from "../api";
import { monthLabel, percent } from "../logic";

const StockChart = lazy(() => import("@/features/staff/components/StockChart"));
const GroupedBars = lazy(() => import("./Charts"));

export function AdminOverviewPage() {
  const { t, lang } = useI18n();
  const s = t.admin.overview;
  const dash = useDashPath();
  const kpis = useAdminKpis();
  const k = kpis.data;
  const access = useAccessRequests("pending", 1);

  return (
    <>
      <PageHeading title={s.title} lead={s.lead} />
      {kpis.isError && <Alert tone="danger" className="mb-4">{apiErrorText(t, kpis.error)}</Alert>}
      <NextSteps steps={k && adminSteps(k, access.data?.count ?? 0, t, (n) => formatNumber(n, lang))} />
      <AgentStrip showDemo />
      <section aria-label={s.title} className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-5">
        <KpiCard label={s.activeDonors} value={k?.active_donors} icon="heart" tone="brand" />
        <KpiCard label={s.expiring} value={k?.expiring_count} icon="clock" tone={k?.expiring_count ? "warning" : "neutral"} to={dash(`${STAFF_PATHS.inventory}?expiring_within=3`)} />
        <KpiCard
          label={s.fulfilment}
          value={k ? (percent(k.fulfilment_rate) ?? undefined) : undefined}
          icon="check"
          tone="success"
          caption={k && (k.fulfilment_rate === null ? s.noData : interpolate(s.fulfilmentCaption, { issued: formatNumber(k.requests_issued_30d, lang), closed: formatNumber(k.requests_closed_30d, lang) }))}
        />
        <KpiCard label={s.response} value={k ? (k.avg_response_hours ?? undefined) : undefined} icon="activity" caption={k && (k.avg_response_hours === null ? s.noData : s.responseCaption)} />
        <KpiCard label={s.pending} value={k?.pending_donors} icon="user" tone={k?.pending_donors ? "warning" : "neutral"} to={dash(`${ADMIN_PATHS.users}?tab=pending`)} />
      </section>

      <div className="mb-6 grid gap-6 xl:grid-cols-2">
        <Card>
          <CardTitle as="h2">{s.stock}</CardTitle>
          <p className="mb-4 text-sm text-muted">{s.stockLegend}</p>
          {k ? (
            <Suspense fallback={<Skeleton className="h-64" />}>
              <StockChart rows={k.stock.map((r) => ({ ...r, by_component: {} }) satisfies StockRow)} label={s.stock} />
            </Suspense>
          ) : (
            <Skeleton className="h-64" />
          )}
        </Card>
        <Card>
          <CardTitle as="h2">{s.trend}</CardTitle>
          <p className="mb-4 text-sm text-muted">{s.trendLegend}</p>
          {k ? (
            <Suspense fallback={<Skeleton className="h-64" />}>
              <GroupedBars
                label={s.trend}
                xKey="label"
                data={k.trend.map((r) => ({ label: monthLabel(r.month, INTL_LOCALE[lang]), used: r.used }))}
                series={[{ key: "used", label: s.used, color: "--color-brand" }]}
              />
            </Suspense>
          ) : (
            <Skeleton className="h-64" />
          )}
        </Card>
      </div>

      <Card padding="none">
        <div className="border-b border-border p-5"><CardTitle as="h2">{s.expiringList}</CardTitle></div>
        {!k ? (
          <Skeleton className="m-5 h-24" />
        ) : k.expiring.length === 0 ? (
          <p className="p-5 text-sm text-muted">{s.noneExpiring}</p>
        ) : (
          <ul className="divide-y divide-border">
            {k.expiring.map((u) => (
              <li key={u.unit_number} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
                <span className="flex items-center gap-3">
                  <BloodGroupTag group={u.blood_group} size="sm" />
                  <Code>{u.unit_number}</Code>
                  <span className="text-muted">{t.dashboard.common.components[u.component]}</span>
                </span>
                <span className="font-semibold text-danger">{shortDate(u.expires_on, lang)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
