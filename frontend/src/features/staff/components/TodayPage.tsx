/** S-30 Today: what needs attention now (KPIs, next requests, today's vans, stock). */
import { AgentStrip } from "@/features/guide/components/AgentStrip";
import { NextSteps } from "@/features/guide/components/NextSteps";
import { staffSteps } from "@/features/guide/logic";
import { TodayBookingsCard } from "@/features/donor-self-service";
import { lazy, Suspense } from "react";
import { Link } from "react-router-dom";
import { PageHeading } from "@/app/dashboard/PageHeading";
import { STAFF_PATHS, useDashPath } from "@/app/dashboard/paths";
import { ButtonLink, Card, CardTitle, EmptyState, KpiCard, Skeleton } from "@/design-system";
import { useSessionUser } from "@/features/auth/session";
import { formatNumber, interpolate, useI18n } from "@/i18n";
import { useStaffToday, useStock } from "../api";
import { NeedCell, UrgencyBadge, dateTime } from "./shared";

const StockChart = lazy(() => import("./StockChart"));

export function TodayPage() {
  const { t, lang } = useI18n();
  const s = t.staff.today;
  const dash = useDashPath();
  const user = useSessionUser();
  const today = useStaffToday();
  const stock = useStock();
  const d = today.data;

  return (
    <>
      <PageHeading
        title={user ? interpolate(s.hello, { name: user.first_name || user.username }) : s.title}
        lead={s.lead}
        actions={
          <>
            <ButtonLink to={dash(STAFF_PATHS.record)} leadingIcon="drop">
              {t.dashboard.sections.recordDonation}
            </ButtonLink>
            <ButtonLink to={dash(STAFF_PATHS.newDonor)} variant="outline" leadingIcon="user">
              {t.staff.donors.register}
            </ButtonLink>
          </>
        }
      />
      <NextSteps steps={d && staffSteps(d, t, (n) => formatNumber(n, lang))} />
      <AgentStrip />
      <section aria-label={s.title} className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <KpiCard label={s.kpis.urgent} value={d?.urgent_to_verify} icon="alert-triangle" tone={d?.urgent_to_verify ? "danger" : "neutral"} to={dash(STAFF_PATHS.urgent)} />
        <KpiCard label={s.kpis.requests} value={d?.requests_open} icon="hospital" tone="brand" to={dash(STAFF_PATHS.requests)} caption={d && `${s.kpis.dueToday}: ${formatNumber(d.requests_due_today, lang)}`} />
        <KpiCard label={s.kpis.expiring} value={d?.units_expiring_3d} icon="clock" tone={d?.units_expiring_3d ? "warning" : "neutral"} to={`${dash(STAFF_PATHS.inventory)}?expiring_within=3`} />
        <KpiCard label={s.kpis.outreach} value={d?.outreach_drafts} icon="mail" tone={d?.outreach_drafts ? "warning" : "neutral"} to={dash(STAFF_PATHS.outreach)} />
        <KpiCard label={s.kpis.available} value={d?.units_available} icon="shield-check" tone="success" to={dash(STAFF_PATHS.inventory)} />
        <KpiCard label={s.kpis.quarantine} value={d?.units_quarantine} icon="drop" to={`${dash(STAFF_PATHS.inventory)}?status=quarantine`} />
        <KpiCard label={s.kpis.donationsToday} value={d?.donations_today} icon="heart" />
        <KpiCard label={s.kpis.vanReports} value={d?.van_reports_new} icon="truck" tone={d?.van_reports_new ? "danger" : "neutral"} to={`${dash(STAFF_PATHS.mobile)}?tab=reports`} />
      </section>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Card padding="none">
          <div className="flex items-center justify-between border-b border-border p-5">
            <CardTitle as="h2">{s.nextRequests}</CardTitle>
            <Link to={dash(STAFF_PATHS.requests)} className="text-sm font-semibold text-brand hover:text-brand-deep">
              {t.actions.seeAll}
            </Link>
          </div>
          {!d ? (
            <div className="p-5">
              <Skeleton className="h-40" />
            </div>
          ) : d.next_requests.length === 0 ? (
            <EmptyState title={s.noRequests} />
          ) : (
            <ul className="divide-y divide-border">
              {d.next_requests.map((r) => (
                <li key={r.code}>
                  <Link
                    to={`${dash(STAFF_PATHS.requests)}?code=${r.code}`}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 transition-colors hover:bg-blush/40"
                  >
                    <span className="flex flex-col gap-1">
                      <span className="font-semibold text-ink">{lang === "ar" ? r.hospital__name_ar : r.hospital__name_en}</span>
                      <NeedCell units={r.units} group={r.blood_group} component={r.component} />
                    </span>
                    <span className="flex items-center gap-3 text-sm text-muted">
                      <UrgencyBadge urgency={r.urgency} />
                      {dateTime(r.needed_by, lang)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card padding="none">
          <div className="border-b border-border p-5">
            <CardTitle as="h2">{s.visitsToday}</CardTitle>
          </div>
          {!d ? (
            <div className="p-5">
              <Skeleton className="h-40" />
            </div>
          ) : d.visits_today.length === 0 ? (
            <EmptyState icon="truck" title={s.noVisits} />
          ) : (
            <ul className="divide-y divide-border">
              {d.visits_today.map((v) => (
                <li key={v.unit__code} className="flex items-center justify-between gap-3 px-5 py-4">
                  <span>
                    <span className="block font-semibold text-ink">{lang === "ar" ? v.name_ar : v.name_en}</span>
                    <span className="block text-sm text-muted" dir="ltr">
                      {v.unit__code}
                    </span>
                  </span>
                  <span className="text-sm font-semibold text-ink" dir="ltr">
                    {v.opens.slice(0, 5)}–{v.closes.slice(0, 5)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="mt-6">
        <CardTitle as="h2">{s.stock}</CardTitle>
        <p className="mb-4 text-sm text-muted">{t.staff.inventory.chartLegend}</p>
        {stock.data ? (
          <Suspense fallback={<Skeleton className="h-64" />}>
            <StockChart rows={stock.data} label={s.stock} />
          </Suspense>
        ) : (
          <Skeleton className="h-64" />
        )}
      </Card>
      <TodayBookingsCard />
    </>
  );
}
