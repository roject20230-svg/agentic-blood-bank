/**
 * Image pipeline: turns the raw Figma exports in `assets-source/` into
 * web-ready files in `src/assets/`, plus a typed manifest.
 *
 * Why: Figma exported the PNGs with a solid background (white / light grey)
 * and the SVGs with the grey canvas behind them. This script:
 *   1. removes the PNG background by flood-filling from the image edges
 *      (so white areas INSIDE the subject, like the logo's drop, are kept),
 *      with a soft alpha ramp so edges are not jagged;
 *   2. trims the empty margin;
 *   3. writes each size as WebP (quality 80) + PNG fallback (never upscaled);
 *   4. strips the canvas rectangles from the SVGs;
 *   5. builds public/favicon.svg and public/apple-touch-icon.png (180×180);
 *   6. writes src/assets/images.ts (imports + width/height for <Picture>).
 *
 * Run: `npm run images` (only needed when assets-source/ changes).
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = path.join(ROOT, "assets-source");
const OUT = path.join(ROOT, "src", "assets");
const PUBLIC = path.join(ROOT, "public");

/** Raster assets: key in the manifest, source file, output folder, widths to generate. */
const RASTERS = [
  // cropShadow: drop the detached ground shadow under the logo (it turns grey on dark backgrounds).
  { key: "logoMark3d", src: "brand/logo-mark-3d.png", dir: "brand", widths: [48, 96, 160, 320], cropShadow: true },
  { key: "cellCluster", src: "hero/cell-cluster.png", dir: "hero", widths: [240, 320] },
  { key: "bloodDrop3d", src: "hero/blood-drop-3d.png", dir: "hero", widths: [96, 160, 320] },
  { key: "bloodCell", src: "patterns/blood-cell.png", dir: "patterns", widths: [64, 128, 240, 480] },
  { key: "floatingCells", src: "patterns/floating-cells.png", dir: "patterns", widths: [160, 320] },
];

const SVGS = [
  { key: "logoIcon", src: "brand/logo-icon.svg", dir: "brand" },
  { key: "logoIconReverse", src: "brand/logo-icon-reverse.svg", dir: "brand" },
];

/** Colour distance below which an edge-connected pixel is pure background. */
const HARD = 14;
/** Up to this distance the pixel is partly transparent (anti-aliased edge, soft shadow). */
const SOFT = 70;

/**
 * Remove the flat background connected to the image border.
 * @param {Buffer} data RGBA pixels (modified in place)
 * @param {number} width
 * @param {number} height
 */
function removeBackground(data, width, height) {
  const at = (x, y) => (y * width + x) * 4;
  const corners = [at(0, 0), at(width - 1, 0), at(0, height - 1), at(width - 1, height - 1)];
  const bg = [0, 1, 2].map((c) => corners.reduce((sum, i) => sum + data[i + c], 0) / corners.length);
  const dist = (i) => Math.max(Math.abs(data[i] - bg[0]), Math.abs(data[i + 1] - bg[1]), Math.abs(data[i + 2] - bg[2]));

  const seen = new Uint8Array(width * height);
  const queue = [];
  const push = (x, y) => {
    const p = y * width + x;
    if (seen[p]) return;
    seen[p] = 1;
    queue.push(p);
  };
  for (let x = 0; x < width; x += 1) {
    push(x, 0);
    push(x, height - 1);
  }
  for (let y = 0; y < height; y += 1) {
    push(0, y);
    push(width - 1, y);
  }

  while (queue.length) {
    const p = queue.pop();
    const i = p * 4;
    const d = dist(i);
    if (d >= SOFT) continue; // subject reached: stop here
    const alpha = d <= HARD ? 0 : (d - HARD) / (SOFT - HARD);
    if (alpha > 0) {
      // "Un-mix" the background so light fringes do not glow on coloured sections.
      for (let c = 0; c < 3; c += 1) {
        data[i + c] = Math.max(0, Math.min(255, Math.round((data[i + c] - (1 - alpha) * bg[c]) / alpha)));
      }
    }
    data[i + 3] = Math.round(data[i + 3] * alpha);
    if (d > HARD) continue; // only spread through clear background
    const x = p % width;
    const y = (p - x) / width;
    if (x > 0) push(x - 1, y);
    if (x < width - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < height - 1) push(x, y + 1);
  }
}

/**
 * Height of the image without a detached shape at the bottom (e.g. a ground shadow):
 * scan up from the bottom past the shape, then up to the first fully transparent row.
 */
function heightWithoutDetachedBottom(data, width, height) {
  const rowEmpty = (y) => {
    for (let x = 0; x < width; x += 1) if (data[(y * width + x) * 4 + 3] > 8) return false;
    return true;
  };
  let y = height - 1;
  while (y > 0 && rowEmpty(y)) y -= 1; // margin below the shadow
  while (y > 0 && !rowEmpty(y)) y -= 1; // the shadow itself
  return y > 0 ? y : height;
}

/** Process one raster asset; returns its manifest entry. */
async function processRaster({ key, src, dir, widths, cropShadow = false }) {
  const { data, info } = await sharp(path.join(SOURCE, src)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  removeBackground(data, info.width, info.height);
  if (cropShadow) {
    const keep = heightWithoutDetachedBottom(data, info.width, info.height);
    data.fill(0, keep * info.width * 4);
  }
  const cut = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
    .png()
    .toBuffer()
    .then((png) => sharp(png).trim({ threshold: 1 }).png().toBuffer({ resolveWithObject: true }));
  const fullWidth = cut.info.width;
  const fullHeight = cut.info.height;
  await mkdir(path.join(OUT, dir), { recursive: true });

  const base = path.basename(src, path.extname(src));
  const files = [];
  // Requested widths that fit, plus the full trimmed size (the sharpest version we have).
  const sizes = [...new Set([...widths.filter((w) => w < fullWidth), fullWidth])];
  for (const width of sizes) {
    const resized = sharp(cut.data).resize({ width });
    const name = `${base}-${width}`;
    await resized.clone().webp({ quality: 80, alphaQuality: 90 }).toFile(path.join(OUT, dir, `${name}.webp`));
    await resized.clone().png({ palette: true, quality: 80, compressionLevel: 9 }).toFile(path.join(OUT, dir, `${name}.png`));
    files.push({ width, name });
  }
  console.log(`${src}: ${fullWidth}×${fullHeight} -> ${files.map((f) => f.width).join(", ")}`);
  return { key, dir, files, width: fullWidth, height: fullHeight };
}

/** Remove Figma's canvas rectangles (the frame fill and the component-sheet backdrop). */
function cleanSvg(svg) {
  return svg
    .replace(/<rect width="\d+" height="\d+" fill="#F5F5F5"\/>\s*/i, "")
    .replace(/<rect x="-?\d+" y="-?\d+" width="\d+" height="\d+" rx="\d+" fill="#E6E6E6"\/>\s*/i, "");
}

async function processSvg({ key, src, dir }) {
  const cleaned = cleanSvg(await readFile(path.join(SOURCE, src), "utf8"));
  if (/#F5F5F5|#E6E6E6/i.test(cleaned)) throw new Error(`${src}: canvas background still present`);
  const file = path.basename(src);
  await mkdir(path.join(OUT, dir), { recursive: true });
  await writeFile(path.join(OUT, dir, file), cleaned);
  console.log(`${src}: cleaned`);
  return { key, dir, file, svg: cleaned };
}

/** Favicon (SVG) and the iOS home-screen icon (opaque cream square, 180×180). */
async function buildIcons(iconSvg) {
  await mkdir(PUBLIC, { recursive: true });
  await writeFile(path.join(PUBLIC, "favicon.svg"), iconSvg);
  const mark = await sharp(Buffer.from(iconSvg), { density: 600 }).resize({ height: 140 }).png().toBuffer();
  await sharp({ create: { width: 180, height: 180, channels: 4, background: "#FFFAEE" } })
    .composite([{ input: mark, gravity: "center" }])
    .png()
    .toFile(path.join(PUBLIC, "apple-touch-icon.png"));
  console.log("public/favicon.svg, public/apple-touch-icon.png: built");
}

const camel = (s) => s.replace(/-(\w)/g, (_, c) => c.toUpperCase());

async function writeManifest(rasters, svgs) {
  const imports = [];
  const entries = [];
  for (const r of rasters) {
    const sources = { webp: [], png: [] };
    for (const f of r.files) {
      for (const ext of ["webp", "png"]) {
        const id = `${camel(f.name)}${ext === "webp" ? "Webp" : "Png"}`;
        imports.push(`import ${id} from "./${r.dir}/${f.name}.${ext}";`);
        sources[ext].push(`{ src: ${id}, width: ${f.width} }`);
      }
    }
    entries.push(
      `  ${r.key}: {\n    width: ${r.width},\n    height: ${r.height},\n` +
        `    webp: [${sources.webp.join(", ")}],\n    png: [${sources.png.join(", ")}],\n  },`,
    );
  }
  for (const s of svgs) imports.push(`import ${s.key}Url from "./${s.dir}/${s.file}";`);
  const svgEntries = svgs.map((s) => `  ${s.key}: ${s.key}Url,`);

  const code = `/**
 * GENERATED by scripts/optimize-images.mjs (\`npm run images\`). Do not edit by hand.
 * Every raster image with its intrinsic size and WebP/PNG sources by width,
 * ready for <Picture>. Vite turns each import into a hashed, cacheable URL.
 */
import type { ResponsiveImage } from "./types";
${imports.join("\n")}

export const images = {
${entries.join("\n")}
} satisfies Record<string, ResponsiveImage>;

/** Vector assets (rendered with <img>, so their internal ids never clash). */
export const vectors = {
${svgEntries.join("\n")}
} as const;
`;
  await writeFile(path.join(OUT, "images.ts"), code);
  console.log("src/assets/images.ts: written");
}

const rasters = [];
for (const asset of RASTERS) rasters.push(await processRaster(asset));
const svgs = [];
for (const asset of SVGS) svgs.push(await processSvg(asset));
await buildIcons(svgs.find((s) => s.key === "logoIcon").svg);
await writeManifest(rasters, svgs);
