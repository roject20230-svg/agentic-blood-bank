/** Place status and filters (S-06). */
import { describe, expect, it } from "vitest";
import { matchesFilters, placeStatus, sortPlaces } from "./logic";
import type { Place, PlaceFilters } from "./types";

const NOW = new Date(2026, 11, 5, 12, 0); // Saturday 5 Dec 2026, 12:00

const place = (overrides: Partial<Place> = {}): Place => ({
  id: "visit-1",
  kind: "mobile",
  code: "BB-MU-014",
  name: { en: "Cairo University", ar: "جامعة القاهرة" },
  address: { en: "Giza", ar: "الجيزة" },
  governorate: "giza",
  lat: 30,
  lng: 31,
  opens: "10:00",
  closes: "16:00",
  date: "2026-12-05",
  ...overrides,
});

const filters = (overrides: Partial<PlaceFilters> = {}): PlaceFilters => ({
  type: "all",
  when: "any",
  governorate: "",
  query: "",
  ...overrides,
});

describe("placeStatus", () => {
  it.each([
    [{}, "open"],
    [{ opens: "13:00" }, "today"],
    [{ closes: "11:00" }, "closed"],
    [{ date: "2026-12-06" }, "upcoming"],
    [{ date: "2026-12-04" }, "closed"],
    [{ kind: "centre" as const, date: null, closes: "11:00" }, "upcoming"], // centre reopens tomorrow
  ])("%o -> %s", (overrides, expected) => {
    expect(placeStatus(place(overrides), NOW)).toBe(expected);
  });
});

describe("matchesFilters", () => {
  it("filters by type, governorate and day", () => {
    expect(matchesFilters(place(), filters({ type: "centre" }), "en", NOW)).toBe(false);
    expect(matchesFilters(place(), filters({ governorate: "cairo" }), "en", NOW)).toBe(false);
    expect(matchesFilters(place({ date: "2026-12-06" }), filters({ when: "today" }), "en", NOW)).toBe(false);
    expect(matchesFilters(place({ date: "2026-12-20" }), filters({ when: "week" }), "en", NOW)).toBe(false);
    expect(matchesFilters(place({ date: "2026-12-04" }), filters(), "en", NOW)).toBe(false); // past visit
  });

  it("searches names in both languages and the van code", () => {
    expect(matchesFilters(place(), filters({ query: "جامعة" }), "ar", NOW)).toBe(true);
    expect(matchesFilters(place(), filters({ query: "university" }), "ar", NOW)).toBe(true);
    expect(matchesFilters(place(), filters({ query: "mu-014" }), "en", NOW)).toBe(true);
    expect(matchesFilters(place(), filters({ query: "alexandria" }), "en", NOW)).toBe(false);
  });
});

describe("sortPlaces", () => {
  it("puts the centre first, then open visits, then later ones", () => {
    const sorted = sortPlaces(
      [
        place({ id: "later", date: "2026-12-07" }),
        place({ id: "open" }),
        place({ id: "centre", kind: "centre", code: null, date: null, opens: "09:00", closes: "21:00" }),
      ],
      NOW,
    );
    expect(sorted.map((p) => p.id)).toEqual(["centre", "open", "later"]);
  });
});
