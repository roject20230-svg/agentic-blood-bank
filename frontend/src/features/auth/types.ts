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
 * FR-01b: a team account's password was accepted; now the 6-digit code is needed.
 * "setup" (first time) also carries the secret and the QR link for the authenticator app.
 */
export interface MfaChallenge {
  mfa: "setup" | "required";
  mfa_token: string;
  secret?: string;
  otpauth_url?: string;
}

export type LoginStart = LoginResponse | MfaChallenge;
export const isMfaChallenge = (r: LoginStart): r is MfaChallenge => "mfa" in r;

/**
 * The three separate login tabs (FR-02): donors never share one with the team.
 * - donor: donors; - staff: blood bank staff, lab and admin; - hospital: hospital requesters;
 * - admin: administrators only (they may also use the staff tab).
 */
export type Portal = "donor" | "staff" | "hospital" | "admin";

/** The only portal an account may log in through (the API enforces the same rule). */
export const portalOf = (role: Role): Exclude<Portal, "admin"> =>
  role === "donor" ? "donor" : role === "requester" ? "hospital" : "staff";
