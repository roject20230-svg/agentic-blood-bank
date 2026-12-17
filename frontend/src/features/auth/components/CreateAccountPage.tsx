/**
 * S-04e Create an account: one entry for everyone (the header's "Create account").
 * - Donor: instant online sign-up (S-03).
 * - Medical team / hospital: a REQUEST (S-04d, FR-02b), confirmed with the workplace by phone
 *   before any account exists. Nobody gets a team account by signing up.
 */
import { Link } from "react-router-dom";
import { useRoutePath } from "@/app/paths";
import { Badge, Icon, type IconName } from "@/design-system";
import { useI18n } from "@/i18n";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { AuthLayout } from "./AuthLayout";
import { AuthModeSwitch } from "./AuthModeSwitch";

export function CreateAccountPage() {
  const { t } = useI18n();
  const c = t.auth.create;
  const to = useRoutePath();
  useDocumentTitle(c.title, t.meta.siteName);

  const options: { href: string; icon: IconName; title: string; text: string; instant: boolean }[] = [
    { href: to("donorSignup"), icon: "heart", title: c.donor.title, text: c.donor.text, instant: true },
    { href: `${to("teamAccess")}?role=staff`, icon: "shield-check", title: c.staff.title, text: c.staff.text, instant: false },
    { href: `${to("teamAccess")}?role=requester`, icon: "hospital", title: c.hospital.title, text: c.hospital.text, instant: false },
  ];

  return (
    <AuthLayout title={c.title} lead={c.lead} top={<AuthModeSwitch current="signup" />}>
      <ul className="flex flex-col gap-3">
        {options.map((o) => (
          <li key={o.href}>
            <Link
              to={o.href}
              className="group flex items-start gap-4 rounded-lg border-2 border-border bg-surface p-4 transition-colors hover:border-brand hover:bg-brand-soft focus-visible:border-brand"
            >
              <span className="flex size-11 shrink-0 items-center justify-center rounded-md bg-brand-soft text-brand">
                <Icon name={o.icon} size={22} />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-ink">{o.title}</span>
                  <Badge tone={o.instant ? "success" : "warning"}>{o.instant ? c.instant : c.approval}</Badge>
                </span>
                <span className="text-sm text-muted">{o.text}</span>
              </span>
              <Icon name="arrow-right" size={20} className="mt-3 shrink-0 text-muted group-hover:text-brand" />
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-6 text-center text-sm text-muted">
        {c.haveAccount}{" "}
        <Link to={to("login")} className="font-semibold text-brand hover:text-brand-deep">
          {c.login}
        </Link>
      </p>
    </AuthLayout>
  );
}
