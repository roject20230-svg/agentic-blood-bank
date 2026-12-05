/**
 * Modal: a dialog above the page (success messages, confirmations).
 *
 * Accessible: role="dialog", aria-modal, labelled by its title, focus trapped,
 * Escape and backdrop click close it, focus returns to the trigger.
 * Animated: backdrop fades, panel fades + rises (transform/opacity only).
 * Bottom sheet on phones, centred card from `sm` up.
 */
import { AnimatePresence, m } from "motion/react";
import { useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/cn";
import { Icon } from "../Icon";
import { useDialogBehavior } from "./useDialogBehavior";

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  /** Short text under the title, read by screen readers with the title. */
  description?: ReactNode;
  children?: ReactNode;
  /** Action buttons, aligned to the end side. */
  footer?: ReactNode;
  /** Optional illustration/icon above the title (e.g. a success check). */
  media?: ReactNode;
  size?: "sm" | "md" | "lg";
}

const SIZES = { sm: "sm:max-w-sm", md: "sm:max-w-md", lg: "sm:max-w-2xl" };

/** Renders nothing when closed; animates in and out when `open` changes. */
export function Modal(props: ModalProps) {
  return createPortal(<AnimatePresence>{props.open && <ModalPanel {...props} />}</AnimatePresence>, document.body);
}

function ModalPanel({ onClose, title, description, children, footer, media, size = "md" }: ModalProps) {
  const { t, dir } = useI18n();
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  useDialogBehavior(panelRef, onClose);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4" dir={dir}>
      <m.div
        className="absolute inset-0 bg-scrim"
        aria-hidden="true"
        onClick={onClose}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      />
      <m.div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className={cn(
          "relative flex max-h-[90dvh] w-full flex-col gap-4 overflow-y-auto rounded-t-lg bg-surface p-6 shadow-overlay sm:rounded-lg",
          SIZES[size],
        )}
        initial={{ opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.98 }}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute end-3 top-3 rounded-sm p-2 text-muted transition-colors hover:bg-blush hover:text-brand-deep"
          aria-label={t.a11y.close}
        >
          <Icon name="x" size={20} />
        </button>
        {media && <div className="flex justify-center">{media}</div>}
        <div className="flex flex-col gap-2 pe-8">
          <h2 id={titleId} className="text-xl font-bold text-ink">
            {title}
          </h2>
          {description && (
            <p id={descriptionId} className="text-muted">
              {description}
            </p>
          )}
        </div>
        {children}
        {footer && <div className="mt-2 flex flex-wrap justify-end gap-3">{footer}</div>}
      </m.div>
    </div>
  );
}
