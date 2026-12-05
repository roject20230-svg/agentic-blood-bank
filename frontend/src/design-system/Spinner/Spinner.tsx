/**
 * Spinner: a small rotating ring for loading states (buttons, inline loads).
 * Rotation is transform-only; with reduced motion the global CSS stops it,
 * leaving a static ring, and the accessible label still announces loading.
 */
import { cn } from "@/lib/cn";

interface SpinnerProps {
  /** Pixel size (default 18). */
  size?: number;
  className?: string;
  /** Accessible text; omit when a parent already says "loading" (e.g. aria-busy button). */
  label?: string;
}

/** Indeterminate loading indicator in the current text color. */
export function Spinner({ size = 18, className, label }: SpinnerProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={cn("shrink-0 animate-spin", className)}
      role={label ? "status" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
