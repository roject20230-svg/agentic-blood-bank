/** Arabic strings: S-07 Verify a van. */
import type { van as en } from "../en/van";
import type { DeepStrings } from "../types";

export const van: DeepStrings<typeof en> = {
  title: "تحقّق من عربة",
  lead: "قبل التبرع في عربة متنقلة، تأكّد من أنها إحدى عرباتنا الرسمية.",
  form: {
    label: "رمز العربة",
    hint: "مكتوب على جانب العربة وعلى بطاقات الفريق.",
    placeholder: "BB-MU-014",
    submit: "تحقّق",
    scan: "امسح رمز QR",
    checking: "جارٍ التحقق…",
  },
  scanner: {
    title: "امسح رمز QR الموجود على العربة",
    text: "وجّه الكاميرا نحو رمز QR على العربة.",
    denied: "تعذّر استخدام الكاميرا. يُرجى كتابة الرمز بدلًا من ذلك.",
    cancel: "إلغاء",
  },
  verified: {
    title: "عربة رسمية",
    text: "هذه إحدى عرباتنا المتنقلة المسجّلة، ويمكنك التبرع فيها بأمان.",
    unit: "الوحدة",
    plate: "رقم اللوحة",
    location: "الموقع",
    schedule: "الموعد",
    validUntil: "التسجيل ساري حتى",
    team: "قائد الفريق",
  },
  notRegistered: {
    title: "هذه العربة غير مسجّلة",
    text: "يُرجى عدم التبرع هنا. جمع الدم بطريقة غير رسمية قد يكون غير آمن لك وللمرضى.",
    report: "أبلِغ عن هذه العربة",
  },
  report: {
    title: "الإبلاغ عن عربة غير مسجّلة",
    lead: "يصل بلاغك إلى فريقنا، الذي يُبلغ الجهات المختصة عند الحاجة.",
    location: "أين رأيتها؟",
    locationHint: "الشارع أو المنطقة أو معلم قريب.",
    details: "ماذا لاحظت؟",
    detailsPlaceholder: "لون العربة، رقم اللوحة، ما الذي طلبوه…",
    phone: "رقم هاتفك",
    phoneHint: "اختياري، فقط إذا كنت ترغب في أن نتصل بك.",
    submit: "أرسل البلاغ",
    submitting: "جارٍ الإرسال…",
    sentTitle: "شكرًا لك، تم استلام البلاغ",
    sentText: "الرقم المرجعي {reference}. سيراجعه فريقنا اليوم.",
    toast: "تم إرسال البلاغ",
  },
};
