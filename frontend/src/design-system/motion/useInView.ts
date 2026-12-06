/**
 * Viewport helpers built on IntersectionObserver (no animation library needed).
 * - useInViewOnce: becomes true the first time the element is visible, and
 *   stays true (one-time reveals: underline draws, ECG line, counters).
 * - useNearViewport: true once the element comes within `margin` of the
 *   viewport, used to start loading a lazy section just before it is seen.
 * Browsers without IntersectionObserver get `true` straight away.
 */
import { useEffect, useRef, useState, type RefObject } from "react";

function useObserverOnce<T extends Element>(options: IntersectionObserverInit): [RefObject<T | null>, boolean] {
  const ref = useRef<T>(null);
  const [hit, setHit] = useState(false);
  const { rootMargin, threshold } = options;
  useEffect(() => {
    const node = ref.current;
    if (!node || hit) return undefined;
    if (!("IntersectionObserver" in window)) {
      setHit(true);
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setHit(true);
          observer.disconnect();
        }
      },
      { rootMargin, threshold },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hit, rootMargin, threshold]);
  return [ref, hit];
}

/** True after the element has been at least `amount` (0-1) visible once. */
export function useInViewOnce<T extends Element = HTMLElement>(amount = 0.4): [RefObject<T | null>, boolean] {
  return useObserverOnce<T>({ threshold: amount });
}

/** True once the element is within `margin` (CSS length) of the viewport. */
export function useNearViewport<T extends Element = HTMLElement>(margin = "600px"): [RefObject<T | null>, boolean] {
  return useObserverOnce<T>({ rootMargin: `${margin} 0px` });
}
