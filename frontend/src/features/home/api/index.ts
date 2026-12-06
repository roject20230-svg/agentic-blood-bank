/** Home API: public stats, current blood needs and the compatibility table (or mock). */
import { apiClient } from "@/lib/api";
import { env } from "@/lib/env";
import { mockRespond } from "@/lib/mock";
import type { CompatibilityTable } from "../compat/compatLogic";
import type { BloodNeed, PublicStats } from "../types";

export interface HomeApi {
  stats: () => Promise<PublicStats>;
  needs: () => Promise<BloodNeed[]>;
  /** Red-cell table from apps/core/compatibility.py (single source of truth). */
  compatibility: () => Promise<CompatibilityTable>;
}

const http: HomeApi = {
  stats: () => apiClient.get<PublicStats>("/stats/public/", { auth: false }),
  needs: () => apiClient.get<BloodNeed[]>("/stock/needs/", { auth: false }),
  compatibility: () => apiClient.get<CompatibilityTable>("/compatibility/", { auth: false }),
};

// MOCK DATA (synthetic). The compatibility mock is a copy of the API body for
// offline demos only; the real rule lives in the backend.
const mock: HomeApi = {
  stats: () => mockRespond(() => ({ donors: 12480, units_this_year: 8915, mobile_units: 10, hospitals: 6 })),
  needs: () =>
    mockRespond(() => [
      { group: "O-", status: "critical" },
      { group: "B-", status: "low" },
      { group: "A-", status: "low" },
      { group: "AB-", status: "low" },
    ]),
  compatibility: () =>
    mockRespond(() => ({
      groups: ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"],
      receive_from: {
        "O-": ["O-"],
        "O+": ["O+", "O-"],
        "A-": ["A-", "O-"],
        "A+": ["A+", "A-", "O+", "O-"],
        "B-": ["B-", "O-"],
        "B+": ["B+", "B-", "O+", "O-"],
        "AB-": ["AB-", "A-", "B-", "O-"],
        "AB+": ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"],
      },
      give_to: {
        "O-": ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"],
        "O+": ["O+", "A+", "B+", "AB+"],
        "A-": ["A-", "A+", "AB-", "AB+"],
        "A+": ["A+", "AB+"],
        "B-": ["B-", "B+", "AB-", "AB+"],
        "B+": ["B+", "AB+"],
        "AB-": ["AB-", "AB+"],
        "AB+": ["AB+"],
      },
    })),
};

export const homeApi: HomeApi = env.useMocks ? mock : http;
