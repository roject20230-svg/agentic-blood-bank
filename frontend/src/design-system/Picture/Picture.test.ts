import { describe, expect, it } from "vitest";
import { images } from "@/assets/images";
import { sizesForHeight, widthForHeight } from "./Picture";

describe("Picture sizing", () => {
  it("turns a CSS height into the rendered width", () => {
    const image = { width: 135, height: 271, avif: [], webp: [], png: [] };
    expect(widthForHeight(image, 192)).toBe(96);
    expect(sizesForHeight(image, 160, { "(min-width: 768px)": 192 })).toBe("(min-width: 768px) 96px, 80px");
  });
});

describe("image manifest", () => {
  it("has AVIF, WebP and PNG at the same widths for every image, ascending", () => {
    for (const [key, image] of Object.entries(images)) {
      const widths = image.png.map((s) => s.width);
      expect(image.avif.map((s) => s.width), key).toEqual(widths);
      expect(image.webp.map((s) => s.width), key).toEqual(widths);
      expect([...widths].sort((a, b) => a - b), key).toEqual(widths);
      expect(image.width, key).toBe(widths[widths.length - 1]);
    }
  });

  it("ships 3x of the largest displayed size where the source allows it", () => {
    // Largest CSS widths measured at 1440/390 px (scripts/optimize-images.mjs). The drop and
    // the cell cluster are limited by their source files (listed in src/assets/NEEDED.md).
    expect(images.logoMark3d.width).toBeGreaterThanOrEqual(161 * 3);
    expect(images.bloodCell.width).toBeGreaterThanOrEqual(68 * 3);
  });
});
