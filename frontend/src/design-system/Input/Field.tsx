/**
 * Field: label + control + hint + inline error, wired for accessibility.
 *
 * It generates the ids and passes `id`, `aria-describedby` and `aria-invalid`
 * to the control through a render function, so every input in the app is
 * labelled and announces its hint/error the same way.
 */
import { m } from "motion/react";
import { useId, type ReactNode } from "react";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/cn";
import { Icon } from "../Icon";

/** Props handed to the control inside a Field. */
export interface FieldControlProps {
  id: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
  required?: boolean;
}

export interface FieldProps {
  label: ReactNode;
  /** Helper text under the control. */
  hint?: ReactNode;
  /** Validation message; when set the control turns red and is announced as invalid. */
  error?: ReactNode;
  required?: boolean;
  className?: string;
  /** Render the control with the given accessibility props. */
  children: (control: FieldControlProps) => ReactNode;
}

/** Wraps any form control with a label, hint and error message. */
export function Field({ label, hint, error, required, className, children }: FieldProps) {
  const { t } = useI18n();
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-semibold text-ink">
        {label}
        {required && (
          <span className="ms-1 text-brand" aria-hidden="true" title={t.a11y.required}>
            *
          </span>
        )}
      </label>
      {children({ id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined, required })}
      {hint && (
        <p id={hintId} className="text-sm text-muted">
          {hint}
        </p>
      )}
      {error && (
        <m.p
          id={errorId}
          className="flex items-center gap-1.5 text-sm font-semibold text-danger"
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <Icon name="alert-triangle" size={16} />
          {error}
        </m.p>
      )}
    </div>
  );
}
