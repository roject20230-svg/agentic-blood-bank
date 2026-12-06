import { describe, expect, it } from "vitest";
import { badThresholds, monthLabel, percent, reportTotals, vanState } from "./logic";

describe("admin helpers", () => {
  it("formats rates and months", () => {
    expect(percent(0.834)).toBe(83);
    expect(percent(null)).toBeNull();
    expect(monthLabel("2026-11", "en-GB")).toBe("Nov 2026");
  });

  it("totals the report", () => {
    const rows = [
      { month: "2026-10", donations: 3, used: 10, discarded: 1, expired: 0 },
      { month: "2026-11", donations: 2, used: 5, discarded: 0, expired: 2 },
    ];
    expect(reportTotals(rows)).toEqual({ donations: 5, used: 15, discarded: 1, expired: 2 });
  });

  it("checks thresholds and vans", () => {
    expect(badThresholds([{ blood_group: "A+", critical_below: 10, low_below: 10 }, { blood_group: "O-", critical_below: 5, low_below: 9 }])).toEqual(["A+"]);
    expect(vanState({ is_active: true, registration_valid_until: "2026-01-01" }, "2026-12-06")).toBe("expired");
    expect(vanState({ is_active: false, registration_valid_until: "2027-01-01" }, "2026-12-06")).toBe("inactive");
    expect(vanState({ is_active: true, registration_valid_until: "2027-01-01" }, "2026-12-06")).toBe("active");
  });
});
