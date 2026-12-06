/**
 * Compatibility panel (S-01). The table below is the exact body the API returns
 * (backend test: apps/core/tests/test_compatibility_api.py checks the same rule).
 */
import { describe, expect, it } from "vitest";
import { compatibilityView, groupHighlight, type CompatibilityTable } from "./compatLogic";

const TABLE: CompatibilityTable = {
  groups: ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"],
  receive_from: {
    "O-": ["O-"],
    "O+": ["O+", "O-"],
    "A-": ["A-", "O-"],
    "A+": ["A+", "A-", "O+", "O-"],
    "B-": ["B-", "O-"],
    "B+": ["B+", "B-", "O+", "O-"],
    "AB-": ["AB-", "A-", "B-", "O-"],
    "AB+": ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"],
  },
  give_to: {
    "O-": ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"],
    "O+": ["O+", "A+", "B+", "AB+"],
    "A-": ["A-", "A+", "AB-", "AB+"],
    "A+": ["A+", "AB+"],
    "B-": ["B-", "B+", "AB-", "AB+"],
    "B+": ["B+", "AB+"],
    "AB-": ["AB-", "AB+"],
    "AB+": ["AB+"],
  },
};

describe("compatibilityView", () => {
  it("lights up every group for O− giving, and only O− for receiving", () => {
    const view = compatibilityView(TABLE, "O-");
    expect(view.giveTo.size).toBe(8);
    expect([...view.receiveFrom]).toEqual(["O-"]);
    expect(view.highlight).toBe("universal");
  });

  it("AB+ can receive from everyone but give only to AB+", () => {
    const view = compatibilityView(TABLE, "AB+");
    expect(view.receiveFrom.size).toBe(8);
    expect([...view.giveTo]).toEqual(["AB+"]);
    expect(view.highlight).toBeNull();
  });

  it("A+ gives to A+ and AB+ and receives from four groups", () => {
    const view = compatibilityView(TABLE, "A+");
    expect([...view.giveTo].sort()).toEqual(["A+", "AB+"]);
    expect([...view.receiveFrom].sort()).toEqual(["A+", "A-", "O+", "O-"]);
  });

  it("give and receive are mirror images of each other", () => {
    for (const donor of TABLE.groups) {
      for (const recipient of TABLE.groups) {
        expect(compatibilityView(TABLE, donor).giveTo.has(recipient)).toBe(compatibilityView(TABLE, recipient).receiveFrom.has(donor));
      }
    }
  });
});

describe("groupHighlight", () => {
  it("flags O− as universal, other negative groups as rare, positive groups not at all", () => {
    expect(groupHighlight("O-")).toBe("universal");
    expect(groupHighlight("AB-")).toBe("rare");
    expect(groupHighlight("B-")).toBe("rare");
    expect(groupHighlight("O+")).toBeNull();
  });
});
