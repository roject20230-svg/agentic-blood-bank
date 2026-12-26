/** Hospital portal contracts (S-20 … S-23): same shapes as backend/apps/blood_requests/serializers.py. */
import type { BloodGroup } from "@/design-system";
import type { Localized } from "@/i18n";
import type { Component, RequestStatus, UnitStatus, UrgentStage, Urgency } from "@/features/staff/types";

export type { Component, RequestStatus, UrgentStage, Urgency };

export interface HospitalSummary {
  hospital: Localized;
  open: number;
  pending: number;
  issued_this_month: number;
  urgent_to_confirm: number;
}

export interface OwnRequest {
  code: string;
  blood_group: BloodGroup;
  component: Component;
  units: number;
  reserved_count: number;
  issued_count: number;
  urgency: Urgency;
  needed_by: string;
  patient_ref: string;
  status: RequestStatus;
  reject_reason: string;
  from_urgent: string | null;
  issued_at: string | null;
  created_at: string;
}

export type TimelineEvent = "created" | "reserved" | "released" | "issued" | "rejected" | "cancelled" | "edited";

export interface OwnRequestDetail extends OwnRequest {
  units_list: { unit_number: string; blood_group: BloodGroup; component: Component; expires_on: string; status: UnitStatus }[];
  timeline: { event: TimelineEvent; at: string }[];
  can_cancel: boolean;
  can_edit: boolean;
}

export interface NewRequestInput {
  blood_group: BloodGroup;
  component: Component;
  units: number;
  urgency: Urgency;
  patient_ref: string;
}

export interface HospitalUrgent {
  code: string;
  ward: string;
  blood_group: BloodGroup;
  component: Component;
  units: number;
  urgency: Urgency;
  needed_by: string;
  patient_ref: string;
  contact_name: string;
  stage: UrgentStage;
  rejected: boolean;
  confirmed: boolean;
  hospital_confirmed_at: string | null;
  created_at: string;
}
