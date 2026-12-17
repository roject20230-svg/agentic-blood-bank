/**
 * S-12 Messages & consent: WhatsApp / email switches, quiet hours, pause, stop all alerts.
 * Every consent or channel change is stored by the API with a timestamp (FR-11).
 */
import { useEffect, useState, type ReactNode } from "react";
import { PageHeading } from "@/app/dashboard/PageHeading";
import { Alert, Button, Card, CardTitle, ConfirmDialog, Skeleton, TextField, useToast } from "@/design-system";
import { dateTime, shortDate } from "@/features/staff/components/shared";
import { interpolate, useI18n } from "@/i18n";
import { ApiError } from "@/lib/api";
import { apiErrorText } from "@/lib/apiErrorText";
import { cn } from "@/lib/cn";
import { useDonorLocation, usePreferences, useUpdatePreferences } from "../api";
import { dayFromToday, hhmm } from "../logic";
import type { ConsentRecord, PreferencesPatch } from "../types";

interface SwitchRowProps {
  label: string;
  hint: ReactNode;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}

/** An accessible on/off switch with its label and hint (role="switch"). */
function SwitchRow({ label, hint, checked, disabled, onChange }: SwitchRowProps) {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <span>
        <span className="block font-semibold text-ink">{label}</span>
        <span className="block text-sm text-muted">{hint}</span>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative mt-1 inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-50",
          checked ? "bg-brand" : "bg-border-strong",
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            // Logical inset so the knob moves the right way in Arabic (RTL) too.
            "absolute top-1 size-5 rounded-full bg-surface shadow transition-[inset-inline-start] duration-200",
            checked ? "start-6" : "start-1",
          )}
        />
      </button>
    </div>
  );
}

export function PreferencesPage() {
  const { t, lang } = useI18n();
  const s = t.donorPortal.preferences;
  const toast = useToast();
  const prefs = usePreferences();
  const update = useUpdatePreferences();
  const p = prefs.data;
  const [quiet, setQuiet] = useState({ start: "", end: "" });
  const [pauseUntil, setPauseUntil] = useState("");
  const [confirming, setConfirming] = useState<"stop" | "restart" | null>(null);

  useEffect(() => {
    if (p) setQuiet({ start: hhmm(p.quiet_start), end: hhmm(p.quiet_end) });
  }, [p]);

  const save = (patch: PreferencesPatch, done?: () => void) =>
    update.mutate(patch, {
      onSuccess: () => {
        done?.();
        toast.show({ tone: "success", title: s.saved });
      },
    });

  if (prefs.isError) return <Alert tone="danger">{apiErrorText(t, prefs.error)}</Alert>;
  if (!p) return <Skeleton className="h-96" />;

  // Show our own translated text per field (the API's messages are English only).
  const failed = (update.error instanceof ApiError && (update.error.details.fields as Record<string, unknown> | undefined)) || undefined;
  const fieldErrors = failed && {
    notify_whatsapp: "notify_whatsapp" in failed ? s.errors.noChannel : undefined,
    notify_email: "notify_email" in failed ? s.emailMissing : undefined,
    quiet_end: "quiet_end" in failed ? s.errors.quiet : undefined,
    paused_until: "paused_until" in failed ? interpolate(s.errors.pause, { days: p.max_pause_days }) : undefined,
  };
  const paused = p.paused_until !== null && p.paused_until >= dayFromToday(0);
  const channelsOf = (r: ConsentRecord) =>
    [r.notify_whatsapp && s.whatsapp, r.notify_email && s.email].filter(Boolean).join(" + ") || s.none;

  return (
    <>
      <PageHeading title={s.title} lead={s.lead} />
      {update.isError && !fieldErrors && <Alert tone="danger" className="mb-4">{apiErrorText(t, update.error)}</Alert>}
      <div className="grid gap-6 xl:grid-cols-2">
        <div className="flex flex-col gap-6">
          <Card>
            <CardTitle as="h2">{s.channels}</CardTitle>
            <div className="mt-2 divide-y divide-border">
              <SwitchRow
                label={s.whatsapp}
                hint={s.whatsappHint}
                checked={p.notify_whatsapp}
                disabled={!p.consent_messages || update.isPending}
                onChange={(v) => save({ notify_whatsapp: v })}
              />
              <SwitchRow
                label={s.email}
                hint={p.has_email ? s.emailHint : s.emailMissing}
                checked={p.notify_email}
                disabled={!p.consent_messages || (!p.has_email && !p.notify_email) || update.isPending}
                onChange={(v) => save({ notify_email: v })}
              />
            </div>
            {(fieldErrors?.notify_whatsapp || fieldErrors?.notify_email) && <p role="alert" className="mt-2 text-sm font-semibold text-danger">{fieldErrors?.notify_whatsapp ?? fieldErrors?.notify_email}</p>}
          </Card>

          <LocationCard shared={p.latitude !== null} />

          <Card>
            <CardTitle as="h2">{s.quiet}</CardTitle>
            <p className="mt-1 text-sm text-muted">{s.quietHint}</p>
            <form
              className="mt-4 flex flex-wrap items-end gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                save({ quiet_start: quiet.start, quiet_end: quiet.end });
              }}
            >
              <TextField type="time" label={s.quietFrom} value={quiet.start} required dir="ltr" onChange={(e) => setQuiet({ ...quiet, start: e.target.value })} fieldClassName="w-36" />
              <TextField
                type="time"
                label={s.quietTo}
                value={quiet.end}
                required
                dir="ltr"
                onChange={(e) => setQuiet({ ...quiet, end: e.target.value })}
                fieldClassName="w-36"
                error={fieldErrors?.quiet_end}
              />
              <Button type="submit" variant="outline" loading={update.isPending}>{s.quietSave}</Button>
              {p.quiet_start && (
                <Button type="button" variant="ghost" onClick={() => save({ clear_quiet_hours: true })}>{s.quietClear}</Button>
              )}
            </form>
          </Card>

          <Card>
            <CardTitle as="h2">{s.pause}</CardTitle>
            <p className="mt-1 text-sm text-muted">{s.pauseHint}</p>
            {paused ? (
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <Alert tone="info" className="flex-1">{interpolate(s.pausedUntil, { date: shortDate(p.paused_until!, lang) })}</Alert>
                <Button variant="outline" onClick={() => save({ resume: true })}>{s.resume}</Button>
              </div>
            ) : (
              <form
                className="mt-4 flex flex-wrap items-end gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  save({ paused_until: pauseUntil }, () => setPauseUntil(""));
                }}
              >
                <Button type="button" size="sm" variant="ghost" onClick={() => setPauseUntil(dayFromToday(7))}>{s.pauseWeek}</Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => setPauseUntil(dayFromToday(30))}>{s.pauseMonth}</Button>
                <TextField
                  type="date"
                  label={s.pauseUntil}
                  value={pauseUntil}
                  required
                  dir="ltr"
                  min={dayFromToday(0)}
                  max={dayFromToday(p.max_pause_days)}
                  onChange={(e) => setPauseUntil(e.target.value)}
                  fieldClassName="w-44"
                  error={fieldErrors?.paused_until}
                />
                <Button type="submit" variant="outline" loading={update.isPending}>{s.pauseSave}</Button>
              </form>
            )}
          </Card>
        </div>

        <div className="flex flex-col gap-6">
          <Card>
            <CardTitle as="h2">{s.consent}</CardTitle>
            <p className="mt-2 text-ink">
              {p.consent_updated_at &&
                interpolate(p.consent_messages ? s.consentOn : s.consentOff, { date: dateTime(p.consent_updated_at, lang) })}
            </p>
            <div className="mt-4">
              {p.consent_messages ? (
                <Button variant="danger" onClick={() => setConfirming("stop")}>{s.stop}</Button>
              ) : (
                <Button onClick={() => setConfirming("restart")}>{s.restart}</Button>
              )}
            </div>
          </Card>
          <Card>
            <CardTitle as="h2">{s.history}</CardTitle>
            <ol className="mt-3 divide-y divide-border">
              {p.history.map((r) => (
                <li key={r.recorded_at} className="py-3 text-sm">
                  <span className="block font-semibold text-ink">
                    {interpolate(s.historyRow, {
                      state: r.consent_messages ? s.on : s.off,
                      channels: channelsOf(r),
                      source: s.sources[r.source],
                    })}
                  </span>
                  <span className="block text-muted">{dateTime(r.recorded_at, lang)}</span>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={confirming !== null}
        onClose={() => { setConfirming(null); update.reset(); }}
        tone={confirming === "stop" ? "danger" : "primary"}
        title={confirming === "stop" ? s.stopTitle : s.restartTitle}
        description={confirming === "stop" ? s.stopText : s.restartText}
        confirmLabel={confirming === "stop" ? s.stop : s.restart}
        pending={update.isPending}
        error={update.isError ? apiErrorText(t, update.error) : undefined}
        onConfirm={() =>
          save({ consent_messages: confirming !== "stop", ...(confirming === "restart" && !p.notify_whatsapp && !p.notify_email ? { notify_whatsapp: true } : {}) }, () => setConfirming(null))
        }
      />
    </>
  );
}

/** FR-47: the donor may share an approximate location for nearby urgent alerts. */
function LocationCard({ shared }: { shared: boolean }) {
  const { t } = useI18n();
  const s = t.donorPortal.preferences;
  const { set, clear } = useDonorLocation();
  const [problem, setProblem] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  const share = () => {
    setProblem(null);
    if (!("geolocation" in navigator)) return setProblem(s.locationDenied);
    setAsking(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setAsking(false);
        set.mutate(
          { latitude: pos.coords.latitude, longitude: pos.coords.longitude },
          { onError: () => setProblem(s.locationOutside) },
        );
      },
      () => {
        setAsking(false);
        setProblem(s.locationDenied);
      },
      { enableHighAccuracy: false, timeout: 15_000, maximumAge: 600_000 },
    );
  };

  return (
    <Card>
      <CardTitle as="h2">{s.location}</CardTitle>
      <p className="mt-1 text-sm text-muted">{s.locationHint}</p>
      <p className="mt-3 text-sm font-semibold text-ink">{shared ? s.locationShared : s.locationNone}</p>
      <div className="mt-3 flex flex-wrap gap-3">
        <Button variant="outline" leadingIcon="map-pin" loading={asking || set.isPending} onClick={share}>{s.shareLocation}</Button>
        {shared && <Button variant="ghost" loading={clear.isPending} onClick={() => clear.mutate()}>{s.forgetLocation}</Button>}
      </div>
      {problem && <p role="alert" className="mt-2 text-sm font-semibold text-danger">{problem}</p>}
    </Card>
  );
}
