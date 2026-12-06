/**
 * HighlightedText: renders a heading string where ONE word is wrapped in
 * [brackets], e.g. "From a quick check to a saved [life]". The bracketed word
 * turns brand red (gold on red sections) and gets a hand-drawn SVG underline
 * that draws itself (stroke-dashoffset) the first time it is on screen.
 * Plain strings without brackets render unchanged.
 */
import { Fragment, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useInViewOnce } from "../motion/useInView";

/** Split "a [b] c" into ["a ", "b", " c"]: odd indexes are highlighted. */
export function splitHighlight(text: string): string[] {
  return text.split(/\[([^\]]+)\]/);
}

/** Remove the [brackets] (for document titles, aria labels, plain text). */
export function stripHighlight(text: string): string {
  return text.replace(/\[([^\]]+)\]/g, "$1");
}

interface HighlightProps {
  children: ReactNode;
  /** Gold-light on red/dark sections instead of brand red. */
  inverted?: boolean;
}

/** One highlighted word with its self-drawing underline. */
export function Highlight({ children, inverted = false }: HighlightProps) {
  const [ref, shown] = useInViewOnce<HTMLSpanElement>(0.6);
  return (
    <span
      ref={ref}
      data-shown={shown || undefined}
      className={cn("relative inline-block whitespace-nowrap", inverted ? "text-gold-light" : "text-brand")}
    >
      {children}
      <svg
        aria-hidden="true"
        viewBox="0 0 200 14"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-x-0 -bottom-2 h-3.5 w-full overflow-visible rtl:-scale-x-100"
      >
        {/* Two slightly different strokes read as a quick pen mark. */}
        <path
          className="draw-path"
          d="M3 9.5C42 4.5 88 3 130 5.5S184 10 197 6"
          pathLength={1}
          fill="none"
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
        <path
          className="draw-path opacity-50"
          style={{ ["--draw-delay" as string]: "450ms" }}
          d="M20 12.5C70 9 120 8.5 178 10.5"
          pathLength={1}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </span>
  );
}

interface HighlightedTextProps {
  text: string;
  inverted?: boolean;
}

/** A heading string with its [word] highlighted. */
export function HighlightedText({ text, inverted = false }: HighlightedTextProps) {
  const parts = splitHighlight(text);
  return (
    <>
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          <Highlight key={index} inverted={inverted}>
            {part}
          </Highlight>
        ) : (
          <Fragment key={index}>{part}</Fragment>
        ),
      )}
    </>
  );
}
