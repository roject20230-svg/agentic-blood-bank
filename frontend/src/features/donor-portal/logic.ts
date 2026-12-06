/** Pure helpers of the donor dashboard (unit-tested in logic.test.ts). */
import { addDays, toIsoDay } from "@/lib/dates";

/** Days between whole-blood donations (same rule as the backend, FR-10 / S-10). */
export const DAYS_BETWEEN_DONATIONS = 90;

/** Share of the 90-day wait already done (0–1); 1 when the donor may donate. */
export function waitProgress(lastDonation: string | null, today: Date = new Date()): number {
  if (!lastDonation) return 1;
  const last = new Date(`${lastDonation}T00:00:00`);
  const start = new Date(today);
  start.setHours(0, 0, 0, 0);
  const days = Math.round((start.getTime() - last.getTime()) / 86_400_000);
  return Math.min(1, Math.max(0, days / DAYS_BETWEEN_DONATIONS));
}

/** "HH:MM:SS" from the API → "HH:MM" for <input type="time">. */
export function hhmm(value: string | null): string {
  return value ? value.slice(0, 5) : "";
}

/** ISO day `days` from today (pause shortcuts). */
export function dayFromToday(days: number, today: Date = new Date()): string {
  return toIsoDay(addDays(today, days));
}

/** Litres with one decimal from millilitres (450 ml → "0.5"). */
export function litres(ml: number): string {
  return (Math.round(ml / 100) / 10).toFixed(1);
}
