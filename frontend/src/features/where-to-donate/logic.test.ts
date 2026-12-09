/** Place status and filters (S-06). */
import { describe, expect, it } from "vitest";
import { withDefaults } from "./api";
import { countByGovernorate, matchesFilters, placeStatus, sortPlaces } from "./logic";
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
  type: "mobile_van",
  phone: "",
  source_url: "",
  is_demo: true,
  coords_precision: "exact",
  maps_url: "https://www.google.com/maps/search/?api=1&query=30%2C31",
  needs: [],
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

describe("real centres and governorates", () => {
  const centre = (overrides: Partial<Place> = {}) =>
    place({ id: "centre-1", kind: "centre", code: null, date: null, type: "regional_centre", opens: "", closes: "", is_demo: false, ...overrides });

  it("says the hours are unknown when a centre does not publish them", () => {
    expect(placeStatus(centre(), NOW)).toBe("unknown");
  });

  it("lists centres before vans: main centre, transfusion centres, Red Crescent", () => {
    const order = sortPlaces([place(), centre({ id: "rc", type: "red_crescent" }), centre({ id: "nbts" }), centre({ id: "main", type: "main_centre", opens: "09:00", closes: "21:00" })], NOW);
    expect(order.map((p) => p.id)).toEqual(["main", "nbts", "rc", "visit-1"]);
  });

  it("counts places per governorate with the other filters applied", () => {
    const all = [centre(), place(), place({ id: "v2", governorate: "aswan" }), centre({ id: "c2", governorate: "aswan" })];
    expect(countByGovernorate(all, filters(), "en", NOW)).toEqual({ giza: 2, aswan: 2 });
    expect(countByGovernorate(all, filters({ type: "mobile", governorate: "giza" }), "en", NOW)).toEqual({ giza: 1, aswan: 1 });
  });
});

describe("older API responses", () => {
  it("get safe defaults for the new fields (no crash while the API redeploys)", () => {
    const old = withDefaults({ id: "centre-1", kind: "centre", lat: 30, lng: 31, name: { en: "C", ar: "م" }, opens: "09:00", closes: "21:00" });
    expect(old.needs).toEqual([]);
    expect(old.type).toBe("main_centre");
    expect(old.maps_url).toContain("query=30%2C31");
  });
});
