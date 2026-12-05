/**
 * Donor registration contract (S-03; FR-07 one donor per national ID,
 * FR-10 channel choice, FR-11 messaging consent). Matches the planned
 * POST /api/donors/register/ endpoint (Phase 3).
 */
import type { BloodGroup } from "@/design-system";

export type ContactChannel = "whatsapp" | "email";
export type Sex = "male" | "female";

export interface DonorRegistration {
  full_name: string;
  national_id: string;
  phone: string;
  email: string;
  sex: Sex;
  governorate: string;
  /** null when the donor does not know it yet (the lab types it on first donation). */
  blood_group: BloodGroup | null;
  channel: ContactChannel;
  consent_messages: boolean;
  username: string;
  password: string;
}

export interface DonorRegistered {
  donor_code: string;
}
