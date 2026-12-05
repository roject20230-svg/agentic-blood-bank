/**
 * Picture: responsive raster image with WebP + PNG fallback.
 *
 * - Picks the smallest file that is sharp enough (`srcset` + `sizes`).
 * - Always sets width/height from the asset, so the browser reserves the
 *   space and nothing jumps while it loads (CLS = 0).
 * - Lazy by default; pass `priority` for the one image above the fold (LCP).
 */
import type { ImageSource, ResponsiveImage } from "@/assets/types";
import { cn } from "@/lib/cn";

export interface PictureProps {
  image: ResponsiveImage;
  /** Describe the image; pass "" for pure decoration (then it is hidden from screen readers). */
  alt: string;
  /** Rendered width hint for the browser, e.g. "(min-width: 1024px) 480px, 80vw". */
  sizes: string;
  /** Above-the-fold image: load eagerly with high priority. */
  priority?: boolean;
  className?: string;
  /** Classes for the <picture> wrapper (layout positioning). */
  wrapperClassName?: string;
}

const srcSet = (sources: readonly ImageSource[]) => sources.map((s) => `${s.src} ${s.width}w`).join(", ");

/** <picture> with WebP sources and a PNG <img> fallback. */
export function Picture({ image, alt, sizes, priority = false, className, wrapperClassName }: PictureProps) {
  const fallback = image.png[image.png.length - 1];
  return (
    <picture className={wrapperClassName}>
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
        className={cn("h-auto max-w-full select-none", className)}
      />
    </picture>
  );
}
