/**
 * QrCode: renders a QR code as inline SVG. The `qrcode` library (~25 KB) is
 * downloaded only when a QR is first shown (label and van screens).
 */
import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import { Skeleton } from "../Skeleton";

export interface QrCodeProps {
  value: string;
  /** Rendered size in px. */
  size?: number;
  /** Accessible description, e.g. "QR code for van BB-MU-014". */
  label: string;
  className?: string;
}

export function QrCode({ value, size = 160, label, className }: QrCodeProps) {
  const [svg, setSvg] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    // Colours come from the design tokens (ink on surface), never hard-coded.
    const css = getComputedStyle(document.documentElement);
    const dark = css.getPropertyValue("--color-ink").trim();
    const light = css.getPropertyValue("--color-surface").trim();
    void import("qrcode").then((QR) =>
      QR.toString(value, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark, light } }).then(
        (markup) => {
          if (!cancelled) setSvg(markup);
        },
      ),
    );
    return () => {
      cancelled = true;
    };
  }, [value]);

  if (!svg) return <Skeleton className={className} />;
  return (
    <div
      role="img"
      aria-label={label}
      className={cn("bg-surface [&>svg]:h-full [&>svg]:w-full", className)}
      style={{ width: size, height: size }}
      // SVG generated locally by the qrcode library from our own text: no user HTML is injected.
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
