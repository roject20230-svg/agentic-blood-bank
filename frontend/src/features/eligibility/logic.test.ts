/**
 * Eligibility rules (S-02). Same cases as backend/apps/donors/tests/test_eligibility.py,
 * so the website and the API can never disagree.
 */
import { describe, expect, it } from "vitest";
import { evaluateEligibility } from "./logic";
import type { EligibilityAnswers } from "./types";

const TODAY = new Date(2026, 11, 5); // 5 Dec 2026, local time

const answers = (overrides: Partial<EligibilityAnswers> = {}): EligibilityAnswers => ({
  age: 30,
  weight_kg: 70,
  last_donation: null,
  feels_well: true,
  antibiotics_last_7_days: false,
  recent: [],
  conditions: [],
  ...overrides,
});

describe("evaluateEligibility", () => {
  it("lets a healthy adult donate", () => {
    expect(evaluateEligibility(answers(), TODAY)).toEqual({ status: "eligible", reasons: [], next_eligible_date: null });
  });

  it("asks to wait 90 days after a donation and gives the date", () => {
    const result = evaluateEligibility(answers({ last_donation: "2026-11-05" }), TODAY);
    expect(result.status).toBe("temporary");
    expect(result.reasons).toEqual(["recentDonation"]);
    expect(result.next_eligible_date).toBe("2027-02-03");
  });

  it("asks a woman to wait 120 days after a donation (FR-59)", () => {
    const result = evaluateEligibility(answers({ last_donation: "2026-11-05", sex: "female" }), TODAY);
    expect(result.next_eligible_date).toBe("2027-03-05");
  });

  it("accepts a donation exactly 90 days ago", () => {
    expect(evaluateEligibility(answers({ last_donation: "2026-09-06" }), TODAY).status).toBe("eligible");
  });

  it("uses the latest date when every wait has a known end", () => {
    const result = evaluateEligibility(answers({ last_donation: "2026-12-01", antibiotics_last_7_days: true }), TODAY);
    expect(result.next_eligible_date).toBe("2027-03-01");
  });

  it("gives no date when one wait has no known end", () => {
    const result = evaluateEligibility(answers({ antibiotics_last_7_days: true, recent: ["tattoo"] }), TODAY);
    expect(result.status).toBe("temporary");
    expect(result.reasons).toEqual(["antibiotics", "tattoo"]);
    expect(result.next_eligible_date).toBeNull();
  });

  it.each([
    [{ age: 17 }, "underAge"],
    [{ weight_kg: 49 }, "underWeight"],
    [{ feels_well: false }, "notWell"],
    [{ recent: ["pregnancy" as const] }, "pregnancy"],
  ])("%o means waiting (%s)", (overrides, reason) => {
    const result = evaluateEligibility(answers(overrides), TODAY);
    expect(result.status).toBe("temporary");
    expect(result.reasons).toContain(reason);
  });

  it("long-term conditions and age over 60 mean ineligible, ahead of any wait", () => {
    const result = evaluateEligibility(answers({ age: 61, conditions: ["hepatitis"], feels_well: false }), TODAY);
    expect(result).toEqual({ status: "ineligible", reasons: ["condition", "overAge"], next_eligible_date: null });
  });

  it("treats the boundaries 18, 60 and 50 kg as eligible", () => {
    expect(evaluateEligibility(answers({ age: 18 }), TODAY).status).toBe("eligible");
    expect(evaluateEligibility(answers({ age: 60 }), TODAY).status).toBe("eligible");
    expect(evaluateEligibility(answers({ weight_kg: 50 }), TODAY).status).toBe("eligible");
  });
});
