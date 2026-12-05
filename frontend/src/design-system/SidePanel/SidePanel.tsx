/**
 * SidePanel: a drawer that slides in from the END side (right in English, left
 * in Arabic) to show details without leaving the list. Same accessibility as
 * the modal: dialog role, focus trap, Escape, focus returns to the row.
 */
import { AnimatePresence, m } from "motion/react";
import { useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "@/i18n";
import { Icon } from "../Icon";
import { useDialogBehavior } from "../Modal/useDialogBehavior";

export interface SidePanelProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  /** Sticky action bar at the bottom. */
  footer?: ReactNode;
}

export function SidePanel(props: SidePanelProps) {
  return createPortal(<AnimatePresence>{props.open && <Panel {...props} />}</AnimatePresence>, document.body);
}

function Panel({ onClose, title, subtitle, children, footer }: SidePanelProps) {
  const { t, dir } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useDialogBehavior(ref, onClose);
  const offscreen = dir === "rtl" ? "-100%" : "100%";

  return (
    <div className="fixed inset-0 z-50" dir={dir}>
      <m.div
        className="absolute inset-0 bg-scrim"
        aria-hidden="true"
        onClick={onClose}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      />
      <m.div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="absolute inset-y-0 end-0 flex w-full max-w-xl flex-col bg-surface shadow-overlay outline-none"
        initial={{ x: offscreen }}
        animate={{ x: 0 }}
        exit={{ x: offscreen }}
        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      >
        <header className="flex items-start justify-between gap-4 border-b border-border p-5">
          <div className="min-w-0">
            <h2 id={titleId} className="text-h4 font-semibold text-ink">
              {title}
            </h2>
            {subtitle && <div className="mt-1 text-sm text-muted">{subtitle}</div>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-sm p-2 text-muted transition-colors hover:bg-blush hover:text-brand-deep"
            aria-label={t.a11y.close}
          >
            <Icon name="x" size={20} />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
        {footer && <footer className="flex flex-wrap justify-end gap-3 border-t border-border p-4">{footer}</footer>}
      </m.div>
    </div>
  );
}
