/**
 * App-wide animation settings.
 *
 * - LazyMotion + `m.*` components keep the initial bundle small: animation
 *   features download after the page is interactive (`strict` forbids the
 *   heavy `motion.*` components so nobody re-adds them by accident).
 * - `reducedMotion="user"` turns off transform animations for people who ask
 *   their OS for reduced motion (opacity fades remain, they are harmless).
 * - Default transition: 200 ms ease-out, matching tokens.css.
 */
import { LazyMotion, MotionConfig } from "motion/react";
import type { ReactNode } from "react";
import { DURATION, EASE_OUT } from "../tokens";

const loadFeatures = () => import("./features").then((mod) => mod.default);

/** Wrap the app once, in app/providers.tsx. */
export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={loadFeatures} strict>
      <MotionConfig reducedMotion="user" transition={{ duration: DURATION.base, ease: EASE_OUT }}>
        {children}
      </MotionConfig>
    </LazyMotion>
  );
}
