/** /dashboard → the logged-in user's role home. */
import { Navigate } from "react-router-dom";
import { useSessionUser } from "@/features/auth/session";
import { ROLE_HOME, useDashPath } from "./paths";

export function DashboardHome() {
  const user = useSessionUser();
  const dash = useDashPath();
  return user ? <Navigate to={dash(ROLE_HOME[user.role])} replace /> : null;
}
