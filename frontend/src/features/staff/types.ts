/** Staff dashboard contracts: same shapes as the backend serializers (Phase 4). */
import type { BloodGroup, BloodStatus } from "@/design-system";
import type { Localized } from "@/i18n";

export type Component = "whole" | "rbc" | "platelets" | "plasma";
export type Urgency = "critical" | "urgent" | "planned";
export type UnitStatus = "quarantine" | "available" | "reserved" | "issued" | "discarded" | "expired" | "held";
export type RequestStatus = "pending" | "partial" | "reserved" | "issued" | "rejected" | "cancelled";
export type UrgentStage = "received" | "verified" | "matching" | "ready" | "delivered";

export interface StaffToday {
  urgent_to_verify: number;
  requests_open: number;
  requests_due_today: number;
  units_available: number;
  units_quarantine: number;
  units_expiring_3d: number;
  outreach_drafts: number;
  van_reports_new: number;
  donations_today: number;
  visits_today: { unit__code: string; name_en: string; name_ar: string; opens: string; closes: string }[];
  next_requests: {
    code: string;
    blood_group: BloodGroup;
    component: Component;
    units: number;
    urgency: Urgency;
    needed_by: string;
    status: RequestStatus;
    hospital__name_en: string;
    hospital__name_ar: string;
  }[];
}

export interface StockRow {
  blood_group: BloodGroup;
  available: number;
  by_component: Partial<Record<Component, number>>;
  status: BloodStatus;
}

export interface BloodUnit {
  id: number;
  unit_number: string;
  blood_group: BloodGroup;
  component: Component;
  volume_ml: number;
  collected_on: string;
  expires_on: string;
  status: UnitStatus;
  donor_code: string | null;
  request_code: string | null;
  discard_reason: string;
}

export interface DonorRow {
  donor_code: string;
  full_name: string;
  phone: string;
  email: string;
  masked_national_id: string;
  blood_group: BloodGroup | "";
  sex: "male" | "female";
  governorate: string;
  channel: "whatsapp" | "email";
  consent_messages: boolean;
  last_donation: string | null;
  donations_count: number;
  next_eligible_date: string | null;
  created_at: string;
}

export interface Donation {
  id: number;
  donated_on: string;
  place_label: string;
  volume_ml: number;
  unit: BloodUnit | null;
}

export interface DonorDetail extends DonorRow {
  donations: Donation[];
}

export interface RecordedDonation extends Donation {
  unit: BloodUnit;
  donor_code: string;
  donor_name: string;
}

export interface HospitalRequestRow {
  code: string;
  hospital: Localized;
  blood_group: BloodGroup;
  component: Component;
  units: number;
  reserved_count: number;
  urgency: Urgency;
  needed_by: string;
  patient_ref: string;
  notes: string;
  status: RequestStatus;
  reject_reason: string;
  requested_by: string | null;
  source_urgent_code: string | null;
  /** Still waiting: blood group, units… may be corrected. */
  can_edit: boolean;
  issued_at: string | null;
  created_at: string;
}

export interface HospitalRequestDetail extends HospitalRequestRow {
  reserved_units: BloodUnit[];
  suggested_units: BloodUnit[];
}

export interface UrgentStaffRow {
  code: string;
  hospital: Localized;
  ward: string;
  blood_group: BloodGroup;
  component: Component;
  units: number;
  units_ready: number;
  urgency: Urgency;
  needed_by: string;
  patient_ref: string;
  notes: string;
  contact_name: string;
  contact_phone: string;
  stage: UrgentStage;
  rejected: boolean;
  hospital_request_code: string | null;
  created_at: string;
}

export interface MobileUnit {
  id: number;
  code: string;
  plate: string;
  team_leader_en: string;
  team_leader_ar: string;
  registration_valid_until: string;
  is_active: boolean;
  /** Synthetic demo van (shown with the demo badge). */
  is_demo: boolean;
  governorate: string;
  upcoming_visits: number;
}

export interface UnitVisit {
  id: number;
  unit: string;
  date: string;
  opens: string;
  closes: string;
  name_en: string;
  name_ar: string;
  address_en: string;
  address_ar: string;
  governorate: string;
  latitude: string;
  longitude: string;
}

export type VanReportStatus = "new" | "reviewed" | "dismissed";

export interface VanReport {
  id: number;
  reference: string;
  reported_code: string;
  location: string;
  details: string;
  phone: string;
  status: VanReportStatus;
  staff_note: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export type CampaignStatus = "draft" | "approved" | "rejected";

export interface Campaign {
  id: number;
  kind: "shortage" | "urgent_alert";
  status: CampaignStatus;
  blood_group: BloodGroup;
  reason: Localized;
  message: Localized;
  proposed_by: "rules" | "staff" | "ai_agent";
  /** Approved and sent by the AI agent itself (critical shortage, autonomy on). */
  auto_sent?: boolean;
  recipient_count: number;
  urgent_code: string | null;
  decided_by: string | null;
  decided_at: string | null;
  reject_reason: string;
  created_at: string;
}

export interface CampaignDetail extends Campaign {
  recipients: { donor_code: string; first_name: string; blood_group: BloodGroup; governorate: string; channel: string }[];
}
