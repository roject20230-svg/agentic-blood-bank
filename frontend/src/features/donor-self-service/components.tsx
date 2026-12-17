/**
 * Donor self-service screens and cards (term 2):
 * - DonorCard: digital donor card with a QR of the donor code (FR-50) and badges (FR-56);
 * - JourneyCard: "your blood's journey" (FR-51);
 * - BookingPage: book a time at the centre (FR-49);
 * - PrivacyPage: who opened my file, download my data, ask to erase it (FR-57).
 */
import { useState } from "react";
import { PageHeading } from "@/app/dashboard/PageHeading";
import { Alert, Badge, Button, Card, CardTitle, ConfirmDialog, Icon, QrCode, SelectField, Skeleton, TextField, useToast } from "@/design-system";
import { saveFile } from "@/features/admin/logic";
import { shortDate } from "@/features/staff/components/shared";
import { formatNumber, interpolate, useI18n } from "@/i18n";
import { ApiError } from "@/lib/api";
import { apiErrorText } from "@/lib/apiErrorText";
import { selfApi, useBook, useBooking, useTodayBookings, useCancelBooking, useDeleteRequest, useJourney, usePrivacy, type JourneyStage, type Slot } from "./api";

/** FR-56 badges earned by number of donations. */
export const BADGES = [1, 3, 5, 10, 25] as const;

export function DonorCard({ name, code, group, donations }: { name: string; code: string; group: string | null; donations: number }) {
  const { t, lang } = useI18n();
  const s = t.donorSelf.card;
  return (
    <Card className="mb-6">
      <div className="flex flex-wrap items-center gap-6">
        <div className="flex min-w-64 flex-1 flex-col gap-1 rounded-xl bg-brand p-5 text-surface shadow-md">
          <span className="text-xs font-semibold uppercase tracking-wide text-surface/80">{s.title}</span>
          <span className="text-xl font-bold">{name}</span>
          <span className="mt-2 flex items-center gap-3 text-sm">
            <span dir="ltr" className="font-mono text-lg">{code}</span>
            {group && <span className="rounded-full bg-surface px-2.5 py-0.5 font-bold text-brand-deep" dir="ltr">{group}</span>}
          </span>
          <span className="mt-1 text-xs text-surface/80">{s.hint}</span>
        </div>
        <QrCode value={code} size={120} label={s.qr} />
        <div className="flex min-w-56 flex-1 flex-col gap-2">
          <span className="font-semibold text-ink">{s.badges}</span>
          <ul className="flex flex-wrap gap-2">
            {BADGES.map((n) => (
              <li key={n}>
                <Badge tone={donations >= n ? "success" : "neutral"} dot={donations >= n}>
                  {interpolate(s.badge, { n: formatNumber(n, lang) })}
                </Badge>
              </li>
            ))}
          </ul>
          <span className="text-sm text-muted">{interpolate(s.lives, { n: formatNumber(donations * 3, lang) })}</span>
        </div>
      </div>
    </Card>
  );
}

const STAGES: JourneyStage[] = ["testing", "ready", "matched", "helped"];

export function JourneyCard() {
  const { t, lang } = useI18n();
  const s = t.donorSelf.journey;
  const journey = useJourney();
  if (!journey.data || journey.data.donations.length === 0) return null;
  return (
    <Card className="mb-6">
      <CardTitle as="h2">{s.title}</CardTitle>
      <p className="mt-1 text-sm text-muted">{s.lead}</p>
      <ul className="mt-4 flex flex-col gap-4">
        {journey.data.donations.map((d) => {
          const reached = d.stage === "ended" ? -1 : STAGES.indexOf(d.stage);
          return (
            <li key={d.donated_on} className="flex flex-col gap-2">
              <span className="text-sm font-semibold text-ink">{shortDate(d.donated_on, lang)}</span>
              {d.stage === "ended" ? (
                <span className="text-sm text-muted">{s.stages.ended}</span>
              ) : (
                <ol className="grid grid-cols-4 gap-1">
                  {STAGES.map((stage, i) => (
                    <li key={stage} className="flex flex-col gap-1">
                      <span className={i <= reached ? "h-2 rounded-full bg-brand" : "h-2 rounded-full bg-border"} />
                      <span className={i === reached ? "text-xs font-bold text-brand-deep" : "text-xs text-muted"}>{s.stages[stage]}</span>
                    </li>
                  ))}
                </ol>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

export function BookingPage() {
  const { t, lang } = useI18n();
  const s = t.donorSelf.booking;
  const toast = useToast();
  const info = useBooking();
  const book = useBook();
  const cancel = useCancelBooking();
  const [form, setForm] = useState<{ centre: string; day: string; slot: Slot }>({ centre: "", day: "", slot: "morning" });
  const data = info.data;
  const active = data?.appointments.find((a) => a.status === "booked");
  const fields = book.error instanceof ApiError ? ((book.error.details.fields as Record<string, string[]>) ?? {}) : {};

  return (
    <>
      <PageHeading title={s.title} lead={s.lead} />
      {info.isError && <Alert tone="danger">{apiErrorText(t, info.error)}</Alert>}
      {!data ? (
        !info.isError && <Skeleton className="h-64" />
      ) : (
        <div className="grid gap-6 xl:grid-cols-2">
          <Card>
            <CardTitle as="h2">{active ? s.yourBooking : s.newBooking}</CardTitle>
            {active ? (
              <div className="mt-4 flex flex-col gap-3">
                <p className="text-lg font-bold text-ink">
                  {shortDate(active.day, lang)} · {s.slots[active.slot]}
                </p>
                <p className="text-muted">{lang === "ar" ? active.centre.ar : active.centre.en}</p>
                <p className="text-sm">{s.code} <span dir="ltr" className="font-mono font-bold">{active.code}</span></p>
                <p className="text-sm text-muted">{s.bring}</p>
                <div>
                  <Button variant="outline" loading={cancel.isPending} onClick={() => cancel.mutate(active.code, { onSuccess: () => toast.show({ tone: "info", title: s.cancelled }) })}>
                    {s.cancel}
                  </Button>
                </div>
              </div>
            ) : data.centres.length === 0 ? (
              <p className="mt-4 text-muted">{s.noCentre}</p>
            ) : (
              <form
                className="mt-4 flex flex-col gap-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  book.mutate(
                    { centre: Number(form.centre || data.centres[0]?.id), day: form.day, slot: form.slot },
                    { onSuccess: (a) => toast.show({ tone: "success", title: interpolate(s.booked, { code: a.code }) }) },
                  );
                }}
              >
                <SelectField
                  label={s.centre}
                  value={form.centre || String(data.centres[0]?.id ?? "")}
                  onChange={(e) => setForm({ ...form, centre: e.target.value })}
                  options={data.centres.map((c) => ({ value: String(c.id), label: lang === "ar" ? c.ar : c.en }))}
                />
                <TextField
                  label={s.day}
                  type="date"
                  dir="ltr"
                  required
                  min={data.first_day}
                  max={data.last_day}
                  value={form.day}
                  onChange={(e) => setForm({ ...form, day: e.target.value })}
                  error={fields.day?.[0]}
                  hint={interpolate(s.dayHint, { date: shortDate(data.first_day, lang) })}
                />
                <SelectField
                  label={s.slot}
                  value={form.slot}
                  onChange={(e) => setForm({ ...form, slot: e.target.value as Slot })}
                  options={(["morning", "afternoon", "evening"] as Slot[]).map((v) => ({ value: v, label: s.slots[v] }))}
                  error={fields.slot?.[0]}
                />
                {book.isError && Object.keys(fields).length === 0 && <Alert tone="danger">{apiErrorText(t, book.error)}</Alert>}
                <div><Button type="submit" leadingIcon="calendar" loading={book.isPending} disabled={!form.day}>{s.submit}</Button></div>
              </form>
            )}
          </Card>
          <Card>
            <CardTitle as="h2">{s.history}</CardTitle>
            {data.appointments.length === 0 ? (
              <p className="mt-4 text-muted">{s.none}</p>
            ) : (
              <ul className="mt-4 divide-y divide-border">
                {data.appointments.map((a) => (
                  <li key={a.code} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span>{shortDate(a.day, lang)} · {s.slots[a.slot]}</span>
                    <Badge tone={a.status === "booked" ? "info" : a.status === "attended" ? "success" : "neutral"}>{s.statuses[a.status]}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </>
  );
}

export function PrivacyCentrePage() {
  const { t, lang } = useI18n();
  const s = t.donorSelf.privacy;
  const privacy = usePrivacy();
  const remove = useDeleteRequest();
  const [confirming, setConfirming] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const p = privacy.data;

  const download = async () => {
    setDownloading(true);
    try {
      saveFile(await selfApi.exportData(), "my-blood-bank-data.json");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <>
      <PageHeading title={s.title} lead={s.lead} />
      {privacy.isError && <Alert tone="danger">{apiErrorText(t, privacy.error)}</Alert>}
      {!p ? (
        !privacy.isError && <Skeleton className="h-64" />
      ) : (
        <div className="grid gap-6 xl:grid-cols-2">
          <Card>
            <CardTitle as="h2">{s.accessTitle}</CardTitle>
            <p className="mt-1 text-sm text-muted">{s.accessLead}</p>
            {p.access_log.length === 0 ? (
              <p className="mt-4 text-muted">{s.noAccess}</p>
            ) : (
              <ul className="mt-4 divide-y divide-border">
                {p.access_log.map((row) => (
                  <li key={row.at} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span>{t.dashboard.roles[row.role as keyof typeof t.dashboard.roles] ?? row.role}</span>
                    <span className="text-muted">{shortDate(row.at.slice(0, 10), lang)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <div className="flex flex-col gap-6">
            <Card>
              <CardTitle as="h2">{s.exportTitle}</CardTitle>
              <p className="mt-1 text-sm text-muted">{s.exportLead}</p>
              <Button className="mt-4" variant="outline" leadingIcon="arrow-up" loading={downloading} onClick={download}>{s.export}</Button>
            </Card>
            <Card>
              <CardTitle as="h2">{s.deleteTitle}</CardTitle>
              <p className="mt-1 text-sm text-muted">{s.deleteLead}</p>
              {p.deletion_requested_at ? (
                <Alert tone="info" className="mt-4">{interpolate(s.deleteSent, { date: shortDate(p.deletion_requested_at.slice(0, 10), lang) })}</Alert>
              ) : (
                <Button className="mt-4" variant="danger" leadingIcon="alert-triangle" onClick={() => setConfirming(true)}>{s.delete}</Button>
              )}
            </Card>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={confirming}
        title={s.deleteConfirmTitle}
        description={s.deleteConfirmText}
        confirmLabel={s.delete}
        tone="danger"
        pending={remove.isPending}
        onConfirm={() => remove.mutate(undefined, { onSuccess: () => setConfirming(false) })}
        onClose={() => setConfirming(false)}
      />
      <p className="mt-6 flex items-center gap-2 text-xs text-muted"><Icon name="shield-check" size={14} />{s.law}</p>
    </>
  );
}

/** Staff (S-30): today's bookings, to prepare the desk (FR-49). */
export function TodayBookingsCard() {
  const { t, lang } = useI18n();
  const s = t.donorSelf.staffBookings;
  const slots = t.donorSelf.booking.slots;
  const list = useTodayBookings();
  const rows = list.data?.results;
  return (
    <Card className="mt-6">
      <CardTitle as="h2">{s.title}</CardTitle>
      {!rows ? (
        <Skeleton className="mt-4 h-20" />
      ) : rows.length === 0 ? (
        <p className="mt-4 text-muted">{s.none}</p>
      ) : (
        <ul className="mt-4 divide-y divide-border">
          {rows.map((r) => (
            <li key={r.code} className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm">
              <span className="font-semibold text-ink">{r.donor_name || r.donor_code}</span>
              <span dir="ltr" className="font-mono text-muted">{r.donor_code}</span>
              {r.blood_group && <span dir="ltr" className="font-bold text-brand-deep">{r.blood_group}</span>}
              <span className="text-muted">{slots[r.slot]} · {lang === "ar" ? r.centre.ar : r.centre.en}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
