/**
 * FloatingDecor: soft blood-cell shapes that float very slowly behind a section.
 *
 * Performance & polish rules (from the brief):
 * - transform-only CSS animation (`animate-float`), 9-13 s per loop;
 * - paused while the section is off screen (IntersectionObserver toggles
 *   data-active) and stopped entirely with "reduce motion";
 * - every shape is positioned with a safety margin larger than its float
 *   distance, so no shape is ever cut by the section edge;
 * - hidden on small phones where it would crowd the content;
 * - aria-hidden: pure decoration.
 */
import { useEffect, useRef, useState } from "react";
import { images } from "@/assets/images";
import { cn } from "@/lib/cn";
import { Picture } from "../Picture";

type DecorImage = "bloodCell" | "floatingCells";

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
  /** Extra blur for "far away" cells. */
  blur?: boolean;
}

export interface FloatingDecorProps {
  items: readonly DecorItem[];
  className?: string;
}

/** Decorative floating layer; place as the `decor` prop of a Section. */
export function FloatingDecor({ items, className }: FloatingDecorProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    const observer = new IntersectionObserver(([entry]) => setActive(Boolean(entry?.isIntersecting)));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      data-active={active}
      aria-hidden="true"
      className={cn("pointer-events-none absolute inset-0 -z-10 hidden sm:block", className)}
    >
      {items.map((item, index) => (
        <div
          key={index}
          className="animate-float absolute"
          style={{
            top: item.top,
            insetInlineStart: item.start,
            width: item.size,
            opacity: item.opacity ?? 0.6,
            filter: item.blur ? "blur(2px)" : undefined,
            ["--float-duration" as string]: `${item.duration ?? 9}s`,
            ["--float-delay" as string]: `${item.delay ?? 0}s`,
          }}
        >
          <Picture image={images[item.image]} alt="" sizes={`${item.size}px`} className="w-full" />
        </div>
      ))}
    </div>
  );
}
