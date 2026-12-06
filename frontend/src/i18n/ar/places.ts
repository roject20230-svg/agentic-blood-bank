/** Arabic strings: S-06 Where to donate. */
import type { places as en } from "../en/places";
import type { DeepStrings } from "../types";

export const places: DeepStrings<typeof en> = {
  title: "أماكن التبرع",
  lead: "مركزنا الرئيسي مفتوح يوميًا، وتزور عرباتنا المتنقلة الرسمية الجامعات والمراكز التجارية والأندية. تحقّق من رمز العربة قبل التبرع.",
  filters: {
    label: "تصفية الأماكن",
    type: "النوع",
    all: "الكل",
    centre: "المركز الرئيسي",
    mobile: "العربات المتنقلة",
    when: "الموعد",
    today: "اليوم",
    week: "هذا الأسبوع",
    any: "أي يوم",
    governorate: "المحافظة",
    allGovernorates: "كل المحافظات",
    search: "بحث",
    searchPlaceholder: "الاسم أو المنطقة، مثل مدينة نصر",
    clear: "مسح عوامل التصفية",
  },
  results: "عدد الأماكن: {count}",
  groupNote: "فصيلة دمك: {group}. تستقبل جميع الأماكن الرسمية كل الفصائل. أحضِر بطاقة الرقم القومي.",
  empty: {
    title: "لا توجد أماكن تطابق عوامل التصفية",
    text: "جرّب يومًا أو محافظة أخرى، أو امسح عوامل التصفية.",
  },
  kind: {
    centre: "المركز الرئيسي",
    mobile: "عربة متنقلة",
  },
  status: {
    open: "مفتوح الآن",
    today: "لاحقًا اليوم",
    upcoming: "قريبًا",
    closed: "مغلق الآن",
  },
  everyDay: "يوميًا {hours}",
  schedule: "{date} · {hours}",
  code: "رمز العربة",
  view: {
    label: "طريقة العرض",
    list: "قائمة",
    map: "خريطة",
  },
  mapLabel: "خريطة أماكن التبرع",
  mapLoading: "جارٍ تحميل الخريطة…",
  verifyHint: "تحقّق من رمز هذه العربة قبل التبرع.",
  verify: "تحقّق من هذه العربة",
};
