/**
 * Token names exposed to TypeScript (used by the living style guide).
 * The values live only in tokens.css; this file lists names, never colors.
 */

/** Color token names, grouped the way the style guide shows them. */
export const COLOR_TOKENS = {
  brand: ["brand", "brand-deep", "artery", "cell", "blush", "gold", "gold-light", "gold-soft", "gold-strong", "cream"],
  neutral: ["ink", "muted", "page", "surface", "border", "border-strong"],
  status: [
    "success",
    "success-soft",
    "success-strong",
    "warning",
    "warning-soft",
    "warning-strong",
    "danger",
    "danger-soft",
    "info",
    "info-soft",
  ],
} as const;

export type ColorToken = (typeof COLOR_TOKENS)[keyof typeof COLOR_TOKENS][number];

/** Motion durations in seconds, mirrored from tokens.css for the `motion` library. */
export const DURATION = { fast: 0.15, base: 0.2, slow: 0.3 } as const;

/** The project-wide ease-out curve (same as --ease-out). */
export const EASE_OUT = [0.16, 1, 0.3, 1] as const;
