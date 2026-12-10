/**
 * Route guard for dashboards.
 * - Not logged in → the right login page (staff areas → staff login, else donor login),
 *   coming back here afterwards (?next=).
 * - Logged in with another role → 403 page (inside the dashboard frame).
 */
import type { ReactNode } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useRoutePath } from "@/app/paths";
import type { Role } from "@/features/auth/types";
import { useSessionUser } from "@/features/auth/session";
import { ForbiddenPage } from "./ForbiddenPage";

/** Dashboard sections that only staff accounts can open (blood bank, admin, lab, hospitals). */
const STAFF_SECTION = /\/dashboard\/(staff|admin|lab|hospital)(\/|$)/;

interface RequireRoleProps {
  roles?: readonly Role[];
  children?: ReactNode;
}

export function RequireRole({ roles, children }: RequireRoleProps) {
  const user = useSessionUser();
  const location = useLocation();
  const to = useRoutePath();
  if (!user) {
    const next = encodeURIComponent(`${location.pathname}${location.search}`);
    // A screen donors cannot open sends people to the staff login page (FR-02: two separate logins).
    // The outer dashboard guard has no roles, so it reads the section from the URL instead.
    const staffArea = roles ? !roles.includes("donor") : STAFF_SECTION.test(location.pathname);
    const page = staffArea ? "staffLogin" : "login";
    return <Navigate to={`${to(page)}?next=${next}`} replace />;
  }
  if (roles && !roles.includes(user.role)) return <ForbiddenPage />;
  return children ?? <Outlet />;
}
