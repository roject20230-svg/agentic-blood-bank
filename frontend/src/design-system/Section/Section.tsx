/**
 * Section + SectionHeader: the vertical rhythm of every page (Figma S-01).
 *
 * Section = full-width band (background) + centred container (1248px content,
 * 24→96px side padding) + vertical padding. Spacing presets:
 *   default 80px · stats 40px · band 56px (verify-a-van) · none
 * (all shrink on phones). `decor` renders inside the band, behind the content,
 * so decorative shapes can be kept fully inside the section.
 * `overflow: clip` (not hidden) clips the decor without turning the section into
 * a scroll container, so `position: sticky` children still stick to the viewport.
 */
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { HighlightedText } from "../Highlight";
import { Reveal } from "../motion";

export type SectionSpacing = "default" | "stats" | "band" | "none";
export type SectionTone = "plain" | "soft" | "hero" | "blush" | "deep" | "ink";

const SPACING: Record<SectionSpacing, string> = {
  default: "py-14 md:py-20",
  stats: "py-8 md:py-10",
  band: "py-10 md:py-14",
  none: "",
};

const TONES: Record<SectionTone, string> = {
  plain: "bg-page",
  soft: "bg-soft",
  hero: "bg-hero",
  blush: "bg-blush",
  deep: "bg-deep text-surface",
  ink: "bg-ink text-cream",
};

export interface SectionProps {
  children: ReactNode;
  spacing?: SectionSpacing;
  tone?: SectionTone;
  /** Decorative layer (FloatingDecor), positioned inside the band. */
  decor?: ReactNode;
  id?: string;
  /** Accessible name when the section has no visible heading id to point at. */
  labelledBy?: string;
  className?: string;
  containerClassName?: string;
}

/** A full-width page band with a centred container. */
export function Section({
  children,
  spacing = "default",
  tone = "plain",
  decor,
  id,
  labelledBy,
  className,
  containerClassName,
}: SectionProps) {
  return (
    <section id={id} aria-labelledby={labelledBy} className={cn("relative isolate overflow-clip", TONES[tone], SPACING[spacing], className)}>
      {decor}
      <div className={cn("container-site relative", containerClassName)}>{children}</div>
    </section>
  );
}

export interface SectionHeaderProps {
  /** id for the <h2>, so the <section> can be labelled by it. */
  id?: string;
  eyebrow?: ReactNode;
  /** A string may mark one word as [highlighted] (red, hand-drawn underline). */
  title: ReactNode;
  lead?: ReactNode;
  /** Optional link/button on the end side ("See all places"). */
  action?: ReactNode;
  /** Space below the header: 40 (how it works), 32 (where to donate), 24 (default). */
  gap?: 24 | 32 | 40;
  align?: "start" | "center";
  /** Light text for deep/ink sections. */
  inverted?: boolean;
  className?: string;
}

const GAPS = { 24: "mb-6", 32: "mb-8", 40: "mb-8 md:mb-10" };

/** H2 + optional eyebrow, lead and action, revealed on scroll. */
export function SectionHeader({
  id,
  eyebrow,
  title,
  lead,
  action,
  gap = 24,
  align = "start",
  inverted = false,
  className,
}: SectionHeaderProps) {
  return (
    <Reveal
      className={cn(
        "flex flex-col gap-4 md:flex-row md:items-end md:justify-between",
        align === "center" && "items-center text-center md:flex-col md:items-center",
        GAPS[gap],
        className,
      )}
    >
      <div className={cn("flex max-w-2xl flex-col gap-3", align === "center" && "items-center")}>
        {eyebrow && (
          // Small pill label above the title.
          <p
            className={cn(
              "inline-flex w-fit items-center gap-2 rounded-full border px-3 py-1 text-sm font-bold",
              inverted ? "border-surface/30 bg-surface/10 text-gold-light" : "border-artery bg-blush/70 text-brand-deep",
            )}
          >
            <span aria-hidden="true" className={cn("size-1.5 rounded-full", inverted ? "bg-gold-light" : "bg-brand")} />
            {eyebrow}
          </p>
        )}
        <h2 id={id} className={cn("text-h2 font-bold", inverted ? "text-surface" : "text-ink")}>
          {typeof title === "string" ? <HighlightedText text={title} inverted={inverted} /> : title}
        </h2>
        {lead && <p className={cn("text-lead", inverted ? "text-surface/85" : "text-muted")}>{lead}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </Reveal>
  );
}
