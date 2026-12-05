/**
 * ToastProvider: renders the toast stack and offers `useToast()`.
 *
 * - Toasts close themselves after 1.8 s (spec), or on the close button.
 * - The list is an always-present live region, so screen readers announce
 *   new toasts; danger toasts use role="alert" to interrupt.
 * - Enter: fade + rise; exit: fade + shrink; others slide into place with a
 *   transform-based layout animation.
 */
import { AnimatePresence, m } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/cn";
import { Icon, type IconName } from "../Icon";
import { ToastContext, type ToastApi, type ToastInput, type ToastTone } from "./ToastContext";

const DEFAULT_DURATION_MS = 1800;
const MAX_VISIBLE = 3;

interface ToastItem extends Required<Omit<ToastInput, "description">> {
  id: string;
  description?: string;
}

const TONES: Record<ToastTone, { icon: IconName; color: string }> = {
  success: { icon: "check-circle", color: "text-success" },
  info: { icon: "info", color: "text-info" },
  warning: { icon: "alert-triangle", color: "text-warning" },
  danger: { icon: "alert-triangle", color: "text-danger" },
};

let nextId = 0;

/** Wrap the app once (app/providers.tsx). Must be inside I18nProvider for its labels. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((list) => list.filter((toast) => toast.id !== id));
  }, []);

  const show = useCallback((input: ToastInput) => {
    nextId += 1;
    const id = `toast-${nextId}`;
    const toast: ToastItem = { tone: "success", duration: DEFAULT_DURATION_MS, ...input, id };
    setToasts((list) => [...list, toast].slice(-MAX_VISIBLE));
    return id;
  }, []);

  const api = useMemo<ToastApi>(() => ({ show, dismiss }), [show, dismiss]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <ToastViewport toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}

function ToastViewport({ toasts, onDismiss }: { toasts: ToastItem[]; onDismiss: (id: string) => void }) {
  const { t } = useI18n();
  return (
    <section aria-label={t.a11y.notifications} className="pointer-events-none fixed inset-x-4 bottom-4 z-[60] sm:start-auto sm:end-6 sm:bottom-6 sm:w-96">
      <ol aria-live="polite" className="flex flex-col gap-3">
        <AnimatePresence initial={false}>
          {toasts.map((toast) => (
            <ToastCard key={toast.id} toast={toast} onDismiss={onDismiss} closeLabel={t.a11y.dismiss} />
          ))}
        </AnimatePresence>
      </ol>
    </section>
  );
}

interface ToastCardProps {
  toast: ToastItem;
  onDismiss: (id: string) => void;
  closeLabel: string;
}

function ToastCard({ toast, onDismiss, closeLabel }: ToastCardProps) {
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    timer.current = window.setTimeout(() => onDismiss(toast.id), toast.duration);
    return () => window.clearTimeout(timer.current);
  }, [toast.id, toast.duration, onDismiss]);

  const tone = TONES[toast.tone];
  return (
    <m.li
      layout
      role={toast.tone === "danger" ? "alert" : "status"}
      initial={{ opacity: 0, y: 16, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96 }}
      className="pointer-events-auto flex items-start gap-3 rounded-md border border-border bg-surface p-4 shadow-overlay"
    >
      <Icon name={tone.icon} size={22} className={cn("mt-0.5", tone.color)} />
      <div className="min-w-0 flex-1">
        <p className="font-bold text-ink">{toast.title}</p>
        {toast.description && <p className="text-sm text-muted">{toast.description}</p>}
      </div>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        className="-m-1 rounded-sm p-1 text-muted transition-colors hover:text-ink"
        aria-label={closeLabel}
      >
        <Icon name="x" size={18} />
      </button>
    </m.li>
  );
}
