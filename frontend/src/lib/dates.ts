/**
 * Date helpers. Dates travel as ISO strings ("2026-12-05" or full ISO
 * timestamps); these format them for the current language (Arabic uses
 * Arabic-Indic digits and month names) and do the little arithmetic we need.
 */
import { INTL_LOCALE } from "@/i18n/format";
import type { Lang } from "@/i18n/lang";

/** "Saturday 5 December" style date. */
export function formatDate(value: string | Date, lang: Lang, options: Intl.DateTimeFormatOptions = {}): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat(INTL_LOCALE[lang], { weekday: "long", day: "numeric", month: "long", ...options }).format(date);
}

/** "09:00" (24h, as printed on schedules). */
export function formatTime(value: string | Date, lang: Lang): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat(INTL_LOCALE[lang], { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(date);
}

/** "3 minutes ago" / "منذ 3 دقائق". */
export function formatRelative(value: string | Date, lang: Lang, now: Date = new Date()): string {
  const date = typeof value === "string" ? new Date(value) : value;
  const seconds = Math.round((date.getTime() - now.getTime()) / 1000);
  const rtf = new Intl.RelativeTimeFormat(INTL_LOCALE[lang], { numeric: "auto" });
  const abs = Math.abs(seconds);
  if (abs < 60) return rtf.format(seconds, "second");
  if (abs < 3600) return rtf.format(Math.round(seconds / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(seconds / 3600), "hour");
  return rtf.format(Math.round(seconds / 86400), "day");
}

/** Local calendar date as "YYYY-MM-DD" (for <input type="date"> and comparisons). */
export function toIsoDay(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** `date` plus `days` (negative to go back). */
export function addDays(date: Date, days: number): Date {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

/** A Date at today's date with the given "HH:MM" time. */
export function atTime(day: Date, hhmm: string): Date {
  const [h = 0, m = 0] = hhmm.split(":").map(Number);
  const copy = new Date(day);
  copy.setHours(h, m, 0, 0);
  return copy;
}
