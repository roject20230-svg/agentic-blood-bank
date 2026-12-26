/**
 * Dashboard URLs (inside /en or /ar) and each role's home.
 * Login sends every user to their role home (admin → /dashboard/admin …).
 */
import { useCallback } from "react";
import type { Role } from "@/features/auth/types";
import { useI18n } from "@/i18n";

export const ROLE_HOME: Record<Role, string> = {
  admin: "dashboard/admin",
  staff: "dashboard/staff",
  lab: "dashboard/lab",
  requester: "dashboard/hospital",
  donor: "dashboard/donor",
};

/** Staff screens S-30 … S-38. */
export const STAFF_PATHS = {
  today: "dashboard/staff",
  donors: "dashboard/staff/donors",
  newDonor: "dashboard/staff/donors/new",
  record: "dashboard/staff/donations/new",
  inventory: "dashboard/staff/inventory",
  requests: "dashboard/staff/requests",
  urgent: "dashboard/staff/urgent",
  mobile: "dashboard/staff/mobile-units",
  outreach: "dashboard/staff/outreach",
  agents: "dashboard/staff/agents",
} as const;

/** Hospital requester screens S-20 … S-23. */
export const HOSPITAL_PATHS = {
  requests: "dashboard/hospital",
  newRequest: "dashboard/hospital/requests/new",
  urgent: "dashboard/hospital/urgent",
} as const;

/** S-22 detail of one of the hospital's requests. */
export const hospitalRequestPath = (code: string) => `dashboard/hospital/requests/${encodeURIComponent(code)}`;

export const SHARED_PATHS = {
  notifications: "dashboard/notifications",
  profile: "dashboard/profile",
} as const;

/** `/<lang>/<path>` for the current language; accepts an optional query string. */
export function useDashPath(): (path: string) => string {
  const { lang } = useI18n();
  return useCallback((path: string) => `/${lang}/${path.replace(/^\//, "")}`, [lang]);
}

/** The label page of a unit (S-33). */
export const unitLabelPath = (unitNumber: string) => `dashboard/staff/units/${encodeURIComponent(unitNumber)}/label`;

/** Donor screens S-10 … S-12. */
export const DONOR_PATHS = {
  home: "dashboard/donor",
  history: "dashboard/donor/donations",
  preferences: "dashboard/donor/preferences",
  booking: "dashboard/donor/booking",
  privacy: "dashboard/donor/privacy",
} as const;

/** Printable certificate of one of the donor's donations (S-11). */
export const donorCertificatePath = (id: number) => `dashboard/donor/donations/${id}/certificate`;

/** Lab screens S-40, S-41. */
export const LAB_PATHS = {
  queue: "dashboard/lab",
  results: "dashboard/lab/results",
} as const;

/** S-41 result form of one unit. */
export const labUnitPath = (unitNumber: string) => `dashboard/lab/units/${encodeURIComponent(unitNumber)}`;

/** Admin screens S-50 … S-56. */
export const ADMIN_PATHS = {
  overview: "dashboard/admin",
  forecasts: "dashboard/admin/forecasts",
  reports: "dashboard/admin/reports",
  users: "dashboard/admin/users",
  accessRequests: "dashboard/admin/access-requests",
  settings: "dashboard/admin/settings",
  hospitals: "dashboard/admin/hospitals",
  audit: "dashboard/admin/audit-log",
  whatsapp: "dashboard/admin/whatsapp",
  messages: "dashboard/admin/messages",
  demo: "dashboard/admin/demo",
} as const;
