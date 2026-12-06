/** Pure helpers of the admin screens (unit-tested in logic.test.ts). */
import type { MonthRow, Threshold } from "./types";

/** 0.834 → 83 (whole percent); null stays null. */
export const percent = (rate: number | null): number | null => (rate === null ? null : Math.round(rate * 100));

/** Column totals of the monthly report. */
export function reportTotals(rows: readonly MonthRow[]): Omit<MonthRow, "month"> {
  return rows.reduce(
    (sum, r) => ({
      donations: sum.donations + r.donations,
      used: sum.used + r.used,
      discarded: sum.discarded + r.discarded,
      expired: sum.expired + r.expired,
    }),
    { donations: 0, used: 0, discarded: 0, expired: 0 },
  );
}

/** "2026-11" → a localised "Nov 2026" label. */
export function monthLabel(month: string, locale: string): string {
  const [y = 1970, m = 1] = month.split("-").map(Number);
  return new Intl.DateTimeFormat(locale, { month: "short", year: "numeric" }).format(new Date(y, m - 1, 1));
}

/** Groups whose "low" level is not above "critical" (the API refuses them too). */
export function badThresholds(rows: readonly Threshold[]): string[] {
  return rows.filter((r) => r.low_below <= r.critical_below).map((r) => r.blood_group);
}

/** Save a downloaded file in the browser. */
export function saveFile(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

/** A van is "official" only when active and its registration is still valid. */
export function vanState(van: { is_active: boolean; registration_valid_until: string }, today: string): "active" | "inactive" | "expired" {
  if (!van.is_active) return "inactive";
  return van.registration_valid_until < today ? "expired" : "active";
}
