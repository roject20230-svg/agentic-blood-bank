/**
 * S-08 urgent request form. Three sections (hospital, need, contact). The
 * patient's name is never asked: only the hospital file number (privacy).
 */
import type { ReactNode } from "react";
import {
  Alert,
  BLOOD_GROUPS,
  Button,
  Checkbox,
  ChoiceGroup,
  SelectField,
  TextField,
  TextareaField,
  type BloodGroup,
} from "@/design-system";
import { useI18n } from "@/i18n";
import { ApiError } from "@/lib/api";
import { errorText } from "@/lib/formErrors";
import type { UseFormResult } from "@/lib/useForm";
import { useHospitals } from "../hooks/useUrgentRequest";
import type { BloodComponent, Urgency } from "../types";
import type { UrgentValues } from "./urgentForm";

const COMPONENTS: readonly BloodComponent[] = ["whole", "rbc", "platelets", "plasma"];
const URGENCIES: readonly Urgency[] = ["critical", "urgent", "planned"];

interface UrgentRequestFormProps {
  form: UseFormResult<UrgentValues>;
  onSubmit: (values: UrgentValues) => void;
  submitting: boolean;
  error: unknown;
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-5 border-t border-border pt-6 first-of-type:border-0 first-of-type:pt-0">
      <legend className="float-start mb-5 w-full text-h4 font-semibold text-ink">{title}</legend>
      {children}
    </fieldset>
  );
}

export function UrgentRequestForm({ form, onSubmit, submitting, error }: UrgentRequestFormProps) {
  const { t, lang } = useI18n();
  const u = t.urgent;
  const hospitals = useHospitals();
  const { values, setValue, touch } = form;
  const err = (field: keyof UrgentValues) => errorText(t, form.errors[field]);
  const text = (field: "ward" | "units" | "neededBy" | "patientRef" | "notes" | "contactName" | "contactPhone") => ({
    value: values[field],
    onChange: (event: { target: { value: string } }) => setValue(field, event.target.value),
    onBlur: () => touch(field),
    error: err(field),
  });

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="flex flex-col gap-8">
      {error instanceof ApiError && (
        <Alert tone="danger" title={error.code === "network_error" ? t.errors.network : t.errors.generic} />
      )}

      <Group title={u.sections.hospital}>
        <div className="grid gap-5 sm:grid-cols-2">
          <SelectField
            label={u.fields.hospital}
            required
            placeholder={u.fields.hospitalPlaceholder}
            disabled={hospitals.isPending}
            value={values.hospitalId}
            onChange={(event) => setValue("hospitalId", event.target.value)}
            onBlur={() => touch("hospitalId")}
            options={(hospitals.data ?? []).map((h) => ({ value: h.id, label: h.name[lang] }))}
            error={err("hospitalId")}
          />
          <TextField label={u.fields.ward} placeholder={u.fields.wardPlaceholder} required {...text("ward")} />
        </div>
        <TextField
          label={u.fields.patientRef}
          hint={u.fields.patientRefHint}
          dir="ltr"
          autoComplete="off"
          required
          fieldClassName="sm:max-w-sm"
          {...text("patientRef")}
        />
      </Group>

      <Group title={u.sections.need}>
        <div className="grid gap-5 sm:grid-cols-3">
          <SelectField
            label={t.bloodGroup.label}
            required
            placeholder="—"
            value={values.bloodGroup}
            onChange={(event) => setValue("bloodGroup", event.target.value as BloodGroup)}
            onBlur={() => touch("bloodGroup")}
            options={BLOOD_GROUPS.map((group) => ({ value: group, label: group.replace("-", "−") }))}
            error={err("bloodGroup")}
          />
          <TextField label={u.fields.units} hint={u.fields.unitsHint} inputMode="numeric" required {...text("units")} />
          <TextField label={u.fields.neededBy} type="datetime-local" required {...text("neededBy")} />
        </div>
        <ChoiceGroup<BloodComponent>
          type="radio"
          legend={u.fields.component}
          columns={2}
          required
          value={values.component}
          onChange={(component) => setValue("component", component)}
          options={COMPONENTS.map((value) => ({ value, label: u.components[value] }))}
          error={err("component")}
        />
        <ChoiceGroup<Urgency>
          type="radio"
          legend={u.fields.urgency}
          columns={3}
          required
          value={values.urgency}
          onChange={(urgency) => setValue("urgency", urgency)}
          options={URGENCIES.map((value) => ({
            value,
            label: u.urgencies[value],
            description: u.urgencies[`${value}Hint`],
          }))}
        />
        <TextareaField label={u.fields.notes} placeholder={u.fields.notesPlaceholder} rows={3} {...text("notes")} />
      </Group>

      <Group title={u.sections.contact}>
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField label={u.fields.contactName} autoComplete="name" required {...text("contactName")} />
          <TextField
            label={u.fields.contactPhone}
            type="tel"
            dir="ltr"
            leadingIcon="phone"
            autoComplete="tel-national"
            required
            {...text("contactPhone")}
          />
        </div>
        <Checkbox
          label={u.fields.confirm}
          checked={values.confirmed}
          onChange={(event) => setValue("confirmed", event.target.checked)}
          error={err("confirmed")}
        />
      </Group>

      <Button type="submit" size="lg" loading={submitting} leadingIcon="drop" className="self-start max-sm:w-full">
        {submitting ? u.submitting : u.submit}
      </Button>
    </form>
  );
}
