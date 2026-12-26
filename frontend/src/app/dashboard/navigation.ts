/**
 * Sidebar items per role, in groups. Only the admin has several (named) groups; the others
 * have one short list. Admins also see the staff tools (the backend lets them act as staff).
 */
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

export interface NavGroup {
  id: string;
  /** Shown as a collapsible heading; omitted for a single list. */
  label?: string;
  items: NavEntry[];
}

const single = (items: NavEntry[]): NavGroup[] => [{ id: "main", items }];

export function navigationFor(role: Role, t: Dictionary): NavGroup[] {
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
    { path: STAFF_PATHS.agents, label: s.agents, icon: "sparkle" },
  ];
  const shared: NavEntry[] = [{ path: SHARED_PATHS.notifications, label: s.notifications, icon: "bell" }];
  switch (role) {
    case "staff":
      return single([...staff, ...shared]);
    case "requester":
      return single([
        { path: HOSPITAL_PATHS.requests, label: t.hospital.nav.requests, icon: "hospital", end: true },
        { path: HOSPITAL_PATHS.newRequest, label: t.hospital.nav.newRequest, icon: "plus" },
        { path: HOSPITAL_PATHS.urgent, label: t.hospital.nav.urgent, icon: "alert-triangle" },
        ...shared,
      ]);
    case "lab":
      return single([
        { path: LAB_PATHS.queue, label: t.lab.nav.queue, icon: "activity", end: true },
        { path: LAB_PATHS.results, label: t.lab.nav.results, icon: "check-circle" },
        ...shared,
      ]);
    case "donor":
      return single([
        { path: DONOR_PATHS.home, label: t.donorPortal.nav.home, icon: "heart", end: true },
        { path: DONOR_PATHS.history, label: t.donorPortal.nav.history, icon: "calendar" },
        { path: DONOR_PATHS.booking, label: t.donorSelf.nav.booking, icon: "calendar" },
        { path: DONOR_PATHS.preferences, label: t.donorPortal.nav.preferences, icon: "mail" },
        { path: DONOR_PATHS.privacy, label: t.donorSelf.nav.privacy, icon: "shield-check" },
        ...shared,
      ]);
    case "admin": {
      const g = t.guide.navGroups;
      const agents = staff.filter((item) => item.path === STAFF_PATHS.agents);
      const tools = staff.filter((item) => item.path !== STAFF_PATHS.agents);
      return [
        {
          id: "follow",
          label: g.follow,
          items: [
            { path: ADMIN_PATHS.overview, label: t.admin.nav.overview, icon: "globe", end: true },
            ...agents,
            { path: ADMIN_PATHS.demo, label: t.guide.demo.nav, icon: "play" },
            { path: ADMIN_PATHS.forecasts, label: t.admin.nav.forecasts, icon: "trend" },
            { path: ADMIN_PATHS.reports, label: t.admin.nav.reports, icon: "chart" },
            ...shared,
          ],
        },
        {
          // Admins may also use the staff and lab tools (the API allows it).
          id: "bank",
          label: g.bank,
          items: [...tools, { path: LAB_PATHS.queue, label: t.admin.nav.lab, icon: "activity" }],
        },
        {
          id: "people",
          label: g.people,
          items: [
            { path: ADMIN_PATHS.users, label: t.admin.nav.users, icon: "users" },
            { path: ADMIN_PATHS.accessRequests, label: t.teamAccess.admin.nav, icon: "shield-check" },
            { path: ADMIN_PATHS.hospitals, label: t.admin.hospitals.nav, icon: "hospital" },
          ],
        },
        {
          id: "system",
          label: g.system,
          items: [
            { path: ADMIN_PATHS.settings, label: t.admin.nav.settings, icon: "settings" },
            { path: ADMIN_PATHS.audit, label: t.admin.nav.audit, icon: "list" },
            { path: ADMIN_PATHS.whatsapp, label: t.admin.nav.whatsapp, icon: "qr-code" },
            { path: ADMIN_PATHS.messages, label: t.admin.nav.messages, icon: "chat" },
          ],
        },
      ];
    }
    default:
      return single([{ path: ROLE_HOME[role], label: s.home, icon: "heart", end: true }, ...shared]);
  }
}
