/**
 * S-05 Forgot password. The answer is the same whether or not the email has
 * an account, so the page cannot be used to discover who is registered.
 */
import { m } from "motion/react";
import { useRoutePath } from "@/app/paths";
import { Alert, Button, ButtonLink, Icon, TextField } from "@/design-system";
import { interpolate, useI18n } from "@/i18n";
import { errorText } from "@/lib/formErrors";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { useForm } from "@/lib/useForm";
import { email, firstError, required } from "@/lib/validation";
import { usePasswordReset } from "../hooks/useAuth";
import { AuthLayout } from "./AuthLayout";

interface Values {
  email: string;
}

const INITIAL: Values = { email: "" };
const validate = (v: Values) => {
  const code = firstError(v.email, required, email);
  return code ? { email: code } : {};
};

export function ForgotPasswordPage() {
  const { t } = useI18n();
  const to = useRoutePath();
  const reset = usePasswordReset();
  const form = useForm({ initial: INITIAL, validate });
  const f = t.auth.forgot;
  useDocumentTitle(f.title, t.meta.siteName);

  return (
    <AuthLayout title={f.title} lead={f.lead}>
      {reset.isSuccess ? (
        <m.div className="flex flex-col items-start gap-4" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} role="status">
          <span className="flex size-14 items-center justify-center rounded-full bg-success-soft text-success-strong">
            <Icon name="mail" size={28} />
          </span>
          <h2 className="text-h4 font-semibold text-ink">{f.sentTitle}</h2>
          <p className="text-muted">
            {interpolate(f.sentText, { email: form.values.email.trim() })}
          </p>
          <ButtonLink to={to("login")} variant="outline" leadingIcon="arrow-left">
            {f.back}
          </ButtonLink>
        </m.div>
      ) : (
        <form onSubmit={form.handleSubmit((values) => reset.mutate(values.email.trim()))} noValidate className="flex flex-col gap-5">
          {reset.isError && <Alert tone="danger">{t.errors.generic}</Alert>}
          <TextField
            label={f.email}
            type="email"
            autoComplete="email"
            dir="ltr"
            leadingIcon="mail"
            required
            value={form.values.email}
            onChange={(event) => form.setValue("email", event.target.value)}
            onBlur={() => form.touch("email")}
            error={errorText(t, form.errors.email)}
          />
          <Button type="submit" fullWidth size="lg" loading={reset.isPending}>
            {reset.isPending ? f.submitting : f.submit}
          </Button>
          <ButtonLink to={to("login")} variant="ghost" leadingIcon="arrow-left" className="self-center">
            {f.back}
          </ButtonLink>
        </form>
      )}
    </AuthLayout>
  );
}
