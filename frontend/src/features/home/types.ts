/**
 * Home page data. Planned public endpoints (Phase 3, no personal data):
 * GET /api/stats/public/ and GET /api/stock/needs/.
 */
import type { BloodGroup, BloodStatus } from "@/design-system";

export interface PublicStats {
  donors: number;
  units_this_year: number;
  mobile_units: number;
  hospitals: number;
}

/** One blood group the hero card highlights as needed. */
export interface BloodNeed {
  group: BloodGroup;
  status: BloodStatus;
}
