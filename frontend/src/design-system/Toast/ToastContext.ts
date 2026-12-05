/** Toast context and hook, separate from the provider so components import only what they need. */
import { createContext, useContext } from "react";

export type ToastTone = "success" | "info" | "warning" | "danger";

/** What callers pass to `toast.show()`. */
export interface ToastInput {
  tone?: ToastTone;
  title: string;
  description?: string;
  /** Milliseconds before it closes itself (default 1800). */
  duration?: number;
}

export interface ToastApi {
  /** Show a toast; returns its id so it can be dismissed early. */
  show: (toast: ToastInput) => string;
  dismiss: (id: string) => void;
}

export const ToastContext = createContext<ToastApi | null>(null);

/**
 * Show short confirmations: `const toast = useToast(); toast.show({ tone: "success", title: t.saved })`.
 * @throws when used outside <ToastProvider>.
 */
export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error("useToast() must be used inside <ToastProvider>.");
  return api;
}
