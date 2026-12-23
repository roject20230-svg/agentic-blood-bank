/** S-10 Donor home: eligibility and next date (+90 days), totals, "your group is needed", nearest verified places. FR-10. */
import { NextSteps } from "@/features/guide/components/NextSteps";
import { donorSteps } from "@/features/guide/logic";
import { useBooking } from "@/features/donor-self-service/api";
import { DonorCard, JourneyCard } from "@/features/donor-self-service";
import { Link } from "react-router-dom";
import { useRoutePath } from "@/app/paths";
import { PageHeading } from "@/app/dashboard/PageHeading";
import { DONOR_PATHS, useDashPath } from "@/app/dashboard/paths";
import { Alert, BloodGroupTag, ButtonLink, Card, CardTitle, Icon, KpiCard, ProgressBar, Skeleton } from "@/design-system";
import { shortDate } from "@/features/staff/components/shared";
import { PlaceCard } from "@/features/where-to-donate";
import { formatNumber, interpolate, useI18n } from "@/i18n";
import { toIsoDay } from "@/lib/dates";
import { apiErrorText } from "@/lib/apiErrorText";
import { useDonorHome } from "../api";
import { litres, waitProgress } from "../logic";

export function DonorHomePage() {
  const { t, lang } = useI18n();
  const s = t.donorPortal.home;
  const dash = useDashPath();
  const to = useRoutePath();
  const home = useDonorHome();
  const d = home.data;
  const booking = useBooking();
  const nextBooking = booking.data?.appointments.find((a) => a.status === "booked" && a.day >= toIsoDay(new Date()));

  if (home.isError) return <Alert tone="danger">{apiErrorText(t, home.error)}</Alert>;
  if (!d) return <Skeleton className="h-96" />;

  return (
    <>
      <PageHeading title={interpolate(s.hello, { name: d.first_name || d.donor_code })} lead={s.lead} />

      <NextSteps steps={booking.isPending ? undefined : donorSteps(d, nextBooking ? shortDate(nextBooking.day, lang) : null, t)} />

      <div className="mb-6 grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Card variant={d.eligible ? "blush" : "default"}>
          <div className="flex items-start gap-4">
            <span className={d.eligible ? "rounded-full bg-success-soft p-3 text-success-strong" : "rounded-full bg-gold-soft p-3 text-gold-strong"}>
              <Icon name={d.eligible ? "check-circle" : "calendar"} size={28} />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-xl font-bold text-ink">
                {d.eligible || !d.next_eligible_date ? s.canDonate : interpolate(s.waitTitle, { date: shortDate(d.next_eligible_date, lang) })}
              </h2>
              <p className="mt-1 text-muted">
                {d.eligible ? s.canDonateText : interpolate(s.waitText, { days: formatNumber(d.days_left, lang) })}
              </p>
              {!d.eligible && (
                <ProgressBar className="mt-4" tone="gold" label={s.progressLabel} value={waitProgress(d.last_donation)} />
              )}
              <p className="mt-3 text-sm text-muted">
                {d.last_donation ? interpolate(s.lastDonation, { date: shortDate(d.last_donation, lang) }) : s.neverDonated}
              </p>
            </div>
          </div>
        </Card>
        <section aria-label={s.donations} className="grid grid-cols-2 gap-4">
          <Card className="flex flex-col items-start gap-2">
            <span className="text-sm text-muted">{s.yourGroup}</span>
            {d.blood_group ? <BloodGroupTag group={d.blood_group} /> : <span className="font-semibold">{s.unknownGroup}</span>}
          </Card>
          <KpiCard label={s.donations} value={d.donations_count} icon="drop" tone="brand" to={dash(DONOR_PATHS.history)} />
          <Card className="col-span-2 flex items-center gap-4">
            <span className="rounded-full bg-success-soft p-3 text-success-strong"><Icon name="heart" size={22} /></span>
            <span>
              <span className="block text-sm text-muted">{s.volume}</span>
              <span className="text-stat font-extrabold text-ink">
                {interpolate(s.volumeValue, { litres: formatNumber(Number(litres(d.total_volume_ml)), lang, { minimumFractionDigits: 1 }) })}
              </span>
            </span>
          </Card>
        </section>
      </div>

      <DonorCard name={d.first_name || d.donor_code} code={d.donor_code} group={d.blood_group} donations={d.donations_count} />
      <JourneyCard />

      <Card className="mb-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle as="h2">{s.needed}</CardTitle>
          <ButtonLink to={dash(DONOR_PATHS.preferences)} variant="ghost" size="sm" leadingIcon="mail">{s.managePreferences}</ButtonLink>
        </div>
        {!d.alerts_active && <Alert tone="info" className="mt-4">{s.alertsOff}</Alert>}
        {d.alerts.length === 0 ? (
          <p className="mt-4 text-muted">{s.noNeed}</p>
        ) : (
          <ul className="mt-4 flex flex-col gap-3">
            {d.alerts.map((a) => (
              <li
                key={a.blood_group}
                className={a.status === "critical" ? "flex items-center gap-3 rounded-xl border border-danger/30 bg-danger-soft p-3" : "flex items-center gap-3 rounded-xl border border-warning/30 bg-warning-soft p-3"}
              >
                <BloodGroupTag group={a.blood_group} size="sm" />
                <span className="text-sm text-ink">
                  {interpolate(a.exact ? s.neededExact : s.neededCompatible, {
                    group: a.blood_group,
                    status: s.statuses[a.status],
                    mine: d.blood_group ?? "",
                  })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <section aria-labelledby="donor-places">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="donor-places" className="text-lg font-bold text-ink">{s.places}</h2>
            <p className="text-sm text-muted">{s.placesLead}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <ButtonLink to={to("verifyVan")} variant="outline" size="sm" leadingIcon="qr-code">{s.verifyVan}</ButtonLink>
            <Link to={to("whereToDonate")} className="inline-flex items-center gap-1 self-center text-sm font-semibold text-brand hover:text-brand-deep">
              {s.allPlaces}
              <Icon name="arrow-right" size={16} className="rtl:rotate-180" />
            </Link>
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {d.places.map((place) => <PlaceCard key={place.id} place={place} />)}
        </div>
      </section>
    </>
  );
}
