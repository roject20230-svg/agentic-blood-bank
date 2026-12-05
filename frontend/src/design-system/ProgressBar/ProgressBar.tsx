/**
 * ProgressBar: a horizontal fill from 0 to 100%.
 * The fill is scaled with `transform: scaleX()` (never width), growing from
 * the start side (left in EN, right in AR).
 */
import { cn } from "@/lib/cn";

export interface ProgressBarProps {
  /** 0-1. */
  value: number;
  /** Accessible name, e.g. "Step 2 of 5". */
  label: string;
  tone?: "brand" | "success" | "gold";
  className?: string;
}

const TONES = { brand: "bg-brand", success: "bg-success", gold: "bg-gold" };

/** Determinate progress indicator. */
export function ProgressBar({ value, label, tone = "brand", className }: ProgressBarProps) {
  const clamped = Math.min(1, Math.max(0, value));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped * 100)}
      className={cn("h-2 overflow-hidden rounded-full bg-border/70", className)}
    >
      <div
        className={cn("h-full origin-left rounded-full transition-transform duration-300 ease-out rtl:origin-right", TONES[tone])}
        style={{ transform: `scaleX(${clamped})` }}
      />
    </div>
  );
}
