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
