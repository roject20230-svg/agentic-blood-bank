/**
 * Places API (S-06, home preview). One interface, two implementations:
 *   http  -> GET /api/places/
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

/**
 * Fill fields an older API does not send yet, so the page never breaks while the website
 * and the API deploy one after the other (or on a preview that uses the live API).
 */
export function withDefaults(row: Partial<Place> & Pick<Place, "id" | "kind" | "lat" | "lng">): Place {
  return {
    code: null,
    governorate: "",
    opens: "",
    closes: "",
    date: null,
    ...row,
    name: row.name ?? { en: "", ar: "" },
    address: row.address ?? { en: "", ar: "" },
    type: row.type ?? (row.kind === "centre" ? "main_centre" : "mobile_van"),
    phone: row.phone ?? "",
    source_url: row.source_url ?? "",
    is_demo: row.is_demo ?? false,
    coords_precision: row.coords_precision ?? "exact",
    maps_url: row.maps_url ?? `https://www.google.com/maps/search/?api=1&query=${row.lat}%2C${row.lng}`,
    needs: row.needs ?? [],
  };
}

const http: PlacesApi = {
  list: async () => (await apiClient.get<Place[]>("/places/", { auth: false })).map(withDefaults),
};

const mock: PlacesApi = {
  list: () => mockRespond(() => [...MOCK_PLACES]),
};

export const placesApi: PlacesApi = env.useMocks ? mock : http;
