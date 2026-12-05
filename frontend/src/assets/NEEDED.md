# Assets from Figma

Raw exports live in `frontend/assets-source/` exactly as downloaded. Run
`npm run images` to regenerate the web files in `src/assets/` (background
removal, trimming, WebP + PNG fallback, 1×/2× sizes) and the typed manifest
`src/assets/images.ts`. Components never import image files directly; they use
`images.*` with `<Picture>`.

## Done

| Asset | Source | Used by |
|---|---|---|
| ✅ Logo 3D mark | `brand/logo-mark-3d.png` | `<Logo variant="3d">`: navbar, footer, auth panel |
| ✅ Logo icon (flat) | `brand/logo-icon.svg` | `<Logo variant="icon">`, `public/favicon.svg`, `public/apple-touch-icon.png` (180×180) |
| ✅ Logo icon reverse | `brand/logo-icon-reverse.svg` | `<Logo variant="reverse">` on red backgrounds |
| ✅ Cell cluster | `hero/cell-cluster.png` | S-01 hero visual |
| ✅ 3D blood drop | `hero/blood-drop-3d.png` | inner page headers, urgent band |
| ✅ Single blood cell | `patterns/blood-cell.png` | floating decor (hero, page headers, auth) |
| ✅ Floating cells | `patterns/floating-cells.png` | available to `FloatingDecor` for section backgrounds |
| ❌ Blood splatter | — | skipped on purpose (too violent for a medical site) |

Notes from processing:
- The PNG exports had a solid white/grey background (not transparent); the
  script removes it. The 3D logo's ground shadow is cropped (it turns grey on dark backgrounds).
- The SVGs contained Figma canvas rectangles (#F5F5F5 / #E6E6E6); the script strips them.

## Still needed (please export)

| # | Asset | Why | Format |
|---|---|---|---|
| 1 | **Cell cluster at 2× / 3×** | The current export is only 320 px, so the hero shows it at ~291 px max. For a sharp hero on retina screens export it at **1200 px wide**, transparent background. | PNG, transparent |
| 2 | 3D blood drop at 2× | Same reason (current export is 320 px). Export at 640 px, transparent. | PNG, transparent |
| 3 | 3D logo with transparent background | So the script does not need to cut it out (cleaner edges). | PNG 1040 px, transparent |
| 4 | Open Graph images (EN + AR) | Link previews on WhatsApp / social media. | PNG 1200×630 → `public/og-en.png`, `public/og-ar.png` |
| 5 | Success / verified / not-registered illustrations | Currently icons in coloured circles; replace if Figma has illustrations. | SVG |

When you add or replace a file: put it in `assets-source/…`, add it to
`RASTERS` or `SVGS` in `scripts/optimize-images.mjs` if new, then run `npm run images`.
