/**
 * Checkbox: native checkbox (accessible by default) tinted with the brand color,
 * with its label beside it and an optional inline error.
 */
import { useId, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "id"> {
  label: ReactNode;
  error?: ReactNode;
}

/** A labelled checkbox; the whole label is clickable (44px-friendly). */
export function Checkbox({ label, error, className, ...rest }: CheckboxProps) {
  const id = useId();
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <label htmlFor={id} className="flex cursor-pointer items-start gap-3 py-1 text-base text-ink">
        <input
          id={id}
          type="checkbox"
          className="mt-1 size-5 shrink-0 cursor-pointer accent-brand"
          aria-invalid={error ? true : undefined}
          aria-describedby={errorId}
          {...rest}
        />
        <span>{label}</span>
      </label>
      {error && (
        <p id={errorId} className="ms-8 text-sm font-semibold text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
