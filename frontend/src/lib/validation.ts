/**
 * Pure validators shared by every form. Each returns `null` when valid or a
 * ValidationCode; the form translates the code with `t.validation[code]`, so
 * the same rule shows the right message in English and Arabic.
 * Rules mirror the backend (FR-07: national ID; password policy in settings).
 */

export type ValidationCode =
  | "required"
  | "email"
  | "phone"
  | "nationalId"
  | "nationalIdAge"
  | "passwordShort"
  | "passwordWeak"
  | "passwordMatch"
  | "number"
  | "range"
  | "vanCode"
  | "requestCode"
  | "consent"
  | "dateFuture"
  | "datePast"
  | "minLength";

export type Validator<V> = (value: V) => ValidationCode | null;

/** Normalise Arabic-Indic digits (٠-٩) to 0-9: users may type either. */
export function toLatinDigits(value: string): string {
  return value.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
}

export const required: Validator<string> = (v) => (v.trim() ? null : "required");

export const minLength =
  (min: number): Validator<string> =>
  (v) =>
    v.trim().length >= min ? null : "minLength";

export const email: Validator<string> = (v) => (!v.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? null : "email");

/** Egyptian mobile: 01[0125] + 8 digits; accepts +20 / 0020 prefixes, spaces and dashes. */
export function normalizeEgyptianMobile(value: string): string {
  const digits = toLatinDigits(value).replace(/[\s-]/g, "");
  return digits.replace(/^(\+20|0020)/, "0");
}

export const egyptianMobile: Validator<string> = (v) => (/^01[0125]\d{8}$/.test(normalizeEgyptianMobile(v)) ? null : "phone");

/**
 * Read the birth date encoded in an Egyptian national ID:
 * C YYMMDD GG SSSS K — C is the century (2 = 1900s, 3 = 2000s).
 * @returns the birth date, or null if the ID is malformed.
 */
export function birthDateFromNationalId(id: string): Date | null {
  const value = toLatinDigits(id).trim();
  if (!/^[23]\d{13}$/.test(value)) return null;
  const century = value[0] === "2" ? 1900 : 2000;
  const year = century + Number(value.slice(1, 3));
  const month = Number(value.slice(3, 5));
  const day = Number(value.slice(5, 7));
  const date = new Date(Date.UTC(year, month - 1, day));
  const valid = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return valid ? date : null;
}

/** Age in whole years on `today`. */
export function ageOn(birth: Date, today: Date = new Date()): number {
  let age = today.getUTCFullYear() - birth.getUTCFullYear();
  const beforeBirthday =
    today.getUTCMonth() < birth.getUTCMonth() ||
    (today.getUTCMonth() === birth.getUTCMonth() && today.getUTCDate() < birth.getUTCDate());
  if (beforeBirthday) age -= 1;
  return age;
}

export const nationalId: Validator<string> = (v) => (birthDateFromNationalId(v) ? null : "nationalId");

/** Donors must be 18-60 (checked from the ID so the two can never disagree). */
export const donorAgeFromNationalId: Validator<string> = (v) => {
  const birth = birthDateFromNationalId(v);
  if (!birth) return "nationalId";
  const age = ageOn(birth);
  return age >= 18 && age <= 60 ? null : "nationalIdAge";
};

/** Same policy as Django: ≥ 10 characters, not only digits, letters and digits mixed. */
export const password: Validator<string> = (v) => {
  if (v.length < 10) return "passwordShort";
  if (!/[A-Za-z؀-ۿ]/.test(v) || !/\d/.test(v)) return "passwordWeak";
  return null;
};

export const numberInRange =
  (min: number, max: number): Validator<string> =>
  (v) => {
    const n = Number(toLatinDigits(v));
    if (!v.trim() || Number.isNaN(n)) return "number";
    return n >= min && n <= max ? null : "range";
  };

/** Official mobile-unit code printed on every van: BB-MU-123. */
export const VAN_CODE = /^BB-MU-\d{3}$/;
export const vanCode: Validator<string> = (v) => (VAN_CODE.test(normalizeCode(v)) ? null : "vanCode");

/** Urgent request tracking code: UR-2026-00042. */
export const REQUEST_CODE = /^UR-\d{4}-\d{5}$/;
export const requestCode: Validator<string> = (v) => (REQUEST_CODE.test(normalizeCode(v)) ? null : "requestCode");

/** Upper-case, Latin digits, no spaces: what people type vs. the canonical code. */
export function normalizeCode(value: string): string {
  return toLatinDigits(value).trim().toUpperCase().replace(/\s+/g, "");
}

/** Run validators in order and return the first error. */
export function firstError<V>(value: V, ...validators: Validator<V>[]): ValidationCode | null {
  for (const validate of validators) {
    const code = validate(value);
    if (code) return code;
  }
  return null;
}
