/**
 * S-03 sign-up form fields. Inline errors appear after a field is left or on
 * submit; the national ID is checked for format and age (18-60) on the spot.
 */
import { Link } from "react-router-dom";
import { useRoutePath } from "@/app/paths";
import {
  Alert,
  BLOOD_GROUPS,
  Button,
  Checkbox,
  ChoiceGroup,
  PasswordField,
  SelectField,
  TextField,
  type BloodGroup,
} from "@/design-system";
import { useI18n } from "@/i18n";
import { ApiError } from "@/lib/api";
import { errorText } from "@/lib/formErrors";
import { GOVERNORATES } from "@/lib/reference/governorates";
import type { UseFormResult } from "@/lib/useForm";
import type { SignupValues } from "../hooks/useDonorSignupForm";
import type { ContactChannel, Sex } from "../types";
import { FormSection } from "./FormSection";

interface SignupFormProps {
  form: UseFormResult<SignupValues>;
  onSubmit: (values: SignupValues) => void;
  submitting: boolean;
  error: unknown;
}

export function SignupForm({ form, onSubmit, submitting, error }: SignupFormProps) {
  const { t, lang } = useI18n();
  const to = useRoutePath();
  const d = t.donor.fields;
  const { values, setValue, touch } = form;
  const err = (field: keyof SignupValues) => errorText(t, form.errors[field]);
  /** Common props for a text-like field bound to `field`. */
  const bind = (field: "fullName" | "nationalId" | "phone" | "email" | "username") => ({
    value: values[field],
    onChange: (event: { target: { value: string } }) => setValue(field, event.target.value),
    onBlur: () => touch(field),
    error: err(field),
  });
  // Conflicts (409) are shown on their field; anything else as a banner.
  const bannerError = error instanceof ApiError && error.status !== 409 ? error : null;

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="flex flex-col gap-8">
      {bannerError && (
        <Alert tone="danger" title={bannerError.code === "network_error" ? t.errors.network : t.errors.generic} />
      )}

      <FormSection title={t.donor.sections.personal}>
        <TextField label={d.fullName} hint={d.fullNameHint} autoComplete="name" required {...bind("fullName")} />
        <TextField
          label={d.nationalId}
          hint={d.nationalIdHint}
          inputMode="numeric"
          autoComplete="off"
          maxLength={14}
          dir="ltr"
          required
          {...bind("nationalId")}
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <ChoiceGroup<Sex>
            type="radio"
            legend={d.sex}
            columns={2}
            required
            value={values.sex}
            onChange={(sex) => setValue("sex", sex)}
            options={[
              { value: "male", label: d.male },
              { value: "female", label: d.female },
            ]}
            error={err("sex")}
          />
          <SelectField
            label={t.bloodGroup.label}
            required
            placeholder="—"
            value={values.bloodGroup}
            onChange={(event) => setValue("bloodGroup", event.target.value as BloodGroup | "unknown")}
            onBlur={() => touch("bloodGroup")}
            options={[
              ...BLOOD_GROUPS.map((group) => ({ value: group, label: group.replace("-", "−") })),
              { value: "unknown", label: t.bloodGroup.unknown },
            ]}
            error={err("bloodGroup")}
          />
        </div>
        <SelectField
          label={d.governorate}
          required
          placeholder={d.governoratePlaceholder}
          value={values.governorate}
          onChange={(event) => setValue("governorate", event.target.value)}
          onBlur={() => touch("governorate")}
          options={GOVERNORATES.map((g) => ({ value: g.id, label: g.name[lang] }))}
          error={err("governorate")}
        />
      </FormSection>

      <FormSection title={t.donor.sections.contact}>
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            label={d.phone}
            hint={d.phoneHint}
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            dir="ltr"
            leadingIcon="phone"
            required
            {...bind("phone")}
          />
          <TextField
            label={d.email}
            hint={d.emailHint}
            type="email"
            autoComplete="email"
            dir="ltr"
            leadingIcon="mail"
            required={values.channel === "email"}
            {...bind("email")}
          />
        </div>
        <ChoiceGroup<ContactChannel>
          type="radio"
          legend={d.channel}
          columns={2}
          value={values.channel}
          onChange={(channel) => setValue("channel", channel)}
          options={[
            { value: "whatsapp", label: d.whatsapp, description: d.whatsappHint },
            { value: "email", label: d.emailChannel, description: d.emailChannelHint },
          ]}
        />
        <Checkbox
          label={d.consent}
          checked={values.consent}
          onChange={(event) => setValue("consent", event.target.checked)}
          error={err("consent")}
        />
      </FormSection>

      <FormSection title={t.donor.sections.account}>
        <TextField
          label={d.username}
          hint={d.usernameHint}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          dir="ltr"
          required
          {...bind("username")}
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <PasswordField
            label={d.password}
            hint={d.passwordHint}
            autoComplete="new-password"
            required
            value={values.password}
            onChange={(event) => setValue("password", event.target.value)}
            onBlur={() => touch("password")}
            error={err("password")}
          />
          <PasswordField
            label={d.confirmPassword}
            autoComplete="new-password"
            required
            value={values.confirmPassword}
            onChange={(event) => setValue("confirmPassword", event.target.value)}
            onBlur={() => touch("confirmPassword")}
            error={err("confirmPassword")}
          />
        </div>
        <Checkbox
          label={
            <>
              {d.privacyBefore}{" "}
              <Link to={to("privacy")} target="_blank" className="font-semibold text-brand underline-offset-2 hover:underline">
                {d.privacyLink}
              </Link>
              .
            </>
          }
          checked={values.privacy}
          onChange={(event) => setValue("privacy", event.target.checked)}
          error={err("privacy")}
        />
      </FormSection>

      <Button type="submit" size="lg" loading={submitting} className="self-start max-sm:w-full">
        {submitting ? t.donor.submitting : t.donor.submit}
      </Button>
    </form>
  );
}
