/**
 * Header buttons, which depend on the session: guests see "Log in" +
 * "Become a donor"; logged-in users see a greeting + "Log out".
 * (Role dashboards arrive in Phase 4; the greeting will link there.)
 */
import { useRoutePath } from "@/app/paths";
import { Button, ButtonLink, useToast } from "@/design-system";
import { useLogout } from "@/features/auth/hooks/useAuth";
import { useSessionUser } from "@/features/auth/session";
import { interpolate, useI18n } from "@/i18n";

interface HeaderActionsProps {
  /** Stacked full-width buttons for the mobile menu. */
  stacked?: boolean;
}

export function HeaderActions({ stacked = false }: HeaderActionsProps) {
  const { t } = useI18n();
  const to = useRoutePath();
  const toast = useToast();
  const user = useSessionUser();
  const logout = useLogout();
  const size = stacked ? "md" : "sm";

  if (user) {
    return (
      <>
        <span className="text-sm font-semibold text-ink">{interpolate(t.nav.greeting, { name: user.first_name || user.username })}</span>
        <Button
          variant="outline"
          size={size}
          fullWidth={stacked}
          leadingIcon="log-out"
          loading={logout.isPending}
          onClick={() => logout.mutate(undefined, { onSettled: () => toast.show({ tone: "info", title: t.auth.logout.done }) })}
        >
          {t.nav.logout}
        </Button>
      </>
    );
  }

  return stacked ? (
    <>
      <ButtonLink to={to("donorSignup")} fullWidth>
        {t.nav.becomeDonor}
      </ButtonLink>
      <ButtonLink to={to("login")} variant="outline" fullWidth>
        {t.nav.login}
      </ButtonLink>
    </>
  ) : (
    <>
      <ButtonLink to={to("login")} variant="ghost" size="sm">
        {t.nav.login}
      </ButtonLink>
      <ButtonLink to={to("donorSignup")} size="sm">
        {t.nav.becomeDonor}
      </ButtonLink>
    </>
  );
}
