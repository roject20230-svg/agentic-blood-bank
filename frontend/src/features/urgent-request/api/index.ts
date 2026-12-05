/**
 * Urgent request API (S-08/S-09).
 * http -> /api/hospitals/, /api/urgent-requests/ (Phase 3). mock -> src/mocks/urgentRequests.ts.
 */
import { apiClient } from "@/lib/api";
import { env } from "@/lib/env";
import { mockError, mockRespond } from "@/lib/mock";
import { normalizeCode } from "@/lib/validation";
import { MOCK_HOSPITALS } from "@/mocks/hospitals";
import { createMockRequest, mockRequestStatus } from "@/mocks/urgentRequests";
import type { Hospital, UrgentRequestCreated, UrgentRequestInput, UrgentRequestStatus } from "../types";

export interface UrgentApi {
  hospitals: () => Promise<Hospital[]>;
  create: (input: UrgentRequestInput) => Promise<UrgentRequestCreated>;
  /** Rejects with ApiError 404 "not_found" for unknown codes. */
  status: (code: string) => Promise<UrgentRequestStatus>;
}

const http: UrgentApi = {
  hospitals: () => apiClient.get<Hospital[]>("/hospitals/", { auth: false }),
  create: (input) => apiClient.post<UrgentRequestCreated>("/urgent-requests/", input, { auth: false }),
  status: (code) => apiClient.get<UrgentRequestStatus>(`/urgent-requests/${encodeURIComponent(normalizeCode(code))}/status/`, { auth: false }),
};

const mock: UrgentApi = {
  hospitals: () => mockRespond(() => [...MOCK_HOSPITALS], 250),
  create: (input) => mockRespond(() => ({ code: createMockRequest(input) }), 800),
  status: (code) =>
    mockRespond(() => {
      const status = mockRequestStatus(normalizeCode(code));
      if (!status) throw mockError(404, "not_found", "Not found.");
      return status;
    }, 300),
};

export const urgentApi: UrgentApi = env.useMocks ? mock : http;
