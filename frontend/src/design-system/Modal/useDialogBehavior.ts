/**
 * Keyboard and focus behaviour every modal dialog needs (WAI-ARIA dialog pattern):
 * - focus moves into the dialog when it opens and returns to the trigger on close;
 * - Tab / Shift+Tab cycle inside the dialog (focus trap);
 * - Escape closes it (only the topmost dialog when they are stacked);
 * - the page behind does not scroll.
 */
import { useEffect, useRef, type RefObject } from "react";

/** Open dialogs, innermost last: only the top one reacts to Escape/Tab (dialog over a side panel). */
const openDialogs: HTMLElement[] = [];

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * @param panelRef - the dialog element.
 * @param onClose - called when the user presses Escape.
 */
export function useDialogBehavior(panelRef: RefObject<HTMLElement | null>, onClose: () => void): void {
  // Latest onClose in a ref: parents often pass an inline arrow, and re-running the
  // effect on every render would steal focus back to the first field.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return undefined;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const focusables = () => Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE));
    (focusables()[0] ?? panel).focus();

    openDialogs.push(panel);
    const onKeyDown = (event: KeyboardEvent) => {
      if (openDialogs[openDialogs.length - 1] !== panel) return;
      if (event.key === "Escape") {
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusables();
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) {
        event.preventDefault();
        return;
      }
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    // `scrollbar-gutter: stable` (global.css) prevents a layout jump when the scrollbar hides.
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = "hidden";
    document.addEventListener("keydown", onKeyDown);

    return () => {
      openDialogs.splice(openDialogs.indexOf(panel), 1);
      document.removeEventListener("keydown", onKeyDown);
      root.style.overflow = previousOverflow;
      previouslyFocused?.focus();
    };
  }, [panelRef]);
}
