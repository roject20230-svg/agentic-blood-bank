/**
 * Logo: "The Artery Drop" (exported from Figma, see scripts/optimize-images.mjs).
 *
 * Variants:
 * - "3d"      main logo, for sizes ≥ 40px (navbar, footer, hero);
 * - "icon"    simplified flat mark, crisp at small sizes (< 40px, favicons, chips);
 * - "reverse" white mark for red backgrounds.
 */
import { images, vectors } from "@/assets/images";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/cn";
import { Picture } from "../Picture";

export type LogoVariant = "3d" | "icon" | "reverse";

export interface LogoProps {
  variant?: LogoVariant;
  /** Height of the mark in px (default 44). */
  size?: number;
  /** Show the site name next to the mark (default true). */
  withWordmark?: boolean;
  /** Light wordmark for dark/red backgrounds. */
  inverted?: boolean;
  className?: string;
}

const ICON_RATIO = 130 / 140; // logo-icon.svg viewBox

/** Brand mark, optionally with the wordmark. */
export function Logo({ variant = "3d", size = 44, withWordmark = true, inverted = false, className }: LogoProps) {
  const { t } = useI18n();
  // With a wordmark the text names the logo; alone, the mark itself needs a name.
  const alt = withWordmark ? "" : t.meta.siteName;

  const mark =
    variant === "3d" ? (
      <Picture
        image={images.logoMark3d}
        alt={alt}
        sizes={`${Math.round((size * images.logoMark3d.width) / images.logoMark3d.height)}px`}
        priority
        className="w-auto"
        wrapperClassName="flex shrink-0"
      />
    ) : (
      <img
        src={variant === "reverse" ? vectors.logoIconReverse : vectors.logoIcon}
        width={Math.round(size * ICON_RATIO)}
        height={size}
        alt={alt}
        aria-hidden={alt === "" ? true : undefined}
        className="shrink-0"
      />
    );

  return (
    <span className={cn("inline-flex items-center gap-2.5", className)} style={{ ["--logo-h" as string]: `${size}px` }}>
      <span className="flex [&_img]:h-(--logo-h)">{mark}</span>
      {withWordmark && (
        <span className={cn("text-xl font-extrabold tracking-tight", inverted ? "text-cream" : "text-brand")}>
          {t.meta.siteName}
        </span>
      )}
    </span>
  );
}
