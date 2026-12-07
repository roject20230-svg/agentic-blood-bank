/** Arabic strings (MSA): AI agents decision log (S-57) and the website assistant (FR-61). */
import type { agents as en } from "../en/agents";
import type { DeepStrings } from "../types";

export const agents: DeepStrings<typeof en> = {
  page: {
    title: "الوكلاء الأذكياء",
    lead: "ما رآه الوكلاء وما قرروه اليوم. الوكلاء يقترحون فقط: كل رسالة للمتبرعين تنتظر موافقتك.",
    none: "لم يعمل الوكلاء بعد. يعملون كل صباح بعد حساب التوقعات.",
    briefing: "الملخص اليومي",
    ranAt: "تشغيل يوم {date}",
    writtenBy: "كتبه",
    providers: { groq: "نموذج Groq", gemini: "نموذج Gemini", ollama: "نموذج محلي (Ollama)", template: "قواعد مكتوبة (بدون نموذج لغوي)" },
    sources: { github_actions: "يوميًا (GitHub Actions)", local: "أمر محلي" },
    decisions: "القرارات",
    columns: { agent: "الوكيل", group: "الفصيلة", level: "الخطورة", action: "الإجراء", reason: "السبب" },
    agentNames: { inventory_watch: "مراقبة المخزون", donor_outreach: "التواصل مع المتبرعين", reports: "التقارير" },
    levels: { critical: "حرج", high: "مرتفع", medium: "متابعة", ok: "آمن" },
    actions: { propose_outreach: "اقترح تواصلًا", notify_staff: "نبّه الموظفين", note: "ملاحظة فقط" },
    openOutreach: "مراجعة",
    history: "تشغيلات سابقة",
    decisionsCount: "{count} قرار",
    howTitle: "كيف يعمل الوكلاء",
    how:
      "يحوّل وكيل مراقبة المخزون الكميات إلى عدد الأيام التي تكفيها حسب التوقعات، ويكتشف الوحدات التي ستنتهي صلاحيتها دون استخدام. ويقترح وكيل التواصل حملات للفصائل المعرضة للنقص، ويختار النظام المتبرعين الموافقين والمؤهلين. ويكتب وكيل التقارير هذا الملخص. ويوافق إنسان على كل رسالة.",
  },
  assistant: {
    open: "اسأل المساعد",
    close: "إغلاق المساعد",
    title: "مساعد بنك الدم",
    intro: "مرحبًا! اسألني عن التبرع بالدم أو أماكن التبرع أو العربات أو الطلبات العاجلة.",
    placeholder: "اكتب سؤالك…",
    send: "إرسال",
    thinking: "جارٍ التفكير…",
    error: "عذرًا، لا أستطيع الإجابة الآن. حاول مرة أخرى.",
    privacy: "لا تكتب أسماء أو أرقام هواتف أو أرقامًا قومية. في الطوارئ الطبية اتصل بـ ١٢٣.",
    suggestions: ["من يستطيع التبرع؟", "أين أتبرع اليوم؟", "هل فصيلة O سالب مطلوبة الآن؟", "كيف أتحقق من عربة؟"],
    you: "أنت",
    bot: "المساعد",
    links: {
      eligibility: "هل يمكنني التبرع؟",
      whereToDonate: "أماكن التبرع",
      verifyVan: "التحقق من عربة",
      urgentRequest: "طلب دم عاجل",
      donorSignup: "سجّل كمتبرّع",
      privacy: "الخصوصية",
    },
  },
} as const;
