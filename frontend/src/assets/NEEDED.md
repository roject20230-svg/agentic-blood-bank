# Assets from Figma

Raw exports live in `frontend/assets-source/` exactly as downloaded. Run
`npm run images` to regenerate the web files in `src/assets/` and the typed
manifest `src/assets/images.ts`:

- background removal (only for sources that are not already transparent);
- vector sources rendered at a high density, then trimmed;
- **1×, 2× and 3×** of each image's largest displayed width (never upscaled);
- **AVIF** (q 60) + **WebP** (q 80), both with lossless alpha, + a lossless **PNG** fallback.

Components never import image files directly; they use `images.*` with `<Picture>`.
`<Picture>` fixes the aspect ratio, uses `object-contain` (nothing is ever cut), and
`sizesForHeight()` gives the browser the real rendered width.

## Done

| Asset | Source (Figma node) | Shown at (largest CSS width) | Files written | Used by |
|---|---|---|---|---|
| ✅ Logo 3D mark | `brand/logo-mark-3d.svg` (Logo / Mark (3D) 97:3988, **vector**) | 161 px (login panel) | 30–483 px: full 3× | navbar, footer, auth panel, final CTA |
| ✅ Logo icon (flat) | `brand/logo-icon.svg` (Logo / Icon 97:4007) | vector | SVG | `<Logo variant="icon">`, favicon, apple-touch-icon |
| ✅ Logo icon reverse | `brand/logo-icon-reverse.svg` (97:4023) | vector | SVG | `<Logo variant="reverse">` |
| ✅ Single blood cell | `patterns/blood-cell.png` (Decor / Blood Cell 70:106, original 348 px, transparent) | 68 px | 40–204 px: full 3× | floating decor |
| ⚠️ 3D blood drop | `hero/blood-drop-3d.png` (Decor / 3D Drop 172:3754, original 360 px, transparent) | 112 px (urgent band) | 88, 135 px: **1.2×** | inner page headers, urgent band |
| ⚠️ Cell cluster | `hero/cell-cluster.png` (hero image, 320 px export) | 291 px (hero) | 291 px: **1×** | S-01 hero (static image before the 3D scene) |
| ❌ Floating cells | removed (never used) | — | — | — |

## Still needed (please export or provide)

Figma only holds the drop and the cell as small embedded images (348–360 px), and
exports stop at 4×, so these two cannot be made sharper from Figma:

| # | File to provide | Size needed | Why |
|---|---|---|---|
| 1 | **3D blood drop**, transparent PNG (or the original render) | **≥ 340 px wide** (≈ 680 px tall) | shown up to 112 px wide; 3× = 336 px. The current original is 135 px wide once trimmed. |
| 2 | **Cell cluster**, transparent PNG (or the original render) | **≥ 880 px wide** (1200 px recommended) | shown up to 291 px wide; 3× = 873 px. The current file is 291 px. |
| 3 | Open Graph images (EN + AR) | 1200×630 | link previews → `public/og-en.png`, `public/og-ar.png` |

When you add or replace a file: put it in `assets-source/…` with the same name
(add it to `RASTERS` in `scripts/optimize-images.mjs` if it is new), then run
`npm run images`. The build picks the new sizes up by itself.
