// @vitest-environment jsdom
/** S-06: governorate list with counts, real centres and clearly marked demo vans. */
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { toIsoDay } from "@/lib/dates";
import { mockApi, renderPage } from "@/test/render";
import type { Place } from "../types";
import { WhereToDonatePage } from "./WhereToDonatePage";

afterEach(cleanup);

globalThis.IntersectionObserver ??= class {
  observe() {}
  disconnect() {}
} as unknown as typeof IntersectionObserver;
window.matchMedia ??= ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;

const base = {
  address: { en: "Aswan governorate", ar: "أسوان" },
  lat: 24.08,
  lng: 32.9,
  phone: "",
  source_url: "",
  needs: [],
};
const PLACES: Place[] = [
  {
    ...base,
    id: "centre-1",
    kind: "centre",
    type: "regional_centre",
    code: null,
    name: { en: "Aswan Blood Transfusion Centre", ar: "مركز نقل الدم بأسوان" },
    governorate: "aswan",
    opens: "",
    closes: "",
    date: null,
    phone: "0972303001",
    source_url: "https://example.org/nbts",
    is_demo: false,
    coords_precision: "approximate_city",
    maps_url: "https://www.google.com/maps/search/?api=1&query=Aswan",
    needs: ["O-"],
  },
  {
    ...base,
    id: "visit-1",
    kind: "mobile",
    type: "mobile_van",
    code: "BB-MU-150",
    name: { en: "Youth centre – Aswan", ar: "مركز الشباب – أسوان" },
    governorate: "aswan",
    opens: "09:00",
    closes: "15:00",
    date: toIsoDay(new Date()),
    is_demo: true,
    coords_precision: "exact",
    maps_url: "https://www.google.com/maps/search/?api=1&query=24.08%2C32.9",
  },
  {
    ...base,
    id: "centre-2",
    kind: "centre",
    type: "red_crescent",
    code: null,
    name: { en: "Red Crescent – Qena Blood Bank", ar: "بنك دم قنا – الهلال الأحمر" },
    governorate: "qena",
    opens: "",
    closes: "",
    date: null,
    is_demo: false,
    coords_precision: "geocoded",
    maps_url: "https://www.google.com/maps/search/?api=1&query=26.1%2C32.7",
  },
];

describe("S-06 Where to donate", () => {
  it("shows every governorate with its count and filters with one click", async () => {
    mockApi({ "GET /places/": () => PLACES });
    renderPage(<WhereToDonatePage />, { path: "/en/where-to-donate" });
    const list = await screen.findByRole("navigation", { name: "Places by governorate" });
    expect(within(list).getAllByRole("button")).toHaveLength(28); // "All" + 27 governorates
    const all = await within(list).findByRole("button", { name: /All governorates\s*3/ }); // after the data loads
    expect(all.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(within(list).getByRole("button", { name: /Qena\s*1/ }));
    expect(await screen.findByText("1 places found")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Red Crescent – Qena Blood Bank" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Aswan Blood Transfusion Centre" })).toBeNull();
  });

  it("shows real centres' phone and 'call to confirm', and marks demo vans", async () => {
    mockApi({ "GET /places/": () => PLACES });
    renderPage(<WhereToDonatePage />, { path: "/ar/where-to-donate" });
    const centre = (await screen.findByRole("heading", { name: "مركز نقل الدم بأسوان" })).closest("article") as HTMLElement;
    expect(within(centre).getByText("اتصل للتأكد من المواعيد")).toBeTruthy();
    expect(within(centre).getByRole("link", { name: "0972303001" }).getAttribute("href")).toBe("tel:0972303001");
    expect(within(centre).getByRole("link", { name: "افتح في خرائط جوجل" })).toBeTruthy();
    expect(within(centre).getByRole("link", { name: "المصدر" })).toBeTruthy();
    expect(within(centre).queryByText("بيانات تجريبية للعرض فقط")).toBeNull();
    const van = screen.getByRole("heading", { name: "مركز الشباب – أسوان" }).closest("article") as HTMLElement;
    expect(within(van).getByText("بيانات تجريبية للعرض فقط")).toBeTruthy();
    expect(within(van).getByText("BB-MU-150")).toBeTruthy();
  });
});
