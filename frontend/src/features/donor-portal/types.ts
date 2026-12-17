/** Donor dashboard contracts (S-10 … S-12): same shapes as backend/apps/donors/portal_serializers.py. */
import type { BloodGroup } from "@/design-system";
import type { Place } from "@/features/where-to-donate/types";

export interface GroupAlert {
  blood_group: BloodGroup;
  status: "critical" | "low";
  exact: boolean;
}

export interface DonorHome {
  first_name: string;
  donor_code: string;
  blood_group: BloodGroup | null;
  eligible: boolean;
  last_donation: string | null;
  next_eligible_date: string | null;
  days_left: number;
  donations_count: number;
  total_volume_ml: number;
  alerts_active: boolean;
  alerts: GroupAlert[];
  places: Place[];
}

export interface OwnDonation {
  id: number;
  donated_on: string;
  /** Where the donation was made, in both languages. */
  place: { en: string; ar: string };
  volume_ml: number;
  certificate_no: string;
}

export interface Certificate extends OwnDonation {
  donor_name: string;
  donor_code: string;
  blood_group: BloodGroup | "";
}

export interface ConsentRecord {
  consent_messages: boolean;
  notify_whatsapp: boolean;
  notify_email: boolean;
  source: "signup" | "donor" | "staff";
  recorded_at: string;
}

export interface Preferences {
  notify_whatsapp: boolean;
  notify_email: boolean;
  quiet_start: string | null;
  quiet_end: string | null;
  paused_until: string | null;
  consent_messages: boolean;
  consent_updated_at: string | null;
  has_email: boolean;
  /** FR-47 approximate location (~1 km), or null (the governorate is used). */
  latitude: string | null;
  longitude: string | null;
  max_pause_days: number;
  history: ConsentRecord[];
}

export interface PreferencesPatch {
  notify_whatsapp?: boolean;
  notify_email?: boolean;
  quiet_start?: string;
  quiet_end?: string;
  clear_quiet_hours?: boolean;
  paused_until?: string;
  resume?: boolean;
  consent_messages?: boolean;
}
