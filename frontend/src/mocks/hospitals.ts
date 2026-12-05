/** MOCK DATA (synthetic): hospitals allowed to send urgent requests. */
import type { Hospital } from "@/features/urgent-request/types";

export const MOCK_HOSPITALS: readonly Hospital[] = [
  { id: "kasr-alainy", name: { en: "Kasr Al Ainy University Hospital", ar: "مستشفى قصر العيني الجامعي" } },
  { id: "ain-shams", name: { en: "Ain Shams University Hospital", ar: "مستشفى عين شمس الجامعي" } },
  { id: "nasser-institute", name: { en: "Nasser Institute Hospital", ar: "مستشفى معهد ناصر" } },
  { id: "el-sahel", name: { en: "El Sahel Teaching Hospital", ar: "مستشفى الساحل التعليمي" } },
  { id: "national-cancer", name: { en: "National Cancer Institute", ar: "المعهد القومي للأورام" } },
  { id: "arish-general", name: { en: "El Arish General Hospital", ar: "مستشفى العريش العام" } },
];
