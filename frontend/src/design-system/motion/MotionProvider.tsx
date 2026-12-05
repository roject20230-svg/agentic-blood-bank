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

/** Resolves after the page's `load` event, once the main thread is idle (max ~1 s wait). */
function pageSettled(): Promise<void> {
  return new Promise((resolve) => {
    const idle = () => {
      if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(() => resolve(), { timeout: 1000 });
      else window.setTimeout(resolve, 200); // Safari has no requestIdleCallback
    };
    if (document.readyState === "complete") idle();
    else window.addEventListener("load", idle, { once: true });
  });
}

/**
 * Animation features download only after the page has loaded: the first paint
 * (hero text and image, all CSS-animated) never waits for them, and on phones
 * they stay out of the LCP's critical path. Scroll reveals below the fold
 * simply start once they arrive.
 */
const loadFeatures = () =>
  pageSettled()
    .then(() => import("./features"))
    .then((mod) => mod.default);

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
