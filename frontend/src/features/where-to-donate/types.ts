/**
 * Donation places (S-06): the main centre and the official mobile units' visits.
 * Same shape as GET /api/places/ (backend: apps/places/selectors.PlaceRow).
 */
import type { Localized } from "@/i18n";

export type PlaceKind = "centre" | "mobile";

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
  /** Opening time "HH:MM" (daily for the centre, on `date` for a mobile visit). */
  opens: string;
  closes: string;
  /** Visit day "YYYY-MM-DD" for mobile units; null = open every day (centre). */
  date: string | null;
}

/** Computed from the time now; never stored. */
export type PlaceStatus = "open" | "today" | "upcoming" | "closed";

export type PlaceTypeFilter = "all" | PlaceKind;
export type PlaceWhenFilter = "today" | "week" | "any";

export interface PlaceFilters {
  type: PlaceTypeFilter;
  when: PlaceWhenFilter;
  /** Governorate id, or "" for all. */
  governorate: string;
  query: string;
}
