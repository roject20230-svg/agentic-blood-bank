/** S-21 New request: blood group, component, units, urgency and the patient FILE number (never a phone). FR-26. */
import { useNavigate } from "react-router-dom";
import { PageHeading } from "@/app/dashboard/PageHeading";
import { hospitalRequestPath, useDashPath } from "@/app/dashboard/paths";
import { Alert, BloodGroupPicker, Button, Card, ChoiceGroup, SelectField, TextField, useToast, type BloodGroup } from "@/design-system";
import { interpolate, useI18n } from "@/i18n";
import { apiErrorText } from "@/lib/apiErrorText";
import { useForm } from "@/lib/useForm";
import { toLatinDigits } from "@/lib/validation";
import { useCreateRequest } from "../api";
import { validateRequestForm, type RequestFormError, type RequestFormValues } from "../logic";
import type { Component, Urgency } from "../types";

const COMPONENTS: Component[] = ["rbc", "whole", "platelets", "plasma"];
const URGENCIES: Urgency[] = ["critical", "urgent", "planned"];
const INITIAL: RequestFormValues = { blood_group: "", component: "rbc", units: "1", urgency: "", patient_ref: "" };

export function NewRequestPage() {
  const { t } = useI18n();
  const s = t.hospital.form;
  const dash = useDashPath();
  const navigate = useNavigate();
  const toast = useToast();
  const create = useCreateRequest();
  const form = useForm<RequestFormValues>({ initial: INITIAL, validate: validateRequestForm });
  const message = (code: RequestFormError | string | undefined) => {
    if (!code) return undefined;
    if (code === "fileNoPhone") return s.fileNoPhone;
    if (code === "fileNo") return s.fileNoHint;
    return t.validation[code as keyof typeof t.validation] ?? code;
  };
  const e = form.errors;

  const submit = form.handleSubmit((v) =>
    create.mutate(
      {
        blood_group: v.blood_group as BloodGroup,
        component: v.component as Component,
        units: Number(toLatinDigits(v.units)),
        urgency: v.urgency as Urgency,
        patient_ref: toLatinDigits(v.patient_ref.trim()),
      },
      {
        onSuccess: (created) => {
          toast.show({ tone: "success", title: interpolate(s.sent, { code: created.code }) });
          navigate(dash(hospitalRequestPath(created.code)));
        },
      },
    ),
  );

  return (
    <>
      <PageHeading title={s.title} lead={s.lead} />
      <Card className="max-w-3xl">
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
            columns={3}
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
          {create.error && <Alert tone="danger">{apiErrorText(t, create.error)}</Alert>}
          <Button type="submit" className="self-start" leadingIcon="hospital" disabled={create.isPending}>
            {create.isPending ? s.sending : s.submit}
          </Button>
        </form>
      </Card>
    </>
  );
}

