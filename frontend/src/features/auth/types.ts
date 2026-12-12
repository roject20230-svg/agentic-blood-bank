/** Auth contract, matching the Django endpoints built in Phase 1 (apps/accounts). */
import type { Lang } from "@/i18n";

export type Role = "admin" | "staff" | "lab" | "requester" | "donor";

/** Same fields as MeSerializer. */
export interface SessionUser {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  role: Role;
  preferred_language: Lang;
}

/** POST /api/auth/login/ response. */
export interface LoginResponse {
  access: string;
  refresh: string;
  user: SessionUser;
}

/**
 * The three separate login tabs (FR-02): donors never share one with the team.
 * - donor: donors; - staff: blood bank staff, lab and admin; - hospital: hospital requesters.
 */
export type Portal = "donor" | "staff" | "hospital";

/** The only portal an account may log in through (the API enforces the same rule). */
export const portalOf = (role: Role): Portal =>
  role === "donor" ? "donor" : role === "requester" ? "hospital" : "staff";
