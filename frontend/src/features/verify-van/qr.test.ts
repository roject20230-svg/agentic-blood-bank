/** QR payloads: a bare van code or a link to the verify page. */
import { describe, expect, it } from "vitest";
import { extractVanCode } from "./qr";

describe("extractVanCode", () => {
  it.each([
    ["BB-MU-014", "BB-MU-014"],
    [" bb-mu-014 ", "BB-MU-014"],
    ["https://bloodbank.example/ar/verify-a-van?code=BB-MU-014", "BB-MU-014"],
    ["https://bloodbank.example/ar/verify-a-van?code=nope", null],
    ["hello", null],
  ])("%j -> %j", (payload, expected) => {
    expect(extractVanCode(payload)).toBe(expected);
  });
});
