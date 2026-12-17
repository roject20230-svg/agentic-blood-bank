/**
 * Header buttons, which depend on the session: guests see "Log in" +
 * "Create account"; logged-in users see a link to their dashboard + "Log out".
 */
import { ROLE_HOME, useDashPath } from "@/app/dashboard/paths";
import { useRoutePath } from "@/app/paths";
import { Button, ButtonLink, useToast } from "@/design-system";
import { useLogout } from "@/features/auth/hooks/useAuth";
import { PORTAL_ROUTE, readLastPortal } from "@/features/auth/lastPortal";
import { useSessionUser } from "@/features/auth/session";
import { interpolate, useI18n } from "@/i18n";

interface HeaderActionsProps {
  /** Stacked full-width buttons for the mobile menu. */
  stacked?: boolean;
}

export function HeaderActions({ stacked = false }: HeaderActionsProps) {
  const { t } = useI18n();
  const to = useRoutePath();
  const dash = useDashPath();
  const toast = useToast();
  const user = useSessionUser();
  const logout = useLogout();
  const size = stacked ? "md" : "sm";

  if (user) {
    return (
      <>
        <ButtonLink to={dash(ROLE_HOME[user.role])} size={size} fullWidth={stacked} leadingIcon="user">
          {interpolate(t.nav.greeting, { name: user.first_name || user.username })}
        </ButtonLink>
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

  // One "Log in" (opens the login tab this browser used last; the page has all three tabs)
  // and one "Create account" (donor sign-up, or a team/hospital account request).
  const loginHref = to(PORTAL_ROUTE[readLastPortal()]);
  return (
    <>
      <ButtonLink to={loginHref} variant={stacked ? "outline" : "ghost"} size={size} fullWidth={stacked}>
        {t.nav.login}
      </ButtonLink>
      <ButtonLink to={to("createAccount")} size={size} fullWidth={stacked}>
        {t.nav.createAccount}
      </ButtonLink>
    </>
  );
}
