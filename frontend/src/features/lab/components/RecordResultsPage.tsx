/**
 * S-41 Record results: five infection markers, confirmed group, pass or discard (with a reason).
 * Saving releases or discards the unit, so stock updates by itself; the API writes the audit entry. FR-24.
 */
import { useId, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { PageHeading } from "@/app/dashboard/PageHeading";
import { LAB_PATHS, useDashPath } from "@/app/dashboard/paths";
import {
  Alert,
  BloodGroupPicker,
  BloodGroupTag,
  Button,
  Card,
  CardTitle,
  ChoiceGroup,
  ConfirmDialog,
  Icon,
  Skeleton,
  TextareaField,
  useToast,
  type BloodGroup,
} from "@/design-system";
import { UnitStatusBadge, dateTime, shortDate } from "@/features/staff/components/shared";
import { interpolate, useI18n } from "@/i18n";
import { apiErrorText } from "@/lib/apiErrorText";
import { cn } from "@/lib/cn";
import { useLabUnit, useRecordScreening } from "../api";
import { anyReactive, validateScreening, type ScreeningForm } from "../logic";
import { MARKERS, type Decision, type LabUnit, type MarkerResult } from "../types";

const EMPTY: ScreeningForm = { markers: {}, confirmed_group: null, decision: null, discard_reason: "" };

export function RecordResultsPage() {
  const { t, lang } = useI18n();
  const s = t.lab.record;
  const { unitNumber = "" } = useParams();
  const dash = useDashPath();
  const unit = useLabUnit(unitNumber);
  const u = unit.data;

  return (
    <>
      <Link to={dash(LAB_PATHS.queue)} className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-brand hover:text-brand-deep">
        <Icon name="arrow-left" size={16} className="rtl:rotate-180" />
        {s.back}
      </Link>
      <PageHeading title={interpolate(s.title, { unit: unitNumber })} lead={s.lead} />
      {unit.isError && <Alert tone="danger">{apiErrorText(t, unit.error)}</Alert>}
      {!u ? (
        !unit.isError && <Skeleton className="h-96" />
      ) : (
        <div className="grid gap-6 xl:grid-cols-[1fr_2fr]">
          <Card className="h-fit">
            <CardTitle as="h2">{s.unit}</CardTitle>
            <div className="mt-4 flex items-center gap-3">
              <BloodGroupTag group={u.blood_group} />
              <span>
                <span className="block font-semibold" dir="ltr">{u.unit_number}</span>
                <span className="block text-sm text-muted">{t.dashboard.common.components[u.component]}</span>
              </span>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-muted">{s.collected}</dt><dd className="font-semibold">{shortDate(u.collected_on, lang)}</dd></div>
              <div><dt className="text-muted">{s.expires}</dt><dd className="font-semibold">{shortDate(u.expires_on, lang)}</dd></div>
            </dl>
            <div className="mt-4"><UnitStatusBadge status={u.status} /></div>
          </Card>
          {u.screening ? (
            <Card>
              <CardTitle as="h2">{s.done}</CardTitle>
              <p className="mt-1 text-sm text-muted">{interpolate(s.doneText, { date: dateTime(u.screening.recorded_at, lang) })}</p>
              <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                {MARKERS.map((m) => (
                  <li key={m} className="flex items-center justify-between rounded-md border border-border px-3 py-2 text-sm">
                    <span>{s.markerNames[m]}</span>
                    <span className={cn("font-semibold", u.screening?.[m] === "reactive" ? "text-danger" : "text-success-strong")}>
                      {u.screening?.[m] === "reactive" ? s.reactive : s.negative}
                    </span>
                  </li>
                ))}
              </ul>
              {u.screening.discard_reason && <Alert tone="danger" className="mt-4">{u.screening.discard_reason}</Alert>}
            </Card>
          ) : u.status !== "quarantine" ? (
            <Alert tone="info">{s.notWaiting}</Alert>
          ) : (
            <ResultForm unit={u} />
          )}
        </div>
      )}
    </>
  );
}

interface MarkerRowProps {
  name: string;
  value: MarkerResult | undefined;
  onChange: (value: MarkerResult) => void;
  labels: Record<MarkerResult, string>;
}

/** One marker: a native radio pair (arrow keys work), green when negative, red when reactive. */
function MarkerRow({ name, value, onChange, labels }: MarkerRowProps) {
  const id = useId();
  return (
    <div role="radiogroup" aria-labelledby={id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border px-4 py-2">
      <span id={id} className="font-semibold text-ink">{name}</span>
      <span className="inline-flex gap-1 rounded-full border border-border bg-surface p-1">
        {(["negative", "reactive"] as const).map((option) => (
          <label
            key={option}
            className={cn(
              "cursor-pointer rounded-full px-4 py-1.5 text-sm font-semibold transition-colors duration-150",
              "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand",
              value === option
                ? option === "negative" ? "bg-success-strong text-surface" : "bg-danger text-surface"
                : "text-ink hover:bg-page",
            )}
          >
            <input type="radio" name={id} value={option} checked={value === option} onChange={() => onChange(option)} className="sr-only" />
            {labels[option]}
          </label>
        ))}
      </span>
    </div>
  );
}

function ResultForm({ unit }: { unit: LabUnit }) {
  const { t } = useI18n();
  const s = t.lab.record;
  const dash = useDashPath();
  const navigate = useNavigate();
  const toast = useToast();
  const record = useRecordScreening(unit.unit_number);
  const [form, setForm] = useState<ScreeningForm>({ ...EMPTY, confirmed_group: unit.blood_group });
  const [submitted, setSubmitted] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const errors = submitted ? validateScreening(form) : {};
  const reactive = anyReactive(form.markers);

  const setMarker = (marker: (typeof MARKERS)[number], value: MarkerResult) =>
    setForm((f) => {
      const markers = { ...f.markers, [marker]: value };
      // A reactive marker forces a discard (the API refuses a pass).
      return { ...f, markers, decision: anyReactive(markers) ? "discard" : f.decision };
    });

  return (
    <Card>
      <form
        noValidate
        className="flex flex-col gap-6"
        onSubmit={(e) => {
          e.preventDefault();
          setSubmitted(true);
          if (Object.keys(validateScreening(form)).length === 0) setConfirming(true);
        }}
      >
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-lg font-semibold text-ink">{s.markers}</legend>
          {MARKERS.map((m) => (
            <MarkerRow key={m} name={s.markerNames[m]} value={form.markers[m]} onChange={(v) => setMarker(m, v)} labels={{ negative: s.negative, reactive: s.reactive }} />
          ))}
          {errors.markers && <p role="alert" className="text-sm font-semibold text-danger">{s.required}</p>}
        </fieldset>

        <div className="flex flex-col gap-2">
          <BloodGroupPicker label={s.confirmedGroup} value={form.confirmed_group} onChange={(g: BloodGroup) => setForm((f) => ({ ...f, confirmed_group: g }))} />
          {form.confirmed_group && form.confirmed_group !== unit.blood_group && (
            <Alert tone="warning">{interpolate(s.groupChanged, { group: unit.blood_group })}</Alert>
          )}
          {errors.group && <p role="alert" className="text-sm font-semibold text-danger">{s.groupRequired}</p>}
        </div>

        <ChoiceGroup
          type="radio"
          legend={s.decision}
          required
          columns={2}
          value={form.decision ?? undefined}
          onChange={(v: Decision) => setForm((f) => ({ ...f, decision: v }))}
          hint={reactive ? s.reactiveNote : undefined}
          error={errors.decision === "required" ? s.decisionRequired : errors.decision === "reactiveNote" ? s.reactiveNote : undefined}
          options={[
            { value: "pass", label: s.pass, description: s.passHint },
            { value: "discard", label: s.discard, description: s.discardHint },
          ]}
        />

        {form.decision === "discard" && (
          <TextareaField
            label={s.reason}
            required
            rows={2}
            maxLength={200}
            placeholder={s.reasonPlaceholder}
            value={form.discard_reason}
            onChange={(e) => setForm((f) => ({ ...f, discard_reason: e.target.value }))}
            error={errors.reason ? s.reasonRequired : undefined}
          />
        )}
        <div>
          <Button type="submit" variant={form.decision === "discard" ? "danger" : "primary"}>{s.save}</Button>
        </div>
      </form>
      <ConfirmDialog
        open={confirming}
        onClose={() => { setConfirming(false); record.reset(); }}
        tone={form.decision === "discard" ? "danger" : "primary"}
        title={interpolate(s.confirmTitle, { unit: unit.unit_number })}
        description={form.decision === "discard" ? s.confirmDiscard : s.confirmPass}
        confirmLabel={s.save}
        pending={record.isPending}
        error={record.isError ? apiErrorText(t, record.error) : undefined}
        onConfirm={() =>
          form.confirmed_group &&
          form.decision &&
          record.mutate(
            {
              ...(form.markers as Record<(typeof MARKERS)[number], MarkerResult>),
              confirmed_group: form.confirmed_group,
              decision: form.decision,
              discard_reason: form.decision === "discard" ? form.discard_reason.trim() : "",
            },
            {
              onSuccess: () => {
                setConfirming(false);
                toast.show({ tone: "success", title: interpolate(s.saved, { unit: unit.unit_number }) });
                navigate(dash(LAB_PATHS.queue));
              },
            },
          )
        }
      />
    </Card>
  );
}
