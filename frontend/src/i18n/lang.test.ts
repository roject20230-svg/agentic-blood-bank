/** Language helpers: the EN/AR switch must keep the user on the same page. */
import { describe, expect, it } from "vitest";
import { interpolate } from "./format";
import { dirOf, isLang, otherLang, switchLangPath } from "./lang";

describe("language helpers", () => {
  it("swaps only the first path segment", () => {
    expect(switchLangPath("/en/where-to-donate", "ar")).toBe("/ar/where-to-donate");
    expect(switchLangPath("/ar/urgent-request/status", "en")).toBe("/en/urgent-request/status");
    expect(switchLangPath("/en", "ar")).toBe("/ar");
  });

  it("knows direction and the other language", () => {
    expect(dirOf("ar")).toBe("rtl");
    expect(dirOf("en")).toBe("ltr");
    expect(otherLang("en")).toBe("ar");
    expect(isLang("fr")).toBe(false);
  });

  it("interpolates placeholders and leaves unknown ones visible", () => {
    expect(interpolate("© {year} {name}", { year: 2026 })).toBe("© 2026 {name}");
  });
});
