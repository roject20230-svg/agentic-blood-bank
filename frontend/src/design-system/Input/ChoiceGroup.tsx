/**
 * ChoiceGroup: a set of large tappable options (radio = one, checkbox = many).
 * Used for questions such as "Have you donated before?" or "Preferred channel".
 *
 * Native inputs inside a <fieldset>/<legend>, so keyboard and screen-reader
 * behaviour is standard; the card look is pure CSS (`has-[:checked]`).
 */
import { useId, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Icon } from "../Icon";

export interface Choice<V extends string> {
  value: V;
  label: ReactNode;
  description?: ReactNode;
}

interface ChoiceGroupBaseProps<V extends string> {
  legend: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  options: readonly Choice<V>[];
  /** Grid columns from `sm` up (default 1). */
  columns?: 1 | 2 | 3;
  required?: boolean;
  className?: string;
}

interface RadioProps<V extends string> extends ChoiceGroupBaseProps<V> {
  type: "radio";
  value: V | undefined;
  onChange: (value: V) => void;
}

interface CheckboxProps<V extends string> extends ChoiceGroupBaseProps<V> {
  type: "checkbox";
  value: readonly V[];
  onChange: (value: V[]) => void;
}

export type ChoiceGroupProps<V extends string> = RadioProps<V> | CheckboxProps<V>;

const COLUMNS = { 1: "", 2: "sm:grid-cols-2", 3: "sm:grid-cols-3" };

/** Group of option cards with legend, hint and inline error. */
export function ChoiceGroup<V extends string>(props: ChoiceGroupProps<V>) {
  const { legend, hint, error, options, columns = 1, required, className } = props;
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;

  const isChecked = (value: V) => (props.type === "radio" ? props.value === value : props.value.includes(value));
  const toggle = (value: V) => {
    if (props.type === "radio") props.onChange(value);
    else props.onChange(isChecked(value) ? props.value.filter((v) => v !== value) : [...props.value, value]);
  };

  return (
    <fieldset
      className={cn("flex flex-col gap-3", className)}
      aria-describedby={[hintId, errorId].filter(Boolean).join(" ") || undefined}
      aria-invalid={error ? true : undefined}
    >
      <legend className="mb-1 text-base font-semibold text-ink">
        {legend}
        {required && (
          <span className="ms-1 text-brand" aria-hidden="true">
            *
          </span>
        )}
      </legend>
      {hint && (
        <p id={hintId} className="-mt-2 text-sm text-muted">
          {hint}
        </p>
      )}
      <div className={cn("grid gap-3", COLUMNS[columns])}>
        {options.map((option) => (
          <label
            key={option.value}
            className={cn(
              "group flex cursor-pointer items-start gap-3 rounded-md border bg-surface p-4 transition-colors duration-150",
              "has-[:checked]:border-brand has-[:checked]:bg-blush hover:border-border-strong",
              "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand",
              error ? "border-danger" : "border-border",
            )}
          >
            <input
              type={props.type}
              name={id}
              value={option.value}
              checked={isChecked(option.value)}
              onChange={() => toggle(option.value)}
              className="sr-only"
            />
            <span
              aria-hidden="true"
              className={cn(
                "mt-0.5 flex size-5 shrink-0 items-center justify-center border-2 border-border-strong text-surface transition-colors",
                props.type === "radio" ? "rounded-full" : "rounded-sm",
                "group-has-[:checked]:border-brand group-has-[:checked]:bg-brand",
              )}
            >
              <Icon name="check" size={14} className="opacity-0 transition-opacity group-has-[:checked]:opacity-100" />
            </span>
            <span className="flex flex-col gap-0.5">
              <span className="font-semibold text-ink">{option.label}</span>
              {option.description && (
                // muted on blush is below AA, so selected cards use a darker shade
                <span className="text-sm text-muted group-has-[:checked]:text-ink/80">{option.description}</span>
              )}
            </span>
          </label>
        ))}
      </div>
      {error && (
        <p id={errorId} className="flex items-center gap-1.5 text-sm font-semibold text-danger">
          <Icon name="alert-triangle" size={16} />
          {error}
        </p>
      )}
    </fieldset>
  );
}
