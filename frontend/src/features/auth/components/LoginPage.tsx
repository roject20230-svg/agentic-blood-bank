/**
 * S-04 Log in. Username + password, inline validation, clear server errors
 * (wrong password, too many attempts, offline). On success: welcome toast and
 * redirect to `?next=` (same-site paths only) or the user's role dashboard.
 */
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ROLE_HOME, useDashPath } from "@/app/dashboard/paths";
import { useRoutePath } from "@/app/paths";
import { Alert, Button, PasswordField, TextField, useToast } from "@/design-system";
import { interpolate, useI18n } from "@/i18n";
import { ApiError } from "@/lib/api";
import { env } from "@/lib/env";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { useForm } from "@/lib/useForm";
import { required } from "@/lib/validation";
import { DEMO_PASSWORD } from "@/mocks/accounts";
import { useLogin } from "../hooks/useAuth";
import { AuthLayout } from "./AuthLayout";

interface LoginValues {
  username: string;
  password: string;
}

const INITIAL: LoginValues = { username: "", password: "" };
const validate = (v: LoginValues) => {
  const errors: Partial<Record<keyof LoginValues, "required">> = {};
  if (required(v.username)) errors.username = "required";
  if (required(v.password)) errors.password = "required";
  return errors;
};

/** Only allow redirects to our own paths (blocks "open redirect" tricks). */
function safeNext(next: string | null, fallback: string): string {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : fallback;
}

export function LoginPage() {
  const { t } = useI18n();
  const to = useRoutePath();
  const dash = useDashPath();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const toast = useToast();
  const login = useLogin();
  const form = useForm({ initial: INITIAL, validate });
  useDocumentTitle(t.auth.login.title, t.meta.siteName);

  const onValid = (values: LoginValues) =>
    login.mutate(values, {
      onSuccess: ({ user }) => {
        toast.show({ tone: "success", title: interpolate(t.auth.login.welcome, { name: user.first_name || user.username }) });
        navigate(safeNext(params.get("next"), dash(ROLE_HOME[user.role])), { replace: true });
      },
    });

  const serverError = login.error instanceof ApiError ? login.error : null;
  const errorText =
    serverError?.code === "throttled"
      ? t.auth.login.throttled
      : serverError?.code === "network_error"
        ? t.errors.network
        : serverError
          ? t.auth.login.invalid
          : null;
  const fieldError = (field: keyof LoginValues) => (form.errors[field] ? t.validation.required : undefined);

  return (
    <AuthLayout title={t.auth.login.title} lead={t.auth.login.lead}>
      <form onSubmit={form.handleSubmit(onValid)} noValidate className="flex flex-col gap-5">
        {errorText && <Alert tone="danger">{errorText}</Alert>}
        <TextField
          label={t.auth.login.username}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          dir="ltr"
          required
          value={form.values.username}
          onChange={(event) => form.setValue("username", event.target.value)}
          onBlur={() => form.touch("username")}
          error={fieldError("username")}
        />
        <PasswordField
          label={t.auth.login.password}
          autoComplete="current-password"
          required
          value={form.values.password}
          onChange={(event) => form.setValue("password", event.target.value)}
          onBlur={() => form.touch("password")}
          error={fieldError("password")}
        />
        <div className="-mt-2 text-end">
          <Link to={to("forgotPassword")} className="text-sm font-semibold text-brand hover:text-brand-deep">
            {t.auth.login.forgot}
          </Link>
        </div>
        <Button type="submit" fullWidth size="lg" loading={login.isPending}>
          {login.isPending ? t.auth.login.submitting : t.auth.login.submit}
        </Button>
        <p className="text-center text-sm text-muted">
          {t.auth.login.noAccount}{" "}
          <Link to={to("donorSignup")} className="font-semibold text-brand hover:text-brand-deep">
            {t.auth.login.signup}
          </Link>
        </p>
        {(env.useMocks || import.meta.env.DEV) && (
          <Alert tone="info" title={t.auth.login.demoTitle}>
            {interpolate(t.auth.login.demoText, { password: DEMO_PASSWORD })}
          </Alert>
        )}
      </form>
    </AuthLayout>
  );
}
