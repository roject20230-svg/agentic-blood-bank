import { describe, expect, it } from "vitest";
import { dayFromToday, hhmm, litres, waitProgress } from "./logic";

describe("donor dashboard helpers", () => {
  const today = new Date("2026-12-06T10:00:00");

  it("measures the 90-day wait", () => {
    expect(waitProgress(null, today)).toBe(1);
    expect(waitProgress("2026-11-06", today)).toBeCloseTo(30 / 90);
    expect(waitProgress("2026-01-01", today)).toBe(1);
  });

  it("formats times, pauses and volumes", () => {
    expect(hhmm("22:00:00")).toBe("22:00");
    expect(hhmm(null)).toBe("");
    expect(dayFromToday(7, today)).toBe("2026-12-13");
    expect(litres(1350)).toBe("1.4");
  });
});
