/**
 * SelectField: labelled native <select>.
 * Native on purpose: best keyboard, screen-reader and mobile support for free.
 */
import type { ReactNode, SelectHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { Icon } from "../Icon";
import { CONTROL_CLASSES } from "./controlClasses";
import { Field } from "./Field";

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectFieldProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "id" | "children"> {
  label: ReactNode;
  options: readonly SelectOption[];
  /** Text of the empty first option, e.g. "Choose…". */
  placeholder?: string;
  hint?: ReactNode;
  error?: ReactNode;
  fieldClassName?: string;
}

/** Labelled dropdown with a chevron on the end side (right in EN, left in AR). */
export function SelectField({
  label,
  options,
  placeholder,
  hint,
  error,
  required,
  fieldClassName,
  className,
  ...rest
}: SelectFieldProps) {
  return (
    <Field label={label} hint={hint} error={error} required={required} className={fieldClassName}>
      {(control) => (
        <div className="relative">
          <select className={cn(CONTROL_CLASSES, "h-11 appearance-none pe-10", className)} {...rest} {...control}>
            {placeholder !== undefined && <option value="">{placeholder}</option>}
            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <Icon
            name="chevron-down"
            size={18}
            className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-muted"
          />
        </div>
      )}
    </Field>
  );
}
