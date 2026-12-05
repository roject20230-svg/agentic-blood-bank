/**
 * Button look, shared by <Button> (actions) and <ButtonLink> (navigation),
 * so a link styled as a button is pixel-identical to a real button.
 *
 * Interactions: hover darkens and lifts 1px (primary and gold also get a
 * light "shine" sweep, see global.css), press scales to .98, keyboard
 * focus shows the global focus ring. Only transform, opacity and colors
 * transition (no layout properties), for smoothness on weak devices.
 */
import { cn } from "@/lib/cn";

export type ButtonVariant = "primary" | "secondary" | "outline" | "outline-light" | "ghost" | "gold" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

const BASE =
  "relative inline-flex items-center justify-center gap-2 rounded-sm font-semibold whitespace-nowrap select-none " +
  "transition-[transform,background-color,color,border-color,opacity] duration-150 ease-out " +
  "hover:-translate-y-px active:translate-y-0 active:scale-[.98] " +
  "disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50";

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "shine bg-brand text-surface hover:bg-brand-deep",
  secondary: "bg-blush text-brand-deep hover:bg-artery/45",
  outline: "border border-brand text-brand hover:bg-blush",
  // For red/dark bands (urgent band, footer): light outline.
  "outline-light": "border border-surface/70 text-surface hover:bg-surface/10",
  ghost: "text-ink hover:bg-blush hover:text-brand-deep",
  gold: "shine bg-gold text-ink hover:bg-gold-light",
  danger: "bg-danger text-surface hover:bg-brand-deep",
};

// Heights keep touch targets ≥ 36px (sm) and 44px (md+).
const SIZES: Record<ButtonSize, string> = {
  sm: "h-9 px-3 text-sm",
  md: "h-11 px-5 text-base",
  lg: "h-13 px-7 text-lg",
};

export interface ButtonStyleProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Stretch to the container width (mobile forms). */
  fullWidth?: boolean;
}

/**
 * Build the class string for a button-looking element.
 * @returns classes for the given variant/size, plus `className`.
 */
export function buttonClasses({ variant = "primary", size = "md", fullWidth = false }: ButtonStyleProps, className?: string) {
  return cn(BASE, VARIANTS[variant], SIZES[size], fullWidth && "w-full", className);
}
