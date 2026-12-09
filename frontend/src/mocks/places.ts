/**
 * MOCK DATA (synthetic) for Phase 2: the main centre and this week's mobile-unit
 * visits. Dates are generated relative to today so the demo always looks live.
 * Used only with VITE_USE_MOCKS=true; the real data is GET /api/places/ (`manage.py seed`).
 */
import type { Place } from "@/features/where-to-donate/types";
import { addDays, toIsoDay } from "@/lib/dates";

const day = (offset: number) => toIsoDay(addDays(new Date(), offset));

type BasePlace = Omit<Place, "type" | "phone" | "source_url" | "is_demo" | "coords_precision" | "maps_url" | "needs">;

/** Every mock place is synthetic demo data, like the seeded ones. */
const demo = (place: BasePlace): Place => ({
  ...place,
  type: place.kind === "centre" ? "main_centre" : "mobile_van",
  phone: "",
  source_url: "",
  is_demo: true,
  coords_precision: "exact",
  maps_url: `https://www.google.com/maps/search/?api=1&query=${place.lat}%2C${place.lng}`,
  needs: [],
});

const BASE: readonly BasePlace[] = [
  {
    id: "centre",
    kind: "centre",
    code: null,
    name: { en: "Main Blood Bank Centre", ar: "المركز الرئيسي لبنك الدم" },
    address: { en: "Makram Ebeid St, Nasr City, Cairo", ar: "شارع مكرم عبيد، مدينة نصر، القاهرة" },
    governorate: "cairo",
    lat: 30.0561,
    lng: 31.3401,
    opens: "09:00",
    closes: "21:00",
    date: null,
  },
  {
    id: "mu-014-cu",
    kind: "mobile",
    code: "BB-MU-014",
    name: { en: "Cairo University, main gate", ar: "جامعة القاهرة، البوابة الرئيسية" },
    address: { en: "University St, Giza", ar: "شارع الجامعة، الجيزة" },
    governorate: "giza",
    lat: 30.0262,
    lng: 31.2081,
    opens: "10:00",
    closes: "16:00",
    date: day(0),
  },
  {
    id: "mu-021-cs",
    kind: "mobile",
    code: "BB-MU-021",
    name: { en: "City Stars mall, gate 3", ar: "سيتي ستارز، البوابة 3" },
    address: { en: "Omar Ibn El Khattab St, Nasr City, Cairo", ar: "شارع عمر بن الخطاب، مدينة نصر، القاهرة" },
    governorate: "cairo",
    lat: 30.0726,
    lng: 31.346,
    opens: "12:00",
    closes: "20:00",
    date: day(0),
  },
  {
    id: "mu-007-asu",
    kind: "mobile",
    code: "BB-MU-007",
    name: { en: "Ain Shams University", ar: "جامعة عين شمس" },
    address: { en: "El Khalifa El Maamoun St, Abbassia, Cairo", ar: "شارع الخليفة المأمون، العباسية، القاهرة" },
    governorate: "cairo",
    lat: 30.0766,
    lng: 31.2845,
    opens: "09:00",
    closes: "15:00",
    date: day(1),
  },
  {
    id: "mu-033-maadi",
    kind: "mobile",
    code: "BB-MU-033",
    name: { en: "Maadi Sporting Club", ar: "نادي المعادي الرياضي" },
    address: { en: "Road 15, Maadi, Cairo", ar: "شارع 15، المعادي، القاهرة" },
    governorate: "cairo",
    lat: 29.959,
    lng: 31.2585,
    opens: "16:00",
    closes: "21:00",
    date: day(2),
  },
  {
    id: "mu-018-zayed",
    kind: "mobile",
    code: "BB-MU-018",
    name: { en: "Arkan Plaza, Sheikh Zayed", ar: "أركان بلازا، الشيخ زايد" },
    address: { en: "26th of July Corridor, Sheikh Zayed, Giza", ar: "محور 26 يوليو، الشيخ زايد، الجيزة" },
    governorate: "giza",
    lat: 30.027,
    lng: 30.993,
    opens: "13:00",
    closes: "19:00",
    date: day(3),
  },
  {
    id: "mu-042-alex",
    kind: "mobile",
    code: "BB-MU-042",
    name: { en: "Alexandria University", ar: "جامعة الإسكندرية" },
    address: { en: "El Shatby, Alexandria", ar: "الشاطبي، الإسكندرية" },
    governorate: "alexandria",
    lat: 31.2096,
    lng: 29.9093,
    opens: "10:00",
    closes: "16:00",
    date: day(4),
  },
  {
    id: "mu-009-scu",
    kind: "mobile",
    code: "BB-MU-009",
    name: { en: "Suez Canal University", ar: "جامعة قناة السويس" },
    address: { en: "Ring Road, Ismailia", ar: "الطريق الدائري، الإسماعيلية" },
    governorate: "ismailia",
    lat: 30.6198,
    lng: 32.2717,
    opens: "10:00",
    closes: "15:00",
    date: day(5),
  },
  {
    id: "mu-027-su",
    kind: "mobile",
    code: "BB-MU-027",
    name: { en: "Sinai University, Arish campus", ar: "جامعة سيناء، فرع العريش" },
    address: { en: "El Masaeed, Arish, North Sinai", ar: "المساعيد، العريش، شمال سيناء" },
    governorate: "north-sinai",
    lat: 31.131,
    lng: 33.798,
    opens: "09:00",
    closes: "14:00",
    date: day(6),
  },
];

export const MOCK_PLACES: readonly Place[] = BASE.map(demo);
