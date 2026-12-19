/**
 * Donor eligibility rules (S-02). Pure function so the same rules can be
 * unit-tested; apps/donors/eligibility.py implements exactly the same rules.
 *
 * Simplified public guidance only; staff do the medical check on the day:
 * - age 18-60, weight ≥ 50 kg;
 * - 90 days between whole-blood donations for men, 120 for women (FR-59);
 * - feel well today; 7 days after antibiotics;
 * - 6 months after tattoo/piercing/cupping, surgery, pregnancy; 12 months after malaria-area travel;
 * - some long-term conditions mean never (heart disease, hepatitis B/C, HIV, cancer, bleeding disorder).
 */
import { addDays, toIsoDay } from "@/lib/dates";
import type { EligibilityAnswers, EligibilityResult, ReasonCode } from "./types";

export const MIN_AGE = 18;
export const MAX_AGE = 60;
export const MIN_WEIGHT_KG = 50;
export const DAYS_BETWEEN_DONATIONS = 90;
export const DAYS_BETWEEN_DONATIONS_FEMALE = 120;
export const DAYS_AFTER_ANTIBIOTICS = 7;

interface Wait {
  reason: ReasonCode;
  /** Known end date, or null when we cannot compute it. */
  until: Date | null;
}

/**
 * Decide whether someone may donate.
 * @param answers - the questionnaire answers.
 * @param today - injectable "now" for tests.
 * @returns status, the reasons behind it, and the next eligible date when known.
 */
export function evaluateEligibility(answers: EligibilityAnswers, today: Date = new Date()): EligibilityResult {
  const never: ReasonCode[] = [];
  const waits: Wait[] = [];

  if (answers.conditions.length > 0) never.push("condition");
  if (answers.age > MAX_AGE) never.push("overAge");
  if (answers.age < MIN_AGE) waits.push({ reason: "underAge", until: null });
  if (answers.weight_kg < MIN_WEIGHT_KG) waits.push({ reason: "underWeight", until: null });

  if (answers.last_donation) {
    const nextDonation = addDays(
      new Date(`${answers.last_donation}T00:00:00`),
      answers.sex === "female" ? DAYS_BETWEEN_DONATIONS_FEMALE : DAYS_BETWEEN_DONATIONS,
    );
    if (nextDonation > today) waits.push({ reason: "recentDonation", until: nextDonation });
  }
  if (!answers.feels_well) waits.push({ reason: "notWell", until: null });
  if (answers.antibiotics_last_7_days) waits.push({ reason: "antibiotics", until: addDays(today, DAYS_AFTER_ANTIBIOTICS) });
  answers.recent.forEach((event) => waits.push({ reason: event, until: null }));

  if (never.length > 0) return { status: "ineligible", reasons: never, next_eligible_date: null };
  if (waits.length === 0) return { status: "eligible", reasons: [], next_eligible_date: null };

  const allDated = waits.every((wait) => wait.until !== null);
  const latest = allDated ? new Date(Math.max(...waits.map((wait) => wait.until?.getTime() ?? 0))) : null;
  return {
    status: "temporary",
    reasons: waits.map((wait) => wait.reason),
    next_eligible_date: latest ? toIsoDay(latest) : null,
  };
}
