/**
 * Skeleton: grey placeholders shown while data loads, shaped like the content.
 * A gentle opacity pulse (GPU-cheap); stopped by the reduced-motion rule.
 * Hidden from screen readers: mark the loading region with `aria-busy` instead.
 */
import { cn } from "@/lib/cn";

interface SkeletonProps {
  className?: string;
  /** circle for avatars, rect for blocks (default), text for a single line. */
  shape?: "rect" | "circle" | "text";
}

/** One placeholder block. Size it with className (e.g. "h-40 w-full"). */
export function Skeleton({ className, shape = "rect" }: SkeletonProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "block animate-pulse bg-border/70",
        shape === "circle" && "rounded-full",
        shape === "rect" && "rounded-md",
        shape === "text" && "h-4 rounded-sm",
        className,
      )}
    />
  );
}

interface SkeletonTextProps {
  /** Number of lines (default 3); the last one is shorter, like real text. */
  lines?: number;
  className?: string;
}

/** A paragraph-shaped placeholder. */
export function SkeletonText({ lines = 3, className }: SkeletonTextProps) {
  return (
    <span className={cn("flex flex-col gap-2", className)} aria-hidden="true">
      {Array.from({ length: lines }, (_, index) => (
        <Skeleton key={index} shape="text" className={index === lines - 1 ? "w-3/5" : "w-full"} />
      ))}
    </span>
  );
}
