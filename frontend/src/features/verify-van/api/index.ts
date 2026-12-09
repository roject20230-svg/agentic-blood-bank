/**
 * Van verification API (S-07).
 * http -> GET /api/mobile-units/verify/?code= and POST /api/van-reports/.
 * mock -> the synthetic registry in src/mocks/vans.ts.
 */
import { apiClient } from "@/lib/api";
import { env } from "@/lib/env";
import { toIsoDay } from "@/lib/dates";
import { mockRespond } from "@/lib/mock";
import { normalizeCode } from "@/lib/validation";
import { MOCK_PLACES } from "@/mocks/places";
import { MOCK_VANS } from "@/mocks/vans";
import type { VanReport, VanReportReceipt, VanVerification } from "../types";

export interface VanApi {
  verify: (code: string) => Promise<VanVerification>;
  report: (report: VanReport) => Promise<VanReportReceipt>;
}

const http: VanApi = {
  verify: (code) => apiClient.get<VanVerification>("/mobile-units/verify/", { query: { code: normalizeCode(code) }, auth: false }),
  report: (report) => apiClient.post<VanReportReceipt>("/van-reports/", report, { auth: false }),
};

const mock: VanApi = {
  verify: (raw) =>
    mockRespond(() => {
      const code = normalizeCode(raw);
      const van = MOCK_VANS.find((v) => v.code === code);
      if (!van) return { status: "not_registered", code, van: null };
      const today = toIsoDay(new Date());
      const nextVisit =
        MOCK_PLACES.filter((p) => p.code === code && (p.date ?? today) >= today).sort((a, b) =>
          (a.date ?? "").localeCompare(b.date ?? ""),
        )[0] ?? null;
      return { status: "verified", code, van: { ...van, is_demo: true, next_visit: nextVisit } };
    }, 600),
  report: () => mockRespond(() => ({ reference: `VR-${Date.now().toString().slice(-6)}` }), 700),
};

export const vanApi: VanApi = env.useMocks ? mock : http;
