/** The blood request form: new request (S-21) and editing a waiting one (S-22 hospital, S-35 staff). */
import { Alert, BloodGroupPicker, Button, ChoiceGroup, SelectField, TextField, type BloodGroup } from "@/design-system";
import { useI18n } from "@/i18n";
import { apiErrorText } from "@/lib/apiErrorText";
import { useForm } from "@/lib/useForm";
import { toLatinDigits } from "@/lib/validation";
import { validateRequestForm, type RequestFormError, type RequestFormValues } from "../logic";
import type { Component, NewRequestInput, Urgency } from "../types";

const COMPONENTS: Component[] = ["rbc", "whole", "platelets", "plasma"];
const URGENCIES: Urgency[] = ["critical", "urgent", "planned"];
const EMPTY: RequestFormValues = { blood_group: "", component: "rbc", units: "1", urgency: "", patient_ref: "" };

export interface RequestFormProps {
  /** The request being edited; empty form when absent. */
  request?: NewRequestInput;
  submitLabel: string;
  pending: boolean;
  error: unknown;
  onSubmit: (values: NewRequestInput) => void;
  /** Shows a cancel button (editing). */
  onCancel?: () => void;
  /** Inside a side panel: one column of choices. */
  narrow?: boolean;
}

export function RequestForm({ request, submitLabel, pending, error, onSubmit, onCancel, narrow = false }: RequestFormProps) {
  const { t } = useI18n();
  const s = t.hospital.form;
  const initial = request
    ? { blood_group: request.blood_group, component: request.component, units: String(request.units), urgency: request.urgency, patient_ref: request.patient_ref }
    : EMPTY;
  const form = useForm<RequestFormValues>({ initial, validate: validateRequestForm });
  const message = (code: RequestFormError | string | undefined) => {
    if (!code) return undefined;
    if (code === "fileNoPhone") return s.fileNoPhone;
    if (code === "fileNo") return s.fileNoHint;
    return t.validation[code as keyof typeof t.validation] ?? code;
  };
  const e = form.errors;

  const submit = form.handleSubmit((v) =>
    onSubmit({
      blood_group: v.blood_group as BloodGroup,
      component: v.component as Component,
      units: Number(toLatinDigits(v.units)),
      urgency: v.urgency as Urgency,
      patient_ref: toLatinDigits(v.patient_ref.trim()),
    }),
  );

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-6">
      <BloodGroupPicker
        label={s.bloodGroup}
        value={(form.values.blood_group || null) as BloodGroup | null}
        onChange={(group) => form.setValue("blood_group", group)}
        hint={e.blood_group ? message(e.blood_group) : undefined}
      />
      {e.blood_group && <span className="sr-only" role="alert">{message(e.blood_group)}</span>}
      <div className="grid gap-5 sm:grid-cols-2">
        <SelectField
          label={s.component}
          name="component"
          required
          value={form.values.component}
          onChange={(ev) => form.setValue("component", ev.target.value)}
          options={COMPONENTS.map((c) => ({ value: c, label: t.dashboard.common.components[c] }))}
          error={message(e.component)}
        />
        <TextField
          label={s.units}
          name="units"
          inputMode="numeric"
          required
          hint={s.unitsHint}
          value={form.values.units}
          onChange={(ev) => form.setValue("units", ev.target.value)}
          onBlur={() => form.touch("units")}
          error={message(e.units)}
        />
      </div>
      <ChoiceGroup
        type="radio"
        legend={s.urgency}
        required
        columns={narrow ? 1 : 3}
        value={(form.values.urgency || undefined) as Urgency | undefined}
        onChange={(value) => form.setValue("urgency", value)}
        options={URGENCIES.map((u) => ({ value: u, label: t.dashboard.common.urgencies[u], description: s.urgencyHints[u] }))}
        error={message(e.urgency)}
      />
      <TextField
        label={s.fileNo}
        name="patient_ref"
        required
        dir="ltr"
        autoComplete="off"
        hint={s.fileNoHint}
        maxLength={40}
        value={form.values.patient_ref}
        onChange={(ev) => form.setValue("patient_ref", ev.target.value)}
        onBlur={() => form.touch("patient_ref")}
        error={message(e.patient_ref)}
      />
      {error ? <Alert tone="danger">{apiErrorText(t, error)}</Alert> : null}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" leadingIcon={onCancel ? "check" : "hospital"} disabled={pending}>
          {pending ? s.sending : submitLabel}
        </Button>
        {onCancel && <Button variant="ghost" onClick={onCancel}>{t.dashboard.confirm.cancel}</Button>}
      </div>
    </form>
  );
}
