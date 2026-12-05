/**
 * Donor registration API. http -> POST /api/donors/register/ (Phase 3).
 * mock -> simulates the duplicate national ID rule (FR-07): any ID ending in
 * 0000 is "already registered", and the username "donor" is taken.
 */
import { apiClient } from "@/lib/api";
import { env } from "@/lib/env";
import { mockError, mockRespond } from "@/lib/mock";
import type { DonorRegistered, DonorRegistration } from "../types";

export interface DonorsApi {
  register: (payload: DonorRegistration) => Promise<DonorRegistered>;
}

const http: DonorsApi = {
  register: (payload) => apiClient.post<DonorRegistered>("/donors/register/", payload, { auth: false }),
};

const mock: DonorsApi = {
  register: (payload) =>
    mockRespond(() => {
      if (payload.national_id.endsWith("0000")) {
        throw mockError(409, "national_id_taken", "A donor with this national ID already exists.", {
          national_id: ["already registered"],
        });
      }
      if (payload.username.toLowerCase() === "donor") {
        throw mockError(409, "username_taken", "This username is taken.", { username: ["taken"] });
      }
      return { donor_code: `D-${String(Math.floor(10000 + Math.random() * 89999))}` };
    }, 800),
};

export const donorsApi: DonorsApi = env.useMocks ? mock : http;
