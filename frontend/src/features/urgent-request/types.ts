/**
 * Urgent blood request contract (S-08 form, S-09 live status; FR-45 submit,
 * FR-46 staff verification before any alert, FR-47 tracking code, FR-48 live status).
 * Planned endpoints: GET /api/hospitals/, POST /api/urgent-requests/,
 * GET /api/urgent-requests/{code}/status/.
 */
import type { BloodGroup } from "@/design-system";
import type { Localized } from "@/i18n";

export type BloodComponent = "whole" | "rbc" | "platelets" | "plasma";
export type Urgency = "critical" | "urgent" | "planned";

export interface Hospital {
  id: string;
  name: Localized;
}

/** No patient name anywhere: only the hospital's file number (privacy by design). */
export interface UrgentRequestInput {
  hospital_id: string;
  ward: string;
  blood_group: BloodGroup;
  component: BloodComponent;
  units: number;
  urgency: Urgency;
  /** ISO timestamp. */
  needed_by: string;
  patient_ref: string;
  notes: string;
  contact_name: string;
  contact_phone: string;
  doctor_confirmed: boolean;
}

export interface UrgentRequestCreated {
  code: string;
}

export const REQUEST_STAGES = ["received", "verified", "matching", "ready", "delivered"] as const;
export type RequestStage = (typeof REQUEST_STAGES)[number];

export interface UrgentRequestStatus {
  code: string;
  hospital: Localized;
  blood_group: BloodGroup;
  component: BloodComponent;
  urgency: Urgency;
  units_requested: number;
  units_ready: number;
  stage: RequestStage;
  /** True when the hospital could not confirm the request (it stops there). */
  rejected: boolean;
  /** When each reached stage happened (ISO). */
  history: { stage: RequestStage; at: string }[];
  updated_at: string;
}
