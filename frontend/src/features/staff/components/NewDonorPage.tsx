/**
 * S-31 Register a walk-in donor. Step 1 checks the national ID (FR-07: one donor
 * per ID; the ID is sent in the request body, never the URL). Step 2 is the form.
 * No login is created; consent to messages is asked, not forced.
 */
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { PageHeading } from "@/app/dashboard/PageHeading";
import { STAFF_PATHS, useDashPath } from "@/app/dashboard/paths";
import {
  Alert,
  BLOOD_GROUPS,
  Button,
  Card,
  Checkbox,
  ChoiceGroup,
  ConfirmDialog,
  SelectField,
  TextField,
  useToast,
  type BloodGroup,
} from "@/design-system";
import { useMutation } from "@tanstack/react-query";
import { interpolate, useI18n } from "@/i18n";
import { apiErrorText } from "@/lib/apiErrorText";
import { errorText } from "@/lib/formErrors";
import { GOVERNORATES } from "@/lib/reference/governorates";
import { useForm, type FormErrors } from "@/lib/useForm";
import {
  donorAgeFromNationalId,
  egyptianMobile,
  email,
  firstError,
  minLength,
  nationalId,
  normalizeEgyptianMobile,
  required,
  toLatinDigits,
} from "@/lib/validation";
import { staffApi, useRegisterDonor } from "../api";

interface Values {
  fullName: string;
  phone: string;
  email: string;
  sex: "male" | "female" | undefined;
  governorate: string;
  bloodGroup: BloodGroup | "unknown" | "";
  channel: "whatsapp" | "email";
  consent: boolean;
}

const INITIAL: Values = { fullName: "", phone: "", email: "", sex: undefined, governorate: "", bloodGroup: "", channel: "whatsapp", consent: false };

function validate(v: Values): FormErrors<Values> {
  const e: FormErrors<Values> = {};
  const set = (k: keyof Values, code: string | null) => code && (e[k] = code);
  set("fullName", firstError(v.fullName, required, minLength(6)));
  set("phone", firstError(v.phone, required, egyptianMobile));
  set("email", v.channel === "email" ? firstError(v.email, required, email) : email(v.email));
  if (!v.sex) e.sex = "required";
  set("governorate", required(v.governorate));
  set("bloodGroup", required(v.bloodGroup));
  return e;
}

export function NewDonorPage() {
  const { t, lang } = useI18n();
  const s = t.staff.donors;
  const d = t.donor.fields;
  const dash = useDashPath();
  const navigate = useNavigate();
  const toast = useToast();
  const [idValue, setIdValue] = useState("");
  const [idError, setIdError] = useState<string | null>(null);
  const lookup = useMutation({ mutationFn: staffApi.lookupDonor });
  const register = useRegisterDonor();
  const form = useForm({ initial: INITIAL, validate });
  const [confirming, setConfirming] = useState(false);
  const checkedId = lookup.isSuccess && !lookup.data.found;

  const check = () => {
    const code = firstError(idValue, required, nationalId, donorAgeFromNationalId);
    setIdError(code);
    if (!code) lookup.mutate(toLatinDigits(idValue).trim());
  };

  const submit = () =>
    register.mutate(
      {
        full_name: form.values.fullName.trim(),
        national_id: toLatinDigits(idValue).trim(),
        phone: normalizeEgyptianMobile(form.values.phone),
        email: form.values.email.trim(),
        sex: form.values.sex,
        governorate: form.values.governorate,
        blood_group: form.values.bloodGroup === "unknown" ? null : form.values.bloodGroup,
        channel: form.values.channel,
        consent_messages: form.values.consent,
      },
      {
        onSuccess: (donor) => {
          toast.show({ tone: "success", title: interpolate(s.form.done, { code: donor.donor_code }) });
          navigate(`${dash(STAFF_PATHS.donors)}?code=${donor.donor_code}`);
        },
      },
    );

  const err = (k: keyof Values) => errorText(t, form.errors[k]);
  const bind = (k: "fullName" | "phone" | "email") => ({
    value: form.values[k],
    onChange: (e: { target: { value: string } }) => form.setValue(k, e.target.value),
    onBlur: () => form.touch(k),
    error: err(k),
  });

  return (
    <>
      <PageHeading title={s.register} lead={s.lead} />
      <div className="grid max-w-4xl gap-6">
        <Card>
          <h2 className="text-lg font-semibold text-ink">{s.lookup.title}</h2>
          <p className="mb-4 text-sm text-muted">{s.lookup.text}</p>
          <form
            className="flex flex-col gap-3 sm:flex-row sm:items-start"
            onSubmit={(e) => {
              e.preventDefault();
              check();
            }}
          >
            <TextField
              fieldClassName="flex-1"
              label={s.lookup.label}
              inputMode="numeric"
              maxLength={14}
              dir="ltr"
              autoComplete="off"
              value={idValue}
              onChange={(e) => {
                setIdValue(e.target.value);
                lookup.reset();
              }}
              error={idError ? t.validation[idError as keyof typeof t.validation] : undefined}
            />
            <Button type="submit" loading={lookup.isPending} className="sm:mt-7">
              {s.lookup.check}
            </Button>
          </form>
          {lookup.data?.found && lookup.data.donor && (
            <Alert tone="warning" className="mt-4" action={<Link className="font-semibold text-brand" to={`${dash(STAFF_PATHS.donors)}?code=${lookup.data.donor.donor_code}`}>{s.lookup.openDonor}</Link>}>
              {interpolate(s.lookup.found, { code: lookup.data.donor.donor_code, name: lookup.data.donor.full_name })}
            </Alert>
          )}
          {checkedId && <Alert tone="success" className="mt-4">{s.lookup.notFound}</Alert>}
          {lookup.isError && <Alert tone="danger" className="mt-4">{apiErrorText(t, lookup.error)}</Alert>}
        </Card>

        {checkedId && (
          <Card>
            <h2 className="mb-5 text-lg font-semibold text-ink">{s.form.title}</h2>
            <form noValidate className="flex flex-col gap-5" onSubmit={form.handleSubmit(() => setConfirming(true))}>
              <TextField label={d.fullName} hint={d.fullNameHint} required autoComplete="off" {...bind("fullName")} />
              <div className="grid gap-5 sm:grid-cols-2">
                <ChoiceGroup type="radio" legend={d.sex} columns={2} required value={form.values.sex} onChange={(v) => form.setValue("sex", v)} options={[{ value: "male", label: d.male }, { value: "female", label: d.female }]} error={err("sex")} />
                <SelectField label={t.bloodGroup.label} required placeholder="—" value={form.values.bloodGroup} onChange={(e) => form.setValue("bloodGroup", e.target.value as BloodGroup)} onBlur={() => form.touch("bloodGroup")} options={[...BLOOD_GROUPS.map((g) => ({ value: g, label: g.replace("-", "−") })), { value: "unknown", label: t.bloodGroup.unknown }]} error={err("bloodGroup")} />
              </div>
              <div className="grid gap-5 sm:grid-cols-2">
                <TextField label={d.phone} type="tel" dir="ltr" leadingIcon="phone" required {...bind("phone")} />
                <TextField label={d.email} type="email" dir="ltr" leadingIcon="mail" required={form.values.channel === "email"} {...bind("email")} />
              </div>
              <SelectField label={d.governorate} required placeholder={d.governoratePlaceholder} value={form.values.governorate} onChange={(e) => form.setValue("governorate", e.target.value)} onBlur={() => form.touch("governorate")} options={GOVERNORATES.map((g) => ({ value: g.id, label: g.name[lang] }))} error={err("governorate")} />
              <ChoiceGroup type="radio" legend={d.channel} columns={2} value={form.values.channel} onChange={(v) => form.setValue("channel", v)} options={[{ value: "whatsapp", label: d.whatsapp }, { value: "email", label: d.emailChannel }]} />
              <Checkbox label={s.form.consent} checked={form.values.consent} onChange={(e) => form.setValue("consent", e.target.checked)} />
              <Button type="submit" className="self-start">{s.form.submit}</Button>
            </form>
          </Card>
        )}
      </div>
      <ConfirmDialog
        open={confirming}
        onClose={() => {
          setConfirming(false);
          register.reset();
        }}
        title={s.form.confirmTitle}
        description={interpolate(s.form.confirmText, { name: form.values.fullName })}
        confirmLabel={s.form.submit}
        pending={register.isPending}
        error={apiErrorText(t, register.error)}
        onConfirm={submit}
      />
    </>
  );
}
