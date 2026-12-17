/** The two big choices on top of every login / create-account page: Log in | Create account. */
import { NavLink } from "react-router-dom";
import { useRoutePath } from "@/app/paths";
import { useI18n } from "@/i18n";
import { PORTAL_ROUTE, readLastPortal } from "../lastPortal";

export function AuthModeSwitch({ current }: { current: "login" | "signup" }) {
  const { t } = useI18n();
  const to = useRoutePath();
  const tab = (mode: "login" | "signup", href: string, label: string) => (
    <NavLink
      to={href}
      aria-current={mode === current ? "page" : undefined}
      className={
        mode === current
          ? "flex-1 border-b-[3px] border-brand pb-3 text-center text-base font-bold text-brand-deep"
          : "flex-1 border-b-[3px] border-transparent pb-3 text-center text-base font-semibold text-muted hover:text-brand"
      }
    >
      {label}
    </NavLink>
  );
  return (
    <nav aria-label={t.auth.mode.choose} className="-mt-2 mb-6 flex border-b border-border">
      {tab("login", to(PORTAL_ROUTE[readLastPortal()]), t.auth.mode.login)}
      {tab("signup", to("createAccount"), t.auth.mode.signup)}
    </nav>
  );
}
