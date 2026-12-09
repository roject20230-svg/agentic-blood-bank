/**
 * Mobile-unit verification contract (S-07; FR-41 verify by code/QR,
 * FR-42 show unit details, FR-43 report unregistered vans, FR-44 staff review).
 * Endpoints: GET /api/mobile-units/verify/?code=…, POST /api/van-reports/.
 */
import type { Place } from "@/features/where-to-donate";
import type { Localized } from "@/i18n";

export interface VerifiedVan {
  code: string;
  plate: string;
  team_leader: Localized;
  /** Registration expiry "YYYY-MM-DD". */
  valid_until: string;
  /** Synthetic demo van: the result says "Demo data for testing only". */
  is_demo: boolean;
  /** Today's or the next scheduled visit, if any. */
  next_visit: Place | null;
}

/** GET /api/mobile-units/verify/ response (backend VerificationSerializer). */
export type VanVerification =
  | { status: "verified"; code: string; van: VerifiedVan }
  | { status: "not_registered"; code: string; van: null };

export interface VanReport {
  code: string;
  location: string;
  details: string;
  phone: string;
}

export interface VanReportReceipt {
  reference: string;
}
