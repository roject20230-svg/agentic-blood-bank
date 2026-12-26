/** Admin contracts (S-50 … S-56): same shapes as backend/apps/core/admin_serializers.py. */
import type { BloodGroup } from "@/design-system";
import type { Role } from "@/features/auth/types";
import type { Component } from "@/features/staff/types";

export type StockStatus = "critical" | "low" | "ok";

export interface MonthRow {
  month: string;
  donations: number;
  used: number;
  discarded: number;
  expired: number;
}

export interface AdminKpis {
  stock: { blood_group: BloodGroup; available: number; status: StockStatus }[];
  expiring_count: number;
  expiring: { unit_number: string; blood_group: BloodGroup; component: Component; expires_on: string }[];
  requests_closed_30d: number;
  requests_issued_30d: number;
  fulfilment_rate: number | null;
  avg_response_hours: number | null;
  active_donors: number;
  total_donors: number;
  pending_donors: number;
  trend: MonthRow[];
}

export type ForecastModel = "moving_average" | "prophet" | "xgboost";

export interface ForecastRow {
  blood_group: BloodGroup;
  next_7_days: string;
  next_30_days: string;
  model: ForecastModel;
  mae: string | null;
  recent_30_days: number;
}

export interface Forecasts {
  run_date: string | null;
  model: ForecastModel | "mixed" | null;
  mean_mae: number | null;
  rows: ForecastRow[];
}

export type AssignableRole = Exclude<Role, "donor">;

export interface AdminUser {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  email: string;
  role: Role;
  is_active: boolean;
  preferred_language: "ar" | "en";
  hospital: { slug: string; en: string; ar: string } | null;
  last_login: string | null;
  date_joined: string;
  /** FR-01b: the authenticator app is set up. */
  mfa_enabled: boolean;
  /** One of the team's shared demo logins (they skip the two-step login). */
  is_demo_account: boolean;
  /** Locked after 5 wrong passwords until this time (or null). */
  locked_until?: string | null;
}

export interface NewUser {
  username: string;
  first_name: string;
  last_name: string;
  email: string;
  role: AssignableRole;
  preferred_language: "ar" | "en";
  hospital: string;
}

export interface UserChanges {
  role?: AssignableRole;
  is_active?: boolean;
  hospital?: string;
  /** FR-01b: lost phone -> set up the authenticator app again at the next login. */
  reset_mfa?: boolean;
  /** Clear a lockout after too many wrong passwords. */
  unlock?: boolean;
}

export interface PendingDonor {
  donor_code: string;
  full_name: string;
  masked_national_id: string;
  governorate: string;
  blood_group: BloodGroup | "";
  created_at: string;
}

export interface Centre {
  name_en: string;
  name_ar: string;
  address_en: string;
  address_ar: string;
  governorate: string;
  opens: string;
  closes: string;
}

export interface Threshold {
  blood_group: BloodGroup;
  critical_below: number;
  low_below: number;
}

export interface AdminSettings {
  centre: Centre | null;
  alert_radius_km: number;
  contact_phone: string;
  contact_email: string;
  /** FR-59 days between donations, and FR-11 reminders on/off. */
  interval_days_male: number;
  interval_days_female: number;
  reminders_enabled: boolean;
  /** AI agent autonomy on critical shortages, and its cap of donors per alert. */
  agent_auto_send: boolean;
  agent_auto_max_donors: number;
  agent_auto_min_level: "medium" | "high" | "critical";
  thresholds: Threshold[];
}

export interface Van {
  code: string;
  plate: string;
  team_leader_en: string;
  team_leader_ar: string;
  registration_valid_until: string;
  is_active: boolean;
  /** Synthetic demo van (read-only; shown with the demo badge). */
  is_demo?: boolean;
}

export interface AuditRow {
  id: number;
  created_at: string;
  actor: string | null;
  action: string;
  target: string;
  details: Record<string, unknown>;
}

export type MessageStatus = "queued" | "sent" | "failed" | "logged";

export interface MessageRow {
  id: number;
  created_at: string;
  channel: "whatsapp" | "email";
  status: MessageStatus;
  donor_code: string;
  campaign_group: BloodGroup | null;
  body: string;
  error: string;
  sent_at: string | null;
}

/** S-59 a hospital as the admin edits it. */
export interface AdminHospital {
  slug: string;
  name_en: string;
  name_ar: string;
  phone: string;
  governorate: string;
  address_en: string;
  address_ar: string;
  latitude: string | null;
  longitude: string | null;
  is_active: boolean;
  staff_count?: number;
}

/** S-54 email provider status. */
/** S-63: the WhatsApp number linked by QR code (backend/apps/notifications/whatsapp_link.py). */
export interface WhatsAppLinkStatus {
  state: "not_configured" | "offline" | "ready" | "connecting" | "qr" | "connected";
  /** PNG data URL while waiting for the scan. */
  qr: string;
  phone: string;
  waiting: number;
  last_test: { status: "pending" | "taken" | "sent" | "failed"; error: string } | null;
  demo_mode: boolean;
}

export interface EmailStatus {
  configured: boolean;
  host: string;
  from_email: string;
  demo_mode: boolean;
  sent?: boolean;
  to?: string;
  error?: string;
}
