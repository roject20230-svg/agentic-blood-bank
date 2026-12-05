/**
 * Alert: an inline message inside the page (not a popup).
 * Danger/warning alerts use role="alert" (announced immediately); info and
 * success use role="status" (announced politely).
 */
import type { ReactNode } from "react";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/cn";
import { Icon, type IconName } from "../Icon";

export type AlertTone = "info" | "success" | "warning" | "danger";

const TONES: Record<AlertTone, { box: string; icon: IconName; iconColor: string }> = {
  info: { box: "bg-info-soft border-info/25", icon: "info", iconColor: "text-info" },
  success: { box: "bg-success-soft border-success/30", icon: "check-circle", iconColor: "text-success-strong" },
  warning: { box: "bg-warning-soft border-warning/30", icon: "alert-triangle", iconColor: "text-warning-strong" },
  danger: { box: "bg-danger-soft border-danger/30", icon: "alert-triangle", iconColor: "text-danger" },
};

export interface AlertProps {
  tone?: AlertTone;
  title?: ReactNode;
  children?: ReactNode;
  /** Optional action, e.g. a "Try again" button. */
  action?: ReactNode;
  /** Shows a close button when provided. */
  onDismiss?: () => void;
  className?: string;
}

/** Inline feedback message with icon, optional title, action and dismiss button. */
export function Alert({ tone = "info", title, children, action, onDismiss, className }: AlertProps) {
  const { t } = useI18n();
  const style = TONES[tone];
  const urgent = tone === "danger" || tone === "warning";
  return (
    <div
      role={urgent ? "alert" : "status"}
      className={cn("flex items-start gap-3 rounded-md border p-4 text-ink", style.box, className)}
    >
      <Icon name={style.icon} size={22} className={cn("mt-0.5", style.iconColor)} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {title && <p className="font-bold">{title}</p>}
        {children && <div className="text-sm leading-relaxed">{children}</div>}
        {action && <div className="mt-2">{action}</div>}
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="-m-1 rounded-sm p-1 text-muted transition-colors hover:text-ink"
          aria-label={t.a11y.dismiss}
        >
          <Icon name="x" size={18} />
        </button>
      )}
    </div>
  );
}
