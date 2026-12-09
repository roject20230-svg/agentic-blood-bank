/**
 * Scroll reveal: children fade and slide up once when they enter the viewport.
 * Uses IntersectionObserver under the hood (motion's `whileInView`) and runs
 * only once, so scrolling back up costs nothing.
 *
 * <Stagger> + <StaggerItem> reveal a list one item after another.
 */
import { m, type Variants } from "motion/react";
import type { ReactNode } from "react";
import { DURATION, EASE_OUT } from "../tokens";

/** Hidden -> shown, transform + opacity only. */
const itemVariants: Variants = {
  hidden: { opacity: 0, y: 16 },
  shown: { opacity: 1, y: 0, transition: { duration: DURATION.slow, ease: EASE_OUT } },
};

/** How much of the element must be visible before it reveals (0-1). */
const VIEWPORT = { once: true, amount: 0.2 } as const;

interface RevealProps {
  children: ReactNode;
  className?: string;
  /** Delay in seconds, for hand-tuned sequences. */
  delay?: number;
  /** Render as another element (default div). */
  as?: "div" | "section" | "li" | "article";
}

/** Reveal a single block on scroll. */
export function Reveal({ children, className, delay = 0, as = "div" }: RevealProps) {
  const Component = m[as];
  return (
    <Component
      className={className}
      initial="hidden"
      whileInView="shown"
      viewport={VIEWPORT}
      variants={itemVariants}
      transition={{ delay }}
    >
      {children}
    </Component>
  );
}

interface StaggerProps {
  children: ReactNode;
  className?: string;
  /** Seconds between two items (default 0.06). */
  gap?: number;
  as?: "div" | "ul" | "ol" | "section";
}

/** Container that reveals its <StaggerItem> children one after another. */
export function Stagger({ children, className, gap = 0.06, as = "div" }: StaggerProps) {
  const Component = m[as];
  return (
    <Component
      className={className}
      initial="hidden"
      whileInView="shown"
      // "some": start as soon as the list enters the screen. A share of the whole list
      // (amount: 0.2) is never visible at once when the list is many screens tall.
      viewport={{ once: true, amount: "some" }}
      variants={{ hidden: {}, shown: { transition: { staggerChildren: gap } } }}
    >
      {children}
    </Component>
  );
}

interface StaggerItemProps {
  children: ReactNode;
  className?: string;
  as?: "div" | "li" | "article";
}

/** One item inside <Stagger>. */
export function StaggerItem({ children, className, as = "div" }: StaggerItemProps) {
  const Component = m[as];
  return (
    <Component className={className} variants={itemVariants}>
      {children}
    </Component>
  );
}
