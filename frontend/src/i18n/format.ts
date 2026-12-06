/**
 * Small formatting helpers for translated strings and numbers.
 */
import type { Lang } from "./lang";

/**
 * Replace `{name}` placeholders: `interpolate("© {year}", { year: 2026 })`.
 * Unknown placeholders are left untouched so missing data is visible, not silent.
 */
export function interpolate(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}

/** Locale used by Intl for each language (Egypt for Arabic: our users and digits). */
export const INTL_LOCALE: Record<Lang, string> = { en: "en-GB", ar: "ar-EG" };

/** Format a number for the given language (Arabic uses Arabic-Indic digits). */
export function formatNumber(value: number, lang: Lang, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(INTL_LOCALE[lang], options).format(value);
}

/**
 * "09:00–21:00" wrapped in a Unicode left-to-right isolate (LRI … PDI), so the
 * range keeps its order inside Arabic sentences instead of being flipped by the
 * bidi algorithm ("21:00–09:00").
 */
export function timeRange(from: string, to: string): string {
  return `⁦${from.slice(0, 5)}–${to.slice(0, 5)}⁩`;
}
