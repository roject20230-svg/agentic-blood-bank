/**
 * Picture: responsive raster image with AVIF + WebP sources and a PNG fallback.
 *
 * - Picks the smallest file that is sharp enough (`srcset` + `sizes`); every image
 *   ships 1×, 2× and 3× of its largest displayed size (scripts/optimize-images.mjs).
 * - Always sets width/height and a fixed aspect-ratio from the asset, so the browser
 *   reserves the space and nothing jumps while it loads (CLS = 0).
 * - `object-contain`: the whole subject (drop, cell, logo) is always visible; a box
 *   with another shape adds space around it instead of cutting it.
 * - Lazy by default; pass `priority` for the one image above the fold (LCP).
 */
import type { ImageSource, ResponsiveImage } from "@/assets/types";
import { cn } from "@/lib/cn";

export interface PictureProps {
  image: ResponsiveImage;
  /** Describe the image; pass "" for pure decoration (then it is hidden from screen readers). */
  alt: string;
  /** Rendered width hint for the browser, e.g. "(min-width: 1024px) 480px, 80vw". See `sizesForHeight`. */
  sizes: string;
  /** Above-the-fold image: load eagerly with high priority. */
  priority?: boolean;
  className?: string;
  /** Classes for the <picture> wrapper (layout positioning). */
  wrapperClassName?: string;
}

const srcSet = (sources: readonly ImageSource[]) => sources.map((s) => `${s.src} ${s.width}w`).join(", ");

/** CSS width (px) of `image` when shown `height` px tall. */
export function widthForHeight(image: ResponsiveImage, height: number): number {
  return Math.round((height * image.width) / image.height);
}

/**
 * `sizes` for an image whose HEIGHT is fixed by CSS (e.g. `h-40 md:h-48`).
 * @example sizesForHeight(images.bloodDrop3d, 160, { "(min-width: 768px)": 192 })
 */
export function sizesForHeight(image: ResponsiveImage, height: number, from: Record<string, number> = {}): string {
  const rules = Object.entries(from).map(([media, h]) => `${media} ${widthForHeight(image, h)}px`);
  return [...rules, `${widthForHeight(image, height)}px`].join(", ");
}

/** <picture> with AVIF and WebP sources and a PNG <img> fallback. */
export function Picture({ image, alt, sizes, priority = false, className, wrapperClassName }: PictureProps) {
  const fallback = image.png[image.png.length - 1];
  return (
    <picture className={wrapperClassName}>
      <source type="image/avif" srcSet={srcSet(image.avif)} sizes={sizes} />
      <source type="image/webp" srcSet={srcSet(image.webp)} sizes={sizes} />
      <img
        src={fallback?.src}
        srcSet={srcSet(image.png)}
        sizes={sizes}
        width={image.width}
        height={image.height}
        alt={alt}
        aria-hidden={alt === "" ? true : undefined}
        loading={priority ? "eager" : "lazy"}
        decoding={priority ? "sync" : "async"}
        fetchPriority={priority ? "high" : "auto"}
        draggable={false}
        style={{ aspectRatio: `${image.width} / ${image.height}` }}
        className={cn("h-auto max-w-full object-contain select-none", className)}
      />
    </picture>
  );
}
