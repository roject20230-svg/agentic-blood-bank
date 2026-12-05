/**
 * PulseLine: the ECG / heartbeat motif. A flat line with heartbeat spikes at
 * the given positions draws itself (stroke-dashoffset) the first time it is on
 * screen, then a small glowing dot travels along it, in the reading direction
 * (the drawing is mirrored in RTL). Used as the connector between "How it
 * works" steps and as a subtle section divider. Decorative only (aria-hidden).
 *
 * The path is built in real pixels from the measured width, so the beats keep
 * their shape at every screen size. Reduced motion: the line is shown drawn
 * (global CSS) and the dot is not rendered.
 */
import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { useInViewOnce } from "../motion/useInView";

const HEIGHT = 40;
const MID = HEIGHT / 2;
/** Matches --draw-duration + --draw-delay of the line (global.css draw-path). */
const DRAW_MS = 1400;

/** One heartbeat (P wave, QRS spike, T wave) centred on x. */
function beat(x: number): string {
  return [
    `L${x - 34},${MID}`,
    `Q${x - 28},${MID - 7} ${x - 22},${MID}`,
    `L${x - 8},${MID}`,
    `L${x - 5},${MID + 4}`,
    `L${x},${MID - 17}`,
    `L${x + 5},${MID + 14}`,
    `L${x + 9},${MID}`,
    `L${x + 16},${MID}`,
    `Q${x + 25},${MID - 9} ${x + 34},${MID}`,
  ].join(" ");
}

/** The full path for `width` px with beats at the given fractions (0-1). */
export function pulsePath(width: number, beats: readonly number[]): string {
  const xs = [...beats].sort((a, b) => a - b).map((fraction) => Math.min(width - 40, Math.max(40, fraction * width)));
  return `M0,${MID} ${xs.map(beat).join(" ")} L${width},${MID}`;
}

interface PulseLineProps {
  /** Where the heartbeats are, as fractions of the width (default: centre). */
  beats?: readonly number[];
  /** Fade both ends into the background (section divider). */
  fadeEdges?: boolean;
  className?: string;
}

export function PulseLine({ beats = [0.5], fadeEdges = false, className }: PulseLineProps) {
  const [ref, shown] = useInViewOnce<HTMLDivElement>(0.5);
  const [width, setWidth] = useState(0);
  const [dot, setDot] = useState(false);
  const motionRef = useRef<SVGAnimateMotionElement>(null);
  const pathId = useId();

  useEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry?.contentRect.width ?? 0)));
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref]);

  // The travelling dot starts once the line has finished drawing.
  useEffect(() => {
    if (!shown || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    const timer = window.setTimeout(() => setDot(true), DRAW_MS);
    return () => window.clearTimeout(timer);
  }, [shown]);

  useEffect(() => {
    if (dot) motionRef.current?.beginElement();
  }, [dot, width]);

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className={cn(
        "pointer-events-none h-10 w-full text-brand",
        fadeEdges && "[mask-image:linear-gradient(90deg,transparent,black_20%,black_80%,transparent)]",
        className,
      )}
    >
      {width > 0 && (
        <svg
          width={width}
          height={HEIGHT}
          viewBox={`0 0 ${width} ${HEIGHT}`}
          data-shown={shown || undefined}
          className="overflow-visible rtl:-scale-x-100"
          style={{ ["--draw-duration" as string]: "1200ms", ["--draw-delay" as string]: "200ms" }}
        >
          <path
            id={pathId}
            className="draw-path"
            d={pulsePath(width, beats)}
            pathLength={1}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {dot && (
            <g>
              <circle r="9" fill="currentColor" opacity="0.18" />
              <circle r="4" fill="currentColor" />
              <animateMotion ref={motionRef} dur="5s" repeatCount="indefinite" begin="indefinite" rotate="0">
                <mpath href={`#${pathId}`} />
              </animateMotion>
            </g>
          )}
        </svg>
      )}
    </div>
  );
}
