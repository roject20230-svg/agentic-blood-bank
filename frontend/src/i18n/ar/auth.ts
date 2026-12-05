/** Arabic strings: S-04 Log in and S-05 Forgot password. */
import type { auth as en } from "../en/auth";
import type { DeepStrings } from "../types";

export const auth: DeepStrings<typeof en> = {
  login: {
    title: "تسجيل الدخول",
    lead: "للمتبرّعين وفرق المستشفيات وفريق بنك الدم.",
    username: "اسم المستخدم",
    password: "كلمة المرور",
    submit: "تسجيل الدخول",
    submitting: "جارٍ تسجيل الدخول…",
    forgot: "نسيت كلمة المرور؟",
    noAccount: "لست متبرّعًا بعد؟",
    signup: "سجّل كمتبرّع",
    invalid: "اسم المستخدم أو كلمة المرور غير صحيحة.",
    throttled: "محاولات كثيرة. يُرجى الانتظار دقيقة ثم المحاولة مرة أخرى.",
    welcome: "مرحبًا بعودتك، {name}",
    demoTitle: "حسابات تجريبية (وضع المحاكاة)",
    demoText: "اسم المستخدم donor أو staff أو lab أو hospital أو admin، مع كلمة المرور {password}.",
  },
  logout: {
    done: "تم تسجيل خروجك.",
  },
  forgot: {
    title: "نسيت كلمة المرور؟",
    lead: "أدخِل البريد الإلكتروني المسجّل في حسابك وسنرسل إليك رابطًا لإعادة التعيين.",
    email: "البريد الإلكتروني",
    submit: "أرسل رابط إعادة التعيين",
    submitting: "جارٍ الإرسال…",
    sentTitle: "تحقّق من بريدك الإلكتروني",
    sentText: "إذا كان هناك حساب مرتبط بالبريد {email}، فرابط إعادة التعيين في طريقه إليك. يعمل الرابط لمدة 30 دقيقة.",
    back: "العودة إلى تسجيل الدخول",
  },
};
