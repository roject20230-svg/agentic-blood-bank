/**
 * S-04 Log in, as three separate tabs (FR-02):
 * - /{lang}/login: donors (their donations, alerts, certificates);
 * - /{lang}/staff/login: the medical team (blood bank staff, lab, admin);
 * - /{lang}/hospital/login: hospital requesters (S-20…S-23).
 * The API refuses an account on another tab with the same neutral error as a
 * wrong password. Username + password, inline validation, clear server errors
 * (wrong password, too many attempts, offline). On success: welcome toast and
 * redirect to `?next=` (same-site paths only) or the user's role dashboard.
 */
import { Link, NavLink, useNavigate, useSearchParams } from "react-router-dom";
import { ROLE_HOME, useDashPath } from "@/app/dashboard/paths";
import { useRoutePath } from "@/app/paths";
import { Alert, Button, Icon, PasswordField, TextField, useToast } from "@/design-system";
import { interpolate, useI18n } from "@/i18n";
import { ApiError } from "@/lib/api";
import { env } from "@/lib/env";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { useForm } from "@/lib/useForm";
import { required } from "@/lib/validation";
import { DEMO_PASSWORD } from "@/mocks/accounts";
import { useLogin } from "../hooks/useAuth";
import type { Portal } from "../types";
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

/** Each tab's page. */
const PORTAL_PAGE = { donor: "login", staff: "staffLogin", hospital: "hospitalLogin" } as const;

/** The three login tabs as one clear choice at the top of each. */
function PortalSwitch({ current }: { current: Portal }) {
  const { t } = useI18n();
  const to = useRoutePath();
  const tab = (portal: Portal, label: string, icon: "heart" | "shield-check" | "hospital") => (
    <NavLink
      to={to(PORTAL_PAGE[portal])}
      aria-current={portal === current ? "page" : undefined}
      className={
        portal === current
          ? "flex flex-1 items-center justify-center gap-2 rounded-md bg-surface px-3 py-2 text-sm font-bold text-brand-deep shadow-sm"
          : "flex flex-1 items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-semibold text-muted hover:text-brand"
      }
    >
      <Icon name={icon} size={16} />
      {label}
    </NavLink>
  );
  return (
    <nav aria-label={t.auth.portals.choose} className="mb-6 flex gap-1 rounded-lg bg-page p-1">
      {tab("donor", t.auth.portals.donor, "heart")}
      {tab("staff", t.auth.portals.staff, "shield-check")}
      {tab("hospital", t.auth.portals.hospital, "hospital")}
    </nav>
  );
}

/** The medical team login page (/{lang}/staff/login). */
export function StaffLoginPage() {
  return <LoginPage portal="staff" />;
}

/** The hospital login page (/{lang}/hospital/login). */
export function HospitalLoginPage() {
  return <LoginPage portal="hospital" />;
}

export function LoginPage({ portal = "donor" }: { portal?: Portal }) {
  const { t } = useI18n();
  /** The two team tabs (medical team, hospital) share the team look and texts. */
  const team = portal === "donor" ? null : portal === "hospital" ? t.auth.hospitalLogin : t.auth.staffLogin;
  const to = useRoutePath();
  const dash = useDashPath();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const toast = useToast();
  const login = useLogin();
  const form = useForm({ initial: INITIAL, validate });
  const title = team ? team.title : t.auth.login.title;
  useDocumentTitle(title, t.meta.siteName);

  const onValid = (values: LoginValues) =>
    login.mutate({ ...values, portal }, {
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
          ? (team ?? t.auth.login).invalid
          : null;
  const fieldError = (field: keyof LoginValues) => (form.errors[field] ? t.validation.required : undefined);

  return (
    <AuthLayout
      portal={portal}
      title={title}
      lead={team ? team.lead : t.auth.login.lead}
      top={<PortalSwitch current={portal} />}
    >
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
        {team ? (
          <>
            <p className="text-center text-sm text-muted">
              {team.noAccount}{" "}
              <Link to={to("teamAccess")} className="font-semibold text-brand hover:text-brand-deep">
                {t.teamAccess.request.link}
              </Link>
            </p>
            <p className="text-center text-xs text-muted">
              {t.auth.staffLogin.donorLink}{" "}
              <Link to={to("login")} className="font-semibold text-brand hover:text-brand-deep">
                {t.auth.staffLogin.donorCta}
              </Link>
            </p>
          </>
        ) : (
          <>
            <p className="text-center text-sm text-muted">
              {t.auth.login.noAccount}{" "}
              <Link to={to("donorSignup")} className="font-semibold text-brand hover:text-brand-deep">
                {t.auth.login.signup}
              </Link>
            </p>
            {/* The staff login, in small text under the donor form. */}
            <p className="text-center text-xs text-muted">
              {t.auth.login.staffLink}{" "}
              <Link to={to("staffLogin")} className="font-semibold text-brand hover:text-brand-deep">
                {t.auth.login.staffCta}
              </Link>
            </p>
          </>
        )}
        {(env.useMocks || import.meta.env.DEV) && (
          <Alert tone="info" title={t.auth.login.demoTitle}>
            {interpolate(t.auth.login.demoText, { password: DEMO_PASSWORD })}
          </Alert>
        )}
      </form>
    </AuthLayout>
  );
}
