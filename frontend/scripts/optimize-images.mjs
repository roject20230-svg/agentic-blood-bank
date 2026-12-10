/**
 * Image pipeline: turns the raw Figma exports in `assets-source/` into
 * web-ready files in `src/assets/`, plus a typed manifest.
 *
 * Why: some Figma exports have a solid background (white / light grey) and the
 * SVGs have the grey canvas behind them. This script:
 *   1. removes a flat PNG background by flood-filling from the image edges
 *      (so white areas INSIDE the subject, like the logo's drop, are kept),
 *      with a soft alpha ramp so edges are not jagged; sources that are
 *      already transparent (the Figma originals) are left untouched;
 *   2. renders vector sources (the 3D logo mark) at a high density, so they are
 *      sharp at any size;
 *   3. trims the empty margin;
 *   4. writes 1×, 2× and 3× of each image's largest DISPLAYED width (never upscaled)
 *      as AVIF (60) + WebP (80), both with lossless alpha, + a lossless PNG fallback;
 *   5. strips the canvas rectangles from the SVGs;
 *   6. builds public/favicon.svg and public/apple-touch-icon.png (180×180);
 *   7. writes src/assets/images.ts (imports + width/height for <Picture>).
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

/**
 * Raster assets: key in the manifest, source file, output folder, and the largest
 * widths (CSS px) the image is DISPLAYED at. Each display width is written at 1×, 2×
 * and 3× (capped at the source size; nothing is upscaled). Measured at 1440 and 390 px:
 * - logo mark: navbar/footer ~30 px, FinalCta ~86 px, login side panel 161 px wide;
 * - cell cluster: hero 240 px (phone) / 291 px;
 * - 3D drop: page header 88 px, urgent band 96 / 112 px wide;
 * - blood cell: floating decor 28-68 px.
 */
const RASTERS = [
  // cropShadow: drop the detached ground shadow under the logo (it turns grey on dark backgrounds).
  { key: "logoMark3d", src: "brand/logo-mark-3d.svg", dir: "brand", display: [30, 86, 161], cropShadow: true },
  { key: "cellCluster", src: "hero/cell-cluster.png", dir: "hero", display: [240, 291] },
  { key: "bloodDrop3d", src: "hero/blood-drop-3d.png", dir: "hero", display: [88, 112] },
  { key: "bloodCell", src: "patterns/blood-cell.png", dir: "patterns", display: [40, 68] },
];

/** Vector sources are rendered this tall (px) before trimming: far above any 3× need. */
const VECTOR_RENDER_HEIGHT = 2400;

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

/** True when the image border is already transparent (a cut-out original: no background to remove). */
function alreadyTransparent(data, width, height) {
  let opaque = 0;
  const check = (x, y) => (data[(y * width + x) * 4 + 3] > 8 ? (opaque += 1) : 0);
  for (let x = 0; x < width; x += 1) check(x, 0), check(x, height - 1);
  for (let y = 0; y < height; y += 1) check(0, y), check(width - 1, y);
  return opaque === 0;
}

/**
 * 1×, 2× and 3× of every display width, capped at the source width (never upscaled),
 * merged when two are within 25 % of each other, up to 3× the largest box (or the source width).
 */
function targetWidths(display, fullWidth) {
  const top = Math.min(fullWidth, Math.max(...display) * 3); // nothing is shown larger than 3× the biggest box
  const wanted = display.flatMap((w) => [w, w * 2, w * 3]).map((w) => Math.min(Math.round(w), top));
  const largestFirst = [...new Set([...wanted, top])].sort((a, b) => b - a);
  // Compare with the last width KEPT (not the next candidate): otherwise a chain such as
  // 480 → 582 → 720 → 873 collapses into one 873 file and phones download 3× for a 2× screen.
  const kept = [];
  for (const w of largestFirst) if (!kept.length || w * 1.25 < kept[kept.length - 1]) kept.push(w);
  return kept.reverse();
}

/** Process one raster asset; returns its manifest entry. */
async function processRaster({ key, src, dir, display, cropShadow = false }) {
  const file = path.join(SOURCE, src);
  const input = src.endsWith(".svg")
    ? sharp(Buffer.from(cleanSvg(await readFile(file, "utf8")))).resize({ height: VECTOR_RENDER_HEIGHT })
    : sharp(file);
  const { data, info } = await input.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  if (!alreadyTransparent(data, info.width, info.height)) removeBackground(data, info.width, info.height);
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
  const sizes = targetWidths(display, fullWidth);
  for (const width of sizes) {
    const resized = sharp(cut.data).resize({ width, kernel: "lanczos3" });
    const name = `${base}-${width}`;
    // AVIF 60 looks like WebP 80 (different scales) and keeps AVIF the smaller file browsers pick first.
    await resized.clone().avif({ quality: 60, effort: 6 }).toFile(path.join(OUT, dir, `${name}.avif`));
    await resized.clone().webp({ quality: 80, alphaQuality: 100, effort: 6 }).toFile(path.join(OUT, dir, `${name}.webp`));
    // Lossless fallback (no palette): smooth anti-aliased edges, only fetched by old browsers.
    await resized.clone().png({ compressionLevel: 9, adaptiveFiltering: true }).toFile(path.join(OUT, dir, `${name}.png`));
    files.push({ width, name });
  }
  const needed = Math.max(...display) * 3;
  const short = fullWidth < needed ? ` (source is ${fullWidth}px: below 3× of ${Math.max(...display)}px = ${needed}px)` : "";
  console.log(`${src}: ${fullWidth}×${fullHeight} -> ${files.map((f) => f.width).join(", ")}${short}`);
  // The manifest's intrinsic size is the largest file written (keeps the aspect ratio exact).
  const largest = sizes[sizes.length - 1];
  return { key, dir, files, width: largest, height: Math.round((fullHeight * largest) / fullWidth), needed };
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
    const sources = { avif: [], webp: [], png: [] };
    for (const f of r.files) {
      for (const ext of ["avif", "webp", "png"]) {
        const id = `${camel(f.name)}${ext[0].toUpperCase()}${ext.slice(1)}`;
        imports.push(`import ${id} from "./${r.dir}/${f.name}.${ext}";`);
        sources[ext].push(`{ src: ${id}, width: ${f.width} }`);
      }
    }
    entries.push(
      `  ${r.key}: {\n    width: ${r.width},\n    height: ${r.height},\n` +
        `    avif: [${sources.avif.join(", ")}],\n    webp: [${sources.webp.join(", ")}],\n    png: [${sources.png.join(", ")}],\n  },`,
    );
  }
  for (const s of svgs) imports.push(`import ${s.key}Url from "./${s.dir}/${s.file}";`);
  const svgEntries = svgs.map((s) => `  ${s.key}: ${s.key}Url,`);

  const code = `/**
 * GENERATED by scripts/optimize-images.mjs (\`npm run images\`). Do not edit by hand.
 * Every raster image with its intrinsic size and AVIF/WebP/PNG sources by width,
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
