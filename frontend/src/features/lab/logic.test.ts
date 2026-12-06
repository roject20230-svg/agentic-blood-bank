import { describe, expect, it } from "vitest";
import { daysSince, validateScreening, type ScreeningForm } from "./logic";

const negative = { hiv: "negative", hbv: "negative", hcv: "negative", syphilis: "negative", malaria: "negative" } as const;
const base: ScreeningForm = { markers: negative, confirmed_group: "O-", decision: "pass", discard_reason: "" };

describe("screening form rules", () => {
  it("accepts a clean pass", () => {
    expect(validateScreening(base)).toEqual({});
  });

  it("needs every marker and a group", () => {
    expect(validateScreening({ ...base, markers: { hiv: "negative" }, confirmed_group: null })).toEqual({ markers: "required", group: "groupRequired" });
  });

  it("never lets a reactive unit pass, and a discard needs a reason", () => {
    const reactive = { ...negative, hcv: "reactive" } as const;
    expect(validateScreening({ ...base, markers: reactive }).decision).toBe("reactiveNote");
    expect(validateScreening({ ...base, markers: reactive, decision: "discard" }).reason).toBe("reasonRequired");
    expect(validateScreening({ ...base, markers: reactive, decision: "discard", discard_reason: "HCV" })).toEqual({});
  });

  it("counts waiting days", () => {
    expect(daysSince("2026-12-04", new Date("2026-12-06T08:00:00"))).toBe(2);
  });
});
