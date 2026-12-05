/**
 * Places API (S-06, home preview). One interface, two implementations:
 *   http  -> GET /api/places/  (built in Phase 3)
 *   mock  -> src/mocks/places.ts (Phase 2 default, VITE_USE_MOCKS)
 */
import { apiClient } from "@/lib/api";
import { env } from "@/lib/env";
import { mockRespond } from "@/lib/mock";
import { MOCK_PLACES } from "@/mocks/places";
import type { Place } from "../types";

export interface PlacesApi {
  /** Centre + upcoming mobile visits (past visits excluded by the server). */
  list: () => Promise<Place[]>;
}

const http: PlacesApi = {
  list: () => apiClient.get<Place[]>("/places/", { auth: false }),
};

const mock: PlacesApi = {
  list: () => mockRespond(() => [...MOCK_PLACES]),
};

export const placesApi: PlacesApi = env.useMocks ? mock : http;
