/**
 * Logo: "The Artery Drop" (a drop split in two, an artery running down the
 * middle, two gold plus signs).
 *
 * PLACEHOLDER drawing until the final SVG is exported from Figma
 * (see src/assets/NEEDED.md). Colors come from tokens, so the real logo can
 * be dropped in without touching any page.
 */
import { useI18n } from "@/i18n";
import { cn } from "@/lib/cn";

export interface LogoProps {
  /** Show the site name next to the mark (default true). */
  withWordmark?: boolean;
  /** Height of the mark in px (default 36). */
  size?: number;
  /** Light version for dark backgrounds (footer). */
  inverted?: boolean;
  className?: string;
}

/** Brand mark, optionally with the wordmark. */
export function Logo({ withWordmark = true, size = 36, inverted = false, className }: LogoProps) {
  const { t } = useI18n();
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <svg
        width={(size * 40) / 48}
        height={size}
        viewBox="0 0 40 48"
        role={withWordmark ? undefined : "img"}
        aria-label={withWordmark ? undefined : t.meta.siteName}
        aria-hidden={withWordmark ? true : undefined}
      >
        {/* left and right halves of the drop */}
        <path d="M20 2C12 14 4 22 4 31a16 16 0 0 0 16 16z" fill="var(--color-brand)" />
        <path d="M20 2c8 12 16 20 16 29a16 16 0 0 1-16 16z" fill="var(--color-brand-deep)" />
        {/* the artery */}
        <path
          d="M20 8c-3 6 3 12 0 18s-3 12 0 20"
          fill="none"
          stroke="var(--color-cream)"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        {/* gold pluses */}
        <path d="M11 28v6M8 31h6M29 21v5M26.5 23.5h5" stroke="var(--color-gold)" strokeWidth="2" strokeLinecap="round" />
      </svg>
      {withWordmark && (
        <span className={cn("text-xl font-extrabold tracking-tight", inverted ? "text-cream" : "text-brand")}>
          {t.meta.siteName}
        </span>
      )}
    </span>
  );
}
