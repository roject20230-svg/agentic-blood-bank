/**
 * Egypt's 27 governorates (reference data, not mock data): used in donor
 * registration and place filters. `id` is a stable slug the API also uses.
 */
import type { Localized } from "@/i18n";

export interface Governorate {
  id: string;
  name: Localized;
}

export const GOVERNORATES: readonly Governorate[] = [
  { id: "cairo", name: { en: "Cairo", ar: "القاهرة" } },
  { id: "giza", name: { en: "Giza", ar: "الجيزة" } },
  { id: "alexandria", name: { en: "Alexandria", ar: "الإسكندرية" } },
  { id: "qalyubia", name: { en: "Qalyubia", ar: "القليوبية" } },
  { id: "sharqia", name: { en: "Sharqia", ar: "الشرقية" } },
  { id: "dakahlia", name: { en: "Dakahlia", ar: "الدقهلية" } },
  { id: "gharbia", name: { en: "Gharbia", ar: "الغربية" } },
  { id: "monufia", name: { en: "Monufia", ar: "المنوفية" } },
  { id: "beheira", name: { en: "Beheira", ar: "البحيرة" } },
  { id: "kafr-el-sheikh", name: { en: "Kafr El Sheikh", ar: "كفر الشيخ" } },
  { id: "damietta", name: { en: "Damietta", ar: "دمياط" } },
  { id: "port-said", name: { en: "Port Said", ar: "بورسعيد" } },
  { id: "ismailia", name: { en: "Ismailia", ar: "الإسماعيلية" } },
  { id: "suez", name: { en: "Suez", ar: "السويس" } },
  { id: "north-sinai", name: { en: "North Sinai", ar: "شمال سيناء" } },
  { id: "south-sinai", name: { en: "South Sinai", ar: "جنوب سيناء" } },
  { id: "faiyum", name: { en: "Faiyum", ar: "الفيوم" } },
  { id: "beni-suef", name: { en: "Beni Suef", ar: "بني سويف" } },
  { id: "minya", name: { en: "Minya", ar: "المنيا" } },
  { id: "asyut", name: { en: "Asyut", ar: "أسيوط" } },
  { id: "sohag", name: { en: "Sohag", ar: "سوهاج" } },
  { id: "qena", name: { en: "Qena", ar: "قنا" } },
  { id: "luxor", name: { en: "Luxor", ar: "الأقصر" } },
  { id: "aswan", name: { en: "Aswan", ar: "أسوان" } },
  { id: "red-sea", name: { en: "Red Sea", ar: "البحر الأحمر" } },
  { id: "new-valley", name: { en: "New Valley", ar: "الوادي الجديد" } },
  { id: "matrouh", name: { en: "Matrouh", ar: "مطروح" } },
];

/** Find a governorate by id. */
export function governorateById(id: string): Governorate | undefined {
  return GOVERNORATES.find((g) => g.id === id);
}
