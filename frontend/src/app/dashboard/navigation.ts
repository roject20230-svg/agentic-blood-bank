/** Sidebar items per role. Admins also see the staff tools (the backend lets them act as staff). */
import type { IconName } from "@/design-system";
import type { Role } from "@/features/auth/types";
import type { Dictionary } from "@/i18n";
import { ADMIN_PATHS, DONOR_PATHS, HOSPITAL_PATHS, LAB_PATHS, ROLE_HOME, SHARED_PATHS, STAFF_PATHS } from "./paths";

export interface NavEntry {
  path: string;
  label: string;
  icon: IconName;
  /** Exact match only (role homes). */
  end?: boolean;
}

export function navigationFor(role: Role, t: Dictionary): NavEntry[] {
  const s = t.dashboard.sections;
  const staff: NavEntry[] = [
    { path: STAFF_PATHS.today, label: s.today, icon: "clock", end: true },
    { path: STAFF_PATHS.donors, label: s.donors, icon: "user" },
    { path: STAFF_PATHS.record, label: s.recordDonation, icon: "drop" },
    { path: STAFF_PATHS.inventory, label: s.inventory, icon: "shield-check" },
    { path: STAFF_PATHS.requests, label: s.requests, icon: "hospital" },
    { path: STAFF_PATHS.urgent, label: s.urgent, icon: "alert-triangle" },
    { path: STAFF_PATHS.mobile, label: s.mobileUnits, icon: "truck" },
    { path: STAFF_PATHS.outreach, label: s.outreach, icon: "mail" },
    { path: STAFF_PATHS.agents, label: s.agents, icon: "activity" },
  ];
  const shared: NavEntry[] = [{ path: SHARED_PATHS.notifications, label: s.notifications, icon: "info" }];
  switch (role) {
    case "staff":
      return [...staff, ...shared];
    case "requester":
      return [
        { path: HOSPITAL_PATHS.requests, label: t.hospital.nav.requests, icon: "hospital", end: true },
        { path: HOSPITAL_PATHS.newRequest, label: t.hospital.nav.newRequest, icon: "plus" },
        { path: HOSPITAL_PATHS.urgent, label: t.hospital.nav.urgent, icon: "alert-triangle" },
        ...shared,
      ];
    case "lab":
      return [
        { path: LAB_PATHS.queue, label: t.lab.nav.queue, icon: "activity", end: true },
        { path: LAB_PATHS.results, label: t.lab.nav.results, icon: "check-circle" },
        ...shared,
      ];
    case "donor":
      return [
        { path: DONOR_PATHS.home, label: t.donorPortal.nav.home, icon: "heart", end: true },
        { path: DONOR_PATHS.history, label: t.donorPortal.nav.history, icon: "calendar" },
        { path: DONOR_PATHS.booking, label: t.donorSelf.nav.booking, icon: "calendar" },
        { path: DONOR_PATHS.preferences, label: t.donorPortal.nav.preferences, icon: "mail" },
        { path: DONOR_PATHS.privacy, label: t.donorSelf.nav.privacy, icon: "shield-check" },
        ...shared,
      ];
    case "admin":
      return [
        { path: ADMIN_PATHS.overview, label: t.admin.nav.overview, icon: "globe", end: true },
        { path: ADMIN_PATHS.forecasts, label: t.admin.nav.forecasts, icon: "activity" },
        { path: ADMIN_PATHS.reports, label: t.admin.nav.reports, icon: "calendar" },
        { path: ADMIN_PATHS.users, label: t.admin.nav.users, icon: "user" },
        { path: ADMIN_PATHS.accessRequests, label: t.teamAccess.admin.nav, icon: "shield-check" },
        { path: ADMIN_PATHS.hospitals, label: t.admin.hospitals.nav, icon: "hospital" },
        { path: ADMIN_PATHS.settings, label: t.admin.nav.settings, icon: "scale" },
        { path: ADMIN_PATHS.audit, label: t.admin.nav.audit, icon: "shield-check" },
        { path: ADMIN_PATHS.messages, label: t.admin.nav.messages, icon: "mail" },
        // Admins may also use the staff and lab tools (the API allows it).
        ...staff,
        { path: LAB_PATHS.queue, label: t.admin.nav.lab, icon: "drop" },
        ...shared,
      ];
    default:
      return [{ path: ROLE_HOME[role], label: s.home, icon: "heart", end: true }, ...shared];
  }
}
