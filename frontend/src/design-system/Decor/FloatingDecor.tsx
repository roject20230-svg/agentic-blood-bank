/**
 * FloatingDecor: soft blood-cell shapes that float very slowly behind a section.
 *
 * Performance & polish rules (from the brief):
 * - transform-only CSS animation (`animate-float`), 9-13 s per loop;
 * - paused while the section is off screen (IntersectionObserver toggles
 *   data-active) and stopped entirely with "reduce motion";
 * - every shape is clamped inside the section with a margin larger than its
 *   float distance (CSS clamp()), so no shape is ever cut by an edge, whatever
 *   the section's height or width, in LTR and RTL;
 * - sharp, never blurred: the files are 3× the shape's size (see Picture);
 * - hidden on small phones where it would crowd the content;
 * - aria-hidden: pure decoration.
 */
import { useEffect, useRef, useState } from "react";
import { images } from "@/assets/images";
import { cn } from "@/lib/cn";
import { Picture } from "../Picture";

type DecorImage = "bloodCell";

/** Float travel (px): see the float-soft keyframes in global.css (10px up + 4° rotation). */
const FLOAT_MARGIN = 14;

export interface DecorItem {
  image: DecorImage;
  /** Rendered width in px. */
  size: number;
  /** CSS top / start (logical left) inside the section, e.g. "12%". Keep away from edges. */
  top: string;
  start: string;
  /** Seconds per float loop (default 9). */
  duration?: number;
  /** Seconds before the loop starts (desynchronises shapes). */
  delay?: number;
  opacity?: number;
}

/** `value` (e.g. "84%") kept between the margin and the far edge minus the shape. */
const inside = (value: string, extent: number) =>
  `clamp(${FLOAT_MARGIN}px, ${value}, calc(100% - ${extent + FLOAT_MARGIN}px))`;

export interface FloatingDecorProps {
  items: readonly DecorItem[];
  /** Smallest breakpoint that shows the decor (default "sm"; "lg" = two-column layouts only). */
  visibleFrom?: "sm" | "lg";
  className?: string;
}

/** Decorative floating layer; place as the `decor` prop of a Section. */
export function FloatingDecor({ items, visibleFrom = "sm", className }: FloatingDecorProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    const observer = new IntersectionObserver(([entry]) =>
      setActive(Boolean(entry?.isIntersecting)),
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      data-active={active}
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 -z-10 hidden",
        visibleFrom === "lg" ? "lg:block" : "sm:block",
        className,
      )}
    >
      {items.map((item, index) => {
        const image = images[item.image];
        const height = Math.ceil((item.size * image.height) / image.width);
        return (
          <div
            key={index}
            className="animate-float absolute"
            style={{
              top: inside(item.top, height),
              insetInlineStart: inside(item.start, item.size),
              width: item.size,
              height,
              opacity: item.opacity ?? 0.6,
              ["--float-duration" as string]: `${item.duration ?? 9}s`,
              ["--float-delay" as string]: `${item.delay ?? 0}s`,
            }}
          >
            <Picture
              image={image}
              alt=""
              sizes={`${item.size}px`}
              className="w-full"
            />
          </div>
        );
      })}
    </div>
  );
}
