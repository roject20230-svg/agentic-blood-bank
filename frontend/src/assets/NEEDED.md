# Assets to export from Figma

The Figma connector was not available while building Phase 1, so these are
placeholders. Export each item and drop it at the path shown; no component
code needs to change.

| # | Asset | Figma page / frame | Format | Put it at | Used by |
|---|---|---|---|---|---|
| 1 | Logo "The Artery Drop" (mark only) | UI 02 · Foundations → Logo | SVG, colors as in tokens | replace the `<svg>` in `src/design-system/Logo/Logo.tsx` | Navbar, Footer, style guide |
| 2 | Logo for dark backgrounds | UI 02 · Foundations → Logo | SVG | same component (`inverted`) | Footer |
| 3 | Favicon | UI 02 · Foundations → Logo | SVG 32×32 (+ PNG 180×180 for iOS) | `public/favicon.svg`, `public/apple-touch-icon.png` | browser tab |
| 4 | Hero blood-cell imagery | UI 05 · Website → S-01 Home | WebP/AVIF, 1600w + 800w, + width/height | `src/assets/hero/` | S-01 (Phase 2) |
| 5 | Floating cell decor shapes | UI 05 · Website → S-01 Home | SVG (each cell separate) | `src/assets/patterns/` | S-01 hero decor (Phase 2) |
| 6 | Section background pattern(s) | UI 05 · Website | SVG | `src/assets/patterns/` | verify-a-van / urgent bands (Phase 2) |
| 7 | Illustrations: success, verified van, not-registered van | UI 05 · Website → S-03, S-07 | SVG | `src/assets/illustrations/` | success modal, verify result (Phase 2) |
| 8 | Open Graph image (EN + AR) | — | PNG 1200×630 | `public/og-en.png`, `public/og-ar.png` | link previews |

Please also confirm from the Figma frames: exact container width (currently
1280px max), section vertical spacing, and heading sizes, so Phase 2 can
match them precisely.
