/**
 * Route transition class for a layout's page wrapper (keyed by pathname).
 * Returns "animate-page" (200 ms fade + small rise, global.css) only after the
 * first navigation: the first page paints immediately, so its largest image
 * or text (LCP) is never held back by a fade.
 */
import { useRef } from "react";

export function usePageEnter(pathname: string): string {
  const first = useRef(pathname);
  const navigated = useRef(false);
  if (pathname !== first.current) navigated.current = true;
  return navigated.current ? "animate-page" : "";
}
