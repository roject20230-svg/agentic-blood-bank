/**
 * Eligibility API. http -> POST /api/eligibility/check/ (Phase 3); mock -> the
 * same pure rules locally. Anonymous: answers are not stored.
 */
import { apiClient } from "@/lib/api";
import { env } from "@/lib/env";
import { mockRespond } from "@/lib/mock";
import { evaluateEligibility } from "../logic";
import type { EligibilityAnswers, EligibilityResult } from "../types";

export interface EligibilityApi {
  check: (answers: EligibilityAnswers) => Promise<EligibilityResult>;
}

const http: EligibilityApi = {
  check: (answers) => apiClient.post<EligibilityResult>("/eligibility/check/", answers, { auth: false }),
};

const mock: EligibilityApi = {
  check: (answers) => mockRespond(() => evaluateEligibility(answers), 350),
};

export const eligibilityApi: EligibilityApi = env.useMocks ? mock : http;
