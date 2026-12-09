/**
 * Donation places (S-06): the real blood transfusion centres of all 27 governorates, the
 * Red Crescent blood banks, the main centre and the (demo) mobile units' visits.
 * Same shape as GET /api/places/ (backend: apps/places/selectors.PlaceRow).
 */
import type { Localized } from "@/i18n";

export type PlaceKind = "centre" | "mobile";
export type PlaceType = "main_centre" | "regional_centre" | "red_crescent" | "mobile_van";
export type CoordsPrecision = "exact" | "geocoded" | "approximate_city";

export interface Place {
  id: string;
  kind: PlaceKind;
  /** Van code printed on the unit (mobile only), e.g. "BB-MU-014". */
  code: string | null;
  name: Localized;
  address: Localized;
  /** Governorate slug, e.g. "cairo". */
  governorate: string;
  lat: number;
  lng: number;
  /** Opening time "HH:MM" (daily for a centre, on `date` for a mobile visit); "" = not published. */
  opens: string;
  closes: string;
  /** Visit day "YYYY-MM-DD" for mobile units; null = open every day (centre). */
  date: string | null;
  type: PlaceType;
  /** The centre's published institutional number ("" for vans). */
  phone: string;
  /** Where the real centre's details come from ("" for demo places). */
  source_url: string;
  /** Synthetic demo data: always shown with the "Demo data for testing only" badge. */
  is_demo: boolean;
  coords_precision: CoordsPrecision;
  /** Free "Open in Google Maps" link. */
  maps_url: string;
  /** Blood groups low or critical at this centre (demo stock levels). */
  needs: string[];
}

/** Computed from the time now; never stored. */
export type PlaceStatus = "open" | "today" | "upcoming" | "closed" | "unknown";

export type PlaceTypeFilter = "all" | PlaceKind;
export type PlaceWhenFilter = "today" | "week" | "any";

export interface PlaceFilters {
  type: PlaceTypeFilter;
  when: PlaceWhenFilter;
  /** Governorate id, or "" for all. */
  governorate: string;
  query: string;
}
