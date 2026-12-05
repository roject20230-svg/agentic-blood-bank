/**
 * Reset-password page, opened from the emailed link (/…/reset-password?uid=…&token=…).
 * Three states: choose a new password, done, or link invalid/expired.
 */
import { m } from "motion/react";
import { useSearchParams } from "react-router-dom";
import { useRoutePath } from "@/app/paths";
import { Alert, Button, ButtonLink, Icon, PasswordField } from "@/design-system";
import { useI18n } from "@/i18n";
import { ApiError } from "@/lib/api";
import { errorText } from "@/lib/formErrors";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { useForm } from "@/lib/useForm";
import { firstError, password, required } from "@/lib/validation";
import { usePasswordResetConfirm } from "../hooks/useAuth";
import { AuthLayout } from "./AuthLayout";

interface Values {
  password: string;
  confirm: string;
}

const INITIAL: Values = { password: "", confirm: "" };
const validate = (v: Values) => {
  const errors: Partial<Record<keyof Values, string>> = {};
  const pw = firstError(v.password, required, password);
  if (pw) errors.password = pw;
  else if (v.confirm !== v.password) errors.confirm = "passwordMatch";
  return errors;
};

export function ResetPasswordPage() {
  const { t } = useI18n();
  const r = t.auth.reset;
  const to = useRoutePath();
  const [params] = useSearchParams();
  const uid = params.get("uid") ?? "";
  const token = params.get("token") ?? "";
  const confirm = usePasswordResetConfirm();
  const form = useForm({ initial: INITIAL, validate });
  useDocumentTitle(r.title, t.meta.siteName);

  const error = confirm.error instanceof ApiError ? confirm.error : null;
  const linkInvalid = !uid || !token || error?.code === "invalid_reset_link";
  const serverPasswordError = error?.fieldErrors.password?.[0];

  if (linkInvalid) {
    return (
      <AuthLayout title={r.invalidTitle} lead={r.invalidText}>
        <ButtonLink to={to("forgotPassword")} trailingIcon="arrow-right">
          {r.requestNew}
        </ButtonLink>
      </AuthLayout>
    );
  }

  if (confirm.isSuccess) {
    return (
      <AuthLayout title={r.doneTitle} lead={r.doneText}>
        <m.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-start gap-4" role="status">
          <span className="flex size-14 items-center justify-center rounded-full bg-success-soft text-success-strong">
            <Icon name="check" size={28} />
          </span>
          <ButtonLink to={to("login")} trailingIcon="arrow-right">
            {r.login}
          </ButtonLink>
        </m.div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title={r.title} lead={r.lead}>
      <form
        noValidate
        className="flex flex-col gap-5"
        onSubmit={form.handleSubmit((values) => confirm.mutate({ uid, token, password: values.password }))}
      >
        {error && !serverPasswordError && <Alert tone="danger">{t.errors.generic}</Alert>}
        <PasswordField
          label={r.password}
          hint={r.passwordHint}
          autoComplete="new-password"
          required
          value={form.values.password}
          onChange={(event) => form.setValue("password", event.target.value)}
          onBlur={() => form.touch("password")}
          error={errorText(t, form.errors.password) ?? serverPasswordError}
        />
        <PasswordField
          label={r.confirm}
          autoComplete="new-password"
          required
          value={form.values.confirm}
          onChange={(event) => form.setValue("confirm", event.target.value)}
          onBlur={() => form.touch("confirm")}
          error={errorText(t, form.errors.confirm)}
        />
        <Button type="submit" fullWidth size="lg" loading={confirm.isPending}>
          {confirm.isPending ? r.submitting : r.submit}
        </Button>
      </form>
    </AuthLayout>
  );
}
