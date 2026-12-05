/** Home API: public stats and current blood needs (mock until Phase 3). */
import { apiClient } from "@/lib/api";
import { env } from "@/lib/env";
import { mockRespond } from "@/lib/mock";
import type { BloodNeed, PublicStats } from "../types";

export interface HomeApi {
  stats: () => Promise<PublicStats>;
  needs: () => Promise<BloodNeed[]>;
}

const http: HomeApi = {
  stats: () => apiClient.get<PublicStats>("/stats/public/", { auth: false }),
  needs: () => apiClient.get<BloodNeed[]>("/stock/needs/", { auth: false }),
};

// MOCK DATA (synthetic).
const mock: HomeApi = {
  stats: () => mockRespond(() => ({ donors: 12480, units_this_year: 8915, mobile_units: 10, hospitals: 6 })),
  needs: () =>
    mockRespond(() => [
      { group: "O-", status: "critical" },
      { group: "B-", status: "low" },
      { group: "A-", status: "low" },
      { group: "AB-", status: "low" },
    ]),
};

export const homeApi: HomeApi = env.useMocks ? mock : http;
