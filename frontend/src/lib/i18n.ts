// Two complete versions, never mixed: /en (LTR) and /ar (RTL).
export type Lang = "en" | "ar";

export const dict = {
  en: {
    brand: "Blood Bank",
    heroTitle: "Your blood can save a life today",
    heroText: "Register as a donor, find a verified place near you, and get a WhatsApp message only when your blood group is needed.",
    becomeDonor: "Become a donor",
    whereToDonate: "Where to donate",
    switchLang: "AR",
    apiStatus: "API status",
  },
  ar: {
    brand: "بنك الدم",
    heroTitle: "تبرّعك بالدم ينقذ حياة اليوم",
    heroText: "سجّل كمتبرع، واعثر على مكان موثّق قريب منك، وتصلك رسالة واتساب فقط عندما نحتاج فصيلتك.",
    becomeDonor: "سجّل كمتبرع",
    whereToDonate: "أماكن التبرع",
    switchLang: "EN",
    apiStatus: "حالة الخادم",
  },
} as const;

export const dirOf = (lang: Lang) => (lang === "ar" ? "rtl" : "ltr");
