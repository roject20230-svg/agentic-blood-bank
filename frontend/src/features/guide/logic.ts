/**
 * "What needs you now": pure functions that turn numbers each home screen already loads into
 * at most three tasks, most urgent first. No extra API calls, easy to test.
 */
import { ADMIN_PATHS, DONOR_PATHS, HOSPITAL_PATHS, LAB_PATHS, STAFF_PATHS } from "@/app/dashboard/paths";
import type { IconName } from "@/design-system";
import type { AdminKpis } from "@/features/admin/types";
import type { DonorHome } from "@/features/donor-portal/types";
import type { HospitalSummary } from "@/features/hospital/types";
import type { LabSummary } from "@/features/lab/types";
import type { StaffToday } from "@/features/staff/types";
import { interpolate, type Dictionary } from "@/i18n";

export const MAX_STEPS = 3;

export interface NextStep {
  key: string;
  icon: IconName;
  tone: "danger" | "warning" | "success" | "info";
  title: string;
  text: string;
  action: string;
  /** Dashboard path (without language). */
  to: string;
}

type Copy = { title: string; text: string; action: string };
type Fmt = (n: number) => string;
type Candidate = Omit<NextStep, "title" | "text" | "action"> & { when: boolean; copy: Copy; vars?: Record<string, string> };

function pick(candidates: Candidate[]): NextStep[] {
  return candidates
    .filter((c) => c.when)
    .slice(0, MAX_STEPS)
    .map(({ when: _when, copy, vars, ...rest }) => ({
      ...rest,
      title: interpolate(copy.title, vars ?? {}),
      text: copy.text,
      action: copy.action,
    }));
}

export function staffSteps(d: StaffToday, t: Dictionary, n: Fmt): NextStep[] {
  const s = t.guide.next.staff;
  return pick([
    { key: "urgent", when: d.urgent_to_verify > 0, icon: "alert-triangle", tone: "danger", copy: s.urgent, vars: { count: n(d.urgent_to_verify) }, to: STAFF_PATHS.urgent },
    { key: "due", when: d.requests_due_today > 0, icon: "hospital", tone: "danger", copy: s.due, vars: { count: n(d.requests_due_today) }, to: STAFF_PATHS.requests },
    { key: "expiring", when: d.units_expiring_3d > 0, icon: "clock", tone: "warning", copy: s.expiring, vars: { count: n(d.units_expiring_3d) }, to: `${STAFF_PATHS.inventory}?expiring_within=3` },
    { key: "outreach", when: d.outreach_drafts > 0, icon: "mail", tone: "warning", copy: s.outreach, vars: { count: n(d.outreach_drafts) }, to: STAFF_PATHS.outreach },
    { key: "vans", when: d.van_reports_new > 0, icon: "truck", tone: "warning", copy: s.vans, vars: { count: n(d.van_reports_new) }, to: `${STAFF_PATHS.mobile}?tab=reports` },
  ]);
}

export function adminSteps(k: AdminKpis, accessRequests: number, t: Dictionary, n: Fmt): NextStep[] {
  const s = t.guide.next.admin;
  const critical = k.stock.filter((r) => r.status === "critical").map((r) => `\u2066${r.blood_group.replace("-", "−")}\u2069`);
  return pick([
    { key: "critical", when: critical.length > 0, icon: "drop", tone: "danger", copy: s.critical, vars: { groups: critical.join(" · ") }, to: STAFF_PATHS.agents },
    { key: "access", when: accessRequests > 0, icon: "shield-check", tone: "warning", copy: s.access, vars: { count: n(accessRequests) }, to: ADMIN_PATHS.accessRequests },
    { key: "donors", when: k.pending_donors > 0, icon: "user", tone: "warning", copy: s.donors, vars: { count: n(k.pending_donors) }, to: `${ADMIN_PATHS.users}?tab=pending` },
    { key: "expiring", when: k.expiring_count > 0, icon: "clock", tone: "warning", copy: s.expiring, vars: { count: n(k.expiring_count) }, to: `${STAFF_PATHS.inventory}?expiring_within=3` },
  ]);
}

/** The lab starts with the first unit of its queue (the group most in need). */
export function labSteps(k: LabSummary, firstUnitPath: string | null, t: Dictionary, n: Fmt): NextStep[] {
  const late = k.oldest_waiting_days > 2;
  return pick([
    { key: "waiting", when: k.waiting > 0, icon: "activity", tone: late ? "danger" : "warning", copy: t.guide.next.lab.waiting, vars: { count: n(k.waiting) }, to: firstUnitPath ?? LAB_PATHS.queue },
  ]);
}

export function hospitalSteps(k: HospitalSummary, t: Dictionary, n: Fmt): NextStep[] {
  const s = t.guide.next.hospital;
  return pick([
    { key: "urgent", when: k.urgent_to_confirm > 0, icon: "alert-triangle", tone: "danger", copy: s.urgent, vars: { count: n(k.urgent_to_confirm) }, to: HOSPITAL_PATHS.urgent },
    { key: "pending", when: k.pending > 0, icon: "clock", tone: "info", copy: s.pending, vars: { count: n(k.pending) }, to: `${HOSPITAL_PATHS.requests}?status=pending` },
  ]);
}

/** `bookedOn`: the date of the donor's next booking, already formatted, or null. */
export function donorSteps(d: DonorHome, bookedOn: string | null, t: Dictionary): NextStep[] {
  const s = t.guide.next.donor;
  const canBook = d.eligible && !bookedOn;
  const need = d.alerts[0];
  return pick([
    { key: "booked", when: bookedOn !== null, icon: "calendar", tone: "success", copy: s.booked, vars: { date: bookedOn ?? "" }, to: DONOR_PATHS.booking },
    { key: "needed", when: canBook && need !== undefined, icon: "drop", tone: "danger", copy: s.needed, vars: { group: need ? `\u2066${need.blood_group.replace("-", "−")}\u2069` : "" }, to: DONOR_PATHS.booking },
    { key: "book", when: canBook && need === undefined, icon: "calendar", tone: "success", copy: s.book, to: DONOR_PATHS.booking },
    { key: "alerts", when: !d.alerts_active, icon: "bell", tone: "info", copy: s.alerts, to: DONOR_PATHS.preferences },
  ]);
}
