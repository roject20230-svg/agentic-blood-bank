/**
 * Eligibility check (S-02) contract, shared by the mock and
 * POST /api/eligibility/check/ (backend: apps/donors/eligibility.py, same rules).
 */

export type RecentEvent = "tattoo" | "surgery" | "pregnancy" | "travel";
export type Condition = "heart" | "hepatitis" | "hiv" | "cancer" | "bleeding";

/** What the donor told us. No identity data: the check is anonymous. */
export interface EligibilityAnswers {
  age: number;
  weight_kg: number;
  /** Last whole-blood donation "YYYY-MM-DD", or null if never. */
  last_donation: string | null;
  /** Only asked when they donated before: women wait 120 days, men 90 (FR-59). */
  sex?: "male" | "female" | null;
  feels_well: boolean;
  antibiotics_last_7_days: boolean;
  recent: RecentEvent[];
  conditions: Condition[];
}

export type ReasonCode =
  | "underAge"
  | "overAge"
  | "underWeight"
  | "recentDonation"
  | "notWell"
  | "antibiotics"
  | RecentEvent
  | "condition";

export type EligibilityStatus = "eligible" | "temporary" | "ineligible";

export interface EligibilityResult {
  status: EligibilityStatus;
  reasons: ReasonCode[];
  /** When every waiting reason has a known end date, the first day they may donate. */
  next_eligible_date: string | null;
}
