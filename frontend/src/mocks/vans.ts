/**
 * MOCK DATA (synthetic): the registry of official mobile units.
 * Codes match the visits in mocks/places.ts; two vans have no visit this week.
 */
import type { Localized } from "@/i18n";

export interface MockVan {
  code: string;
  plate: string;
  teamLeader: Localized;
  validUntil: string;
}

export const MOCK_VANS: readonly MockVan[] = [
  { code: "BB-MU-007", plate: "ب ن ق 4521", teamLeader: { en: "Dr. Mona Adel", ar: "د. منى عادل" }, validUntil: "2027-06-30" },
  { code: "BB-MU-009", plate: "س ع د 7310", teamLeader: { en: "Dr. Ahmed Samir", ar: "د. أحمد سمير" }, validUntil: "2027-03-31" },
  { code: "BB-MU-014", plate: "ق ل م 1184", teamLeader: { en: "Dr. Heba Mostafa", ar: "د. هبة مصطفى" }, validUntil: "2027-09-30" },
  { code: "BB-MU-018", plate: "ط ر ي 6602", teamLeader: { en: "Dr. Youssef Ali", ar: "د. يوسف علي" }, validUntil: "2027-01-31" },
  { code: "BB-MU-021", plate: "م ص ر 3947", teamLeader: { en: "Dr. Dina Kamal", ar: "د. دينا كمال" }, validUntil: "2027-12-31" },
  { code: "BB-MU-027", plate: "س ي ن 2026", teamLeader: { en: "Dr. Tarek Fouad", ar: "د. طارق فؤاد" }, validUntil: "2027-08-31" },
  { code: "BB-MU-033", plate: "ن ي ل 5150", teamLeader: { en: "Dr. Rania Saad", ar: "د. رانيا سعد" }, validUntil: "2027-05-31" },
  { code: "BB-MU-042", plate: "ب ح ر 8820", teamLeader: { en: "Dr. Khaled Morsy", ar: "د. خالد مرسي" }, validUntil: "2027-04-30" },
  { code: "BB-MU-001", plate: "د م ج 1001", teamLeader: { en: "Dr. Laila Hany", ar: "د. ليلى هاني" }, validUntil: "2027-02-28" },
  { code: "BB-MU-003", plate: "ع و ن 3003", teamLeader: { en: "Dr. Mahmoud Reda", ar: "د. محمود رضا" }, validUntil: "2027-07-31" },
];
