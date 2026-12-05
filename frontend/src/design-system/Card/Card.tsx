/**
 * Card: the surface for grouped content.
 *
 * Interactive cards lift 4px on hover. The deeper shadow lives on a separate
 * layer whose opacity fades in, because animating `box-shadow` directly is
 * expensive (repaints every frame); opacity is composited by the GPU.
 */
import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

export type CardVariant = "default" | "outline" | "glass" | "blush";

const VARIANTS: Record<CardVariant, string> = {
  default: "rounded-md bg-surface border border-border shadow-card",
  outline: "rounded-md bg-transparent border border-border",
  // Figma hero cards: white 82% + 24px blur + soft shadow, radius 24 (see `glass` in global.css).
  glass: "glass border border-surface/70 rounded-lg",
  blush: "rounded-md bg-blush border border-artery/50",
};

export interface CardProps extends HTMLAttributes<HTMLElement> {
  variant?: CardVariant;
  /** Hover lift + shadow (use when the whole card is clickable or links somewhere). */
  interactive?: boolean;
  /** Inner padding; "none" for media cards that bleed to the edge. */
  padding?: "none" | "sm" | "md" | "lg";
  as?: "div" | "article" | "section" | "li";
  children: ReactNode;
}

const PADDING = { none: "", sm: "p-4", md: "p-6", lg: "p-8" };

/** Rounded content surface. */
export function Card({
  variant = "default",
  interactive = false,
  padding = "md",
  as: Component = "div",
  className,
  children,
  ...rest
}: CardProps) {
  return (
    <Component
      className={cn(
        "relative",
        VARIANTS[variant],
        PADDING[padding],
        interactive &&
          "transition-transform duration-200 ease-out hover:-translate-y-1 focus-within:-translate-y-1 " +
            "before:pointer-events-none before:absolute before:inset-0 before:rounded-[inherit] before:shadow-raised " +
            "before:opacity-0 before:transition-opacity before:duration-200 hover:before:opacity-100 focus-within:before:opacity-100",
        className,
      )}
      {...rest}
    >
      {children}
    </Component>
  );
}

interface CardTitleProps {
  children: ReactNode;
  /** Heading level, so the page outline stays correct wherever the card is used. */
  as?: "h2" | "h3" | "h4";
  className?: string;
}

/** Card heading with consistent size and spacing. */
export function CardTitle({ children, as: Heading = "h3", className }: CardTitleProps) {
  return <Heading className={cn("text-lg font-semibold text-ink", className)}>{children}</Heading>;
}
