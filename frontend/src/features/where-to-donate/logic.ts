/**
 * Pure place rules (status, filtering, sorting). No React, no I/O: easy to
 * unit-test and identical on the home preview and the full page.
 */
import type { Lang } from "@/i18n";
import { addDays, atTime, toIsoDay } from "@/lib/dates";
import type { Place, PlaceFilters, PlaceStatus } from "./types";

/**
 * Status of a place at `now`:
 * open (inside today's hours) · today (opens later today) · upcoming (a later day) · closed.
 */
export function placeStatus(place: Place, now: Date = new Date()): PlaceStatus {
  if (!place.opens || !place.closes) return "unknown"; // hours not published: "call to confirm"
  const today = toIsoDay(now);
  const day = place.date ?? today; // the centre is open every day
  if (day > today) return "upcoming";
  if (day < today) return "closed";
  const opens = atTime(now, place.opens);
  const closes = atTime(now, place.closes);
  if (now < opens) return "today";
  if (now < closes) return "open";
  return place.date === null ? "upcoming" : "closed"; // the centre reopens tomorrow
}

/** True when the place matches every active filter. */
export function matchesFilters(place: Place, filters: PlaceFilters, lang: Lang, now: Date = new Date()): boolean {
  if (filters.type !== "all" && place.kind !== filters.type) return false;
  if (filters.governorate && place.governorate !== filters.governorate) return false;

  const today = toIsoDay(now);
  if (place.date !== null) {
    if (place.date < today) return false; // past visits are never shown
    if (filters.when === "today" && place.date !== today) return false;
    if (filters.when === "week" && place.date > toIsoDay(addDays(now, 6))) return false;
  }

  const query = filters.query.trim().toLowerCase();
  if (!query) return true;
  const haystack = [place.name[lang], place.address[lang], place.name.en, place.address.en, place.code ?? ""]
    .join(" ")
    .toLowerCase();
  return haystack.includes(query);
}

const STATUS_ORDER: Record<PlaceStatus, number> = { open: 0, today: 1, upcoming: 2, unknown: 2, closed: 3 };
const TYPE_ORDER: Record<Place["type"], number> = { main_centre: 0, regional_centre: 1, red_crescent: 2, mobile_van: 3 };

/** Centres first (main, transfusion centres, Red Crescent), then soonest visits; open before later. */
export function sortPlaces(places: readonly Place[], now: Date = new Date()): Place[] {
  return [...places].sort((a, b) => {
    if (a.type !== b.type) return TYPE_ORDER[a.type] - TYPE_ORDER[b.type];
    const byStatus = STATUS_ORDER[placeStatus(a, now)] - STATUS_ORDER[placeStatus(b, now)];
    if (byStatus !== 0) return byStatus;
    return `${a.date ?? ""}${a.opens}`.localeCompare(`${b.date ?? ""}${b.opens}`);
  });
}

/** OpenStreetMap directions link (free, no API key). */
export function directionsUrl(place: Place): string {
  return `https://www.openstreetmap.org/directions?to=${place.lat}%2C${place.lng}#map=16/${place.lat}/${place.lng}`;
}

/**
 * How many places each governorate has with the OTHER filters applied (type, day, search),
 * so the governorate list shows what a click will give. Keys are governorate ids.
 */
export function countByGovernorate(places: readonly Place[], filters: PlaceFilters, lang: Lang, now: Date = new Date()) {
  const counts: Record<string, number> = {};
  const others = { ...filters, governorate: "" };
  for (const place of places) {
    if (matchesFilters(place, others, lang, now)) counts[place.governorate] = (counts[place.governorate] ?? 0) + 1;
  }
  return counts;
}

export const DEFAULT_FILTERS: PlaceFilters = { type: "all", when: "week", governorate: "", query: "" };
