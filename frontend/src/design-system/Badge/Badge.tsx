/**
 * Badge: a short status label ("Verified", "Urgent", "Low stock").
 * Soft background + strong text in each tone keeps AA contrast.
 */
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export type BadgeTone = "neutral" | "brand" | "success" | "warning" | "danger" | "gold" | "info";

const TONES: Record<BadgeTone, { box: string; dot: string }> = {
  neutral: { box: "bg-page text-ink border-border", dot: "bg-muted" },
  brand: { box: "bg-blush text-brand-deep border-artery", dot: "bg-brand" },
  success: { box: "bg-success-soft text-success-strong border-success/30", dot: "bg-success" },
  warning: { box: "bg-warning-soft text-warning-strong border-warning/30", dot: "bg-warning" },
  danger: { box: "bg-danger-soft text-danger border-danger/30", dot: "bg-danger" },
  gold: { box: "bg-gold-soft text-gold-strong border-gold/40", dot: "bg-gold" },
  info: { box: "bg-info-soft text-info border-info/30", dot: "bg-info" },
};

export interface BadgeProps {
  tone?: BadgeTone;
  size?: "sm" | "md";
  /** Show a colored dot before the text (status lists). */
  dot?: boolean;
  className?: string;
  children: ReactNode;
}

/** Inline status label. */
export function Badge({ tone = "neutral", size = "md", dot = false, className, children }: BadgeProps) {
  const style = TONES[tone];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border font-semibold whitespace-nowrap",
        size === "sm" ? "px-2 py-0.5 text-xs" : "px-2.5 py-1 text-sm",
        style.box,
        className,
      )}
    >
      {dot && <span className={cn("size-1.5 rounded-full", style.dot)} aria-hidden="true" />}
      {children}
    </span>
  );
}
