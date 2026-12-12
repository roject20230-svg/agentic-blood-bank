/** Team access requests (FR-02b): same fields as apps/core/access_request_views.py. */
export type AccessRole = "staff" | "lab" | "requester";
export type AccessStatus = "pending" | "verified" | "approved" | "rejected";

export interface NewAccessRequest {
  full_name: string;
  job_title: string;
  role: AccessRole;
  hospital: string;
  department: string;
  work_email: string;
  work_phone: string;
  licence_number: string;
  preferred_language: "en" | "ar";
  /** Honeypot: always empty from a real person (the field is hidden). */
  website: string;
  accept_rules: boolean;
}

export interface AccessRequestRow {
  code: string;
  full_name: string;
  job_title: string;
  role: AccessRole;
  hospital: { slug: string; name_en: string; name_ar: string } | null;
  work_email: string;
  personal_email: boolean;
  status: AccessStatus;
  created_at: string;
}

export interface AccessRequestDetail extends AccessRequestRow {
  department: string;
  work_phone: string;
  licence_number: string;
  preferred_language: string;
  official_phone: string;
  licence_lookup_url: string;
  official_phone_called: string;
  confirmed_by_name: string;
  confirmed_by_title: string;
  licence_checked: boolean;
  verification_notes: string;
  verified_by: string;
  verified_at: string | null;
  decided_by: string;
  decided_at: string | null;
  rejection_reason: string;
  account_username: string;
}

export interface Verification {
  confirmed: boolean;
  confirmed_by_name?: string;
  confirmed_by_title?: string;
  licence_checked?: boolean;
  notes?: string;
}
