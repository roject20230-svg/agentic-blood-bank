/**
 * S-32 Record donation (FR-20): pick the donor, check they may donate (90 days),
 * confirm the health check, then a blood unit is created in quarantine and its
 * label can be printed (S-33).
 */
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { PageHeading } from "@/app/dashboard/PageHeading";
import { STAFF_PATHS, unitLabelPath, useDashPath } from "@/app/dashboard/paths";
import {
  Alert,
  BLOOD_GROUPS,
  BloodGroupTag,
  Button,
  ButtonLink,
  Card,
  Checkbox,
  ConfirmDialog,
  Icon,
  Input,
  SelectField,
  Skeleton,
  TextField,
  type BloodGroup,
} from "@/design-system";
import { interpolate, useI18n } from "@/i18n";
import { apiErrorText } from "@/lib/apiErrorText";
import { toIsoDay } from "@/lib/dates";
import { useDebounced } from "@/lib/useDebounced";
import { useDonor, useDonors, useRecordDonation, useStaffToday } from "../api";
import type { Component, RecordedDonation } from "../types";
import { daysUntil, shortDate } from "./shared";

const COMPONENTS: Component[] = ["whole", "rbc", "platelets", "plasma"];

export function RecordDonationPage() {
  const { t, lang } = useI18n();
  const s = t.staff.record;
  const dash = useDashPath();
  const [params, setParams] = useSearchParams();
  const donorCode = params.get("donor");
  const donor = useDonor(donorCode);
  const today = useStaffToday();
  const record = useRecordDonation();
  const [search, setSearch] = useState("");
  const debounced = useDebounced(search);
  const results = useDonors({ search: debounced, page_size: "6" }, !donorCode && debounced.trim().length >= 2);
  const [place, setPlace] = useState("centre");
  const [date, setDate] = useState(toIsoDay(new Date()));
  const [volume, setVolume] = useState("450");
  const [component, setComponent] = useState<Component>("whole");
  const [group, setGroup] = useState<BloodGroup | "">("");
  const [healthCheck, setHealthCheck] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState<RecordedDonation | null>(null);
  const [touched, setTouched] = useState(false);

  const d = donor.data;
  const visits = today.data?.visits_today ?? [];
  const placeLabel = place === "centre" ? s.centre : (() => {
    const v = visits.find((x) => x.unit__code === place);
    return v ? `${lang === "ar" ? v.name_ar : v.name_en} (${v.unit__code})` : s.centre;
  })();
  const tooSoon = d?.next_eligible_date ? daysUntil(d.next_eligible_date) > 0 : false;
  const groupMissing = Boolean(d && !d.blood_group && !group);
  const volumeNumber = Number(volume);
  const volumeInvalid = !(volumeNumber >= 250 && volumeNumber <= 500);

  const reset = () => {
    setDone(null);
    setParams({}, { replace: true });
    setHealthCheck(false);
    setGroup("");
    setTouched(false);
    record.reset();
  };

  if (done) {
    return (
      <>
        <PageHeading title={s.title} />
        <Card className="flex max-w-xl flex-col items-start gap-4" role="status">
          <span className="flex size-14 items-center justify-center rounded-full bg-success-soft text-success-strong"><Icon name="check" size={28} /></span>
          <h2 className="text-h4 font-semibold text-ink">{s.done}</h2>
          <p className="text-muted">{interpolate(s.unitCreated, { unit: done.unit.unit_number })} · {done.donor_name}</p>
          <div className="flex flex-wrap gap-3">
            <ButtonLink to={dash(unitLabelPath(done.unit.unit_number))} leadingIcon="qr-code">{s.printLabel}</ButtonLink>
            <Button variant="outline" onClick={reset}>{s.another}</Button>
          </div>
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeading title={s.title} lead={s.lead} />
      <div className="grid max-w-4xl gap-6">
        <Card>
          <h2 className="mb-4 text-lg font-semibold text-ink">{s.findDonor}</h2>
          {!donorCode ? (
            <div className="flex flex-col gap-3">
              <label className="sr-only" htmlFor="record-donor-search">{s.findDonor}</label>
              <Input id="record-donor-search" type="search" leadingIcon="search" placeholder={s.searchPlaceholder} value={search} onChange={(e) => setSearch(e.target.value)} autoFocus />
              {results.data && (
                <ul className="divide-y divide-border rounded-md border border-border">
                  {results.data.results.length === 0 && (
                    <li className="flex items-center justify-between gap-3 px-4 py-3 text-sm text-muted">
                      {s.noMatch}
                      <Link to={dash(STAFF_PATHS.newDonor)} className="font-semibold text-brand">{s.registerFirst}</Link>
                    </li>
                  )}
                  {results.data.results.map((r) => (
                    <li key={r.donor_code}>
                      <button type="button" onClick={() => setParams({ donor: r.donor_code })} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-start hover:bg-blush/50">
                        <span>
                          <span className="block font-semibold text-ink">{r.full_name}</span>
                          <span className="block text-xs text-muted" dir="ltr">{r.donor_code} · {r.phone}</span>
                        </span>
                        {r.blood_group && <BloodGroupTag group={r.blood_group} size="sm" />}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : !d ? (
            <Skeleton className="h-20" />
          ) : (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-md bg-page p-4">
                <div>
                  <p className="font-semibold text-ink">{d.full_name}</p>
                  <p className="text-sm text-muted" dir="ltr">{d.donor_code} · {d.phone}</p>
                </div>
                <dl className="flex gap-6 text-sm">
                  <div><dt className="text-muted">{s.recordedGroup}</dt><dd>{d.blood_group ? <BloodGroupTag group={d.blood_group} size="sm" variant="solid" /> : s.unknownGroup}</dd></div>
                  <div><dt className="text-muted">{s.lastDonation}</dt><dd className="font-semibold">{d.last_donation ? shortDate(d.last_donation, lang) : t.staff.donors.neverDonated}</dd></div>
                </dl>
                <Button size="sm" variant="ghost" onClick={() => setParams({})}>{s.change}</Button>
              </div>
              {tooSoon && d.next_eligible_date && <Alert tone="warning">{interpolate(s.tooSoon, { date: shortDate(d.next_eligible_date, lang) })}</Alert>}
            </div>
          )}
        </Card>

        {d && !tooSoon && (
          <Card>
            <form noValidate className="grid gap-5 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); setTouched(true); if (healthCheck && !groupMissing && !volumeInvalid) setConfirming(true); }}>
              <SelectField label={s.place} value={place} onChange={(e) => setPlace(e.target.value)} options={[{ value: "centre", label: s.centre }, ...visits.map((v) => ({ value: v.unit__code, label: `${lang === "ar" ? v.name_ar : v.name_en} (${v.unit__code})` }))]} />
              <TextField label={s.date} type="date" max={toIsoDay(new Date())} value={date} onChange={(e) => setDate(e.target.value)} required />
              <TextField label={s.volume} inputMode="numeric" value={volume} onChange={(e) => setVolume(e.target.value)} error={touched && volumeInvalid ? t.validation.range : undefined} required />
              <SelectField label={s.component} value={component} onChange={(e) => setComponent(e.target.value as Component)} options={COMPONENTS.map((c) => ({ value: c, label: t.dashboard.common.components[c] }))} />
              {!d.blood_group && (
                <SelectField label={s.bloodGroup} required placeholder="—" value={group} onChange={(e) => setGroup(e.target.value as BloodGroup)} options={BLOOD_GROUPS.map((g) => ({ value: g, label: g.replace("-", "−") }))} error={touched && groupMissing ? t.validation.required : undefined} />
              )}
              <Checkbox className="sm:col-span-2" label={s.healthCheck} checked={healthCheck} onChange={(e) => setHealthCheck(e.target.checked)} error={touched && !healthCheck ? t.validation.consent : undefined} />
              <Button type="submit" leadingIcon="drop" className="self-start">{s.submit}</Button>
            </form>
          </Card>
        )}
      </div>
      <ConfirmDialog
        open={confirming}
        onClose={() => { setConfirming(false); record.reset(); }}
        title={s.confirmTitle}
        description={d ? interpolate(s.confirmText, { name: d.full_name, group: (d.blood_group || group).replace("-", "−"), volume, place: placeLabel }) : ""}
        confirmLabel={s.submit}
        pending={record.isPending}
        error={apiErrorText(t, record.error)}
        onConfirm={() =>
          d &&
          record.mutate(
            { donor_code: d.donor_code, donated_on: date, place_label: placeLabel, volume_ml: volumeNumber, component, blood_group: d.blood_group || group || null, health_check_confirmed: healthCheck },
            { onSuccess: (result) => { setConfirming(false); setDone(result); } },
          )
        }
      />
    </>
  );
}
