/** Shared form validators (mirrors backend/apps/core/validators.py). */
import { describe, expect, it } from "vitest";
import {
  ageOn,
  birthDateFromNationalId,
  donorAgeFromNationalId,
  egyptianMobile,
  email,
  firstError,
  minLength,
  nationalId,
  normalizeCode,
  normalizeEgyptianMobile,
  numberInRange,
  password,
  requestCode,
  required,
  toLatinDigits,
  vanCode,
} from "./validation";

describe("national ID", () => {
  it.each([
    ["29901011234567", "1999-01-01"],
    ["30512310123456", "2005-12-31"],
    ["٢٩٩٠١٠١١٢٣٤٥٦٧", "1999-01-01"],
  ])("reads the birth date from %s", (id, iso) => {
    expect(birthDateFromNationalId(id)?.toISOString().slice(0, 10)).toBe(iso);
  });

  it.each(["19901011234567", "29902301234567", "2990101123456", "2990101123456a", ""])("rejects %j", (id) => {
    expect(birthDateFromNationalId(id)).toBeNull();
    expect(nationalId(id)).toBe("nationalId");
  });

  it("checks the donor age range from the ID", () => {
    expect(donorAgeFromNationalId("29901011234567")).toBeNull(); // 27 in 2026
    expect(donorAgeFromNationalId("31501011234567")).toBe("nationalIdAge"); // born 2015
    expect(donorAgeFromNationalId("25001011234567")).toBe("nationalIdAge"); // born 1950
  });

  it("counts whole years", () => {
    const birth = new Date(Date.UTC(2000, 5, 15));
    expect(ageOn(birth, new Date(Date.UTC(2026, 5, 14)))).toBe(25);
    expect(ageOn(birth, new Date(Date.UTC(2026, 5, 15)))).toBe(26);
  });
});

describe("Egyptian mobile", () => {
  it.each(["01012345678", "+20 101 234 5678", "0020-1112345678", "٠١٥١٢٣٤٥٦٧٨"])("accepts %s", (phone) => {
    expect(egyptianMobile(phone)).toBeNull();
  });

  it.each(["01312345678", "0101234567", "021234567", ""])("rejects %j", (phone) => {
    expect(egyptianMobile(phone)).toBe("phone");
  });

  it("normalises to 11 Latin digits", () => {
    expect(normalizeEgyptianMobile("+20 100 000 0001")).toBe("01000000001");
  });
});

describe("password policy (same as Django)", () => {
  it.each([
    ["short1", "passwordShort"],
    ["1234567890", "passwordWeak"],
    ["onlyletters", "passwordWeak"],
    ["Strong-pass-2026", null],
    ["كلمةمرور2026", null],
  ])("%s -> %s", (value, expected) => {
    expect(password(value)).toBe(expected);
  });
});

describe("codes", () => {
  it("normalises what people type", () => {
    expect(normalizeCode(" bb-mu-٠١٤ ")).toBe("BB-MU-014");
  });

  it("validates van and request codes", () => {
    expect(vanCode("bb-mu-014")).toBeNull();
    expect(vanCode("BB-MU-14")).toBe("vanCode");
    expect(requestCode("ur-2026-00042")).toBeNull();
    expect(requestCode("UR-26-42")).toBe("requestCode");
  });
});

describe("small validators", () => {
  it("required / minLength / email / numberInRange", () => {
    expect(required("  ")).toBe("required");
    expect(minLength(3)("ab")).toBe("minLength");
    expect(email("")).toBeNull(); // optional unless combined with required
    expect(email("name@example")).toBe("email");
    expect(email("name@example.com")).toBeNull();
    expect(numberInRange(1, 10)("١١")).toBe("range");
    expect(numberInRange(1, 10)("x")).toBe("number");
    expect(numberInRange(1, 10)("7")).toBeNull();
  });

  it("firstError returns the first failing rule", () => {
    expect(firstError("", required, email)).toBe("required");
    expect(firstError("bad", required, email)).toBe("email");
  });

  it("converts Arabic-Indic and Persian digits", () => {
    expect(toLatinDigits("٠١٢۳۴۵")).toBe("012345");
  });
});
