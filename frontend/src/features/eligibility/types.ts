/**
 * Eligibility check (S-02) contract, shared by the mock and the planned
 * POST /api/eligibility/check/ endpoint (Phase 3).
 */

export type RecentEvent = "tattoo" | "surgery" | "pregnancy" | "travel";
export type Condition = "heart" | "hepatitis" | "hiv" | "cancer" | "bleeding";

/** What the donor told us. No identity data: the check is anonymous. */
export interface EligibilityAnswers {
  age: number;
  weightKg: number;
  /** Last whole-blood donation "YYYY-MM-DD", or null if never. */
  lastDonation: string | null;
  feelsWell: boolean;
  antibioticsLast7Days: boolean;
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
  nextEligibleDate: string | null;
}
