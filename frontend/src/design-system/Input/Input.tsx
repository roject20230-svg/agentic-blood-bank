/**
 * Input and TextField.
 * - `Input`: the bare styled <input>, for custom layouts.
 * - `TextField`: label + input + hint + error in one component (most forms).
 */
import type { InputHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Icon, type IconName } from "../Icon";
import { CONTROL_CLASSES } from "./controlClasses";
import { Field } from "./Field";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  /** Icon inside the field at the start side (e.g. search, mail). */
  leadingIcon?: IconName;
}

/** A styled text input. */
export function Input({ leadingIcon, className, dir, ...rest }: InputProps) {
  if (!leadingIcon) return <input dir={dir} className={cn(CONTROL_CLASSES, "h-11", className)} {...rest} />;
  // The wrapper shares the input's direction, so an LTR field (phone, email) keeps
  // its icon and its padding on the same side in Arabic pages.
  return (
    <div className="relative" dir={dir}>
      <Icon
        name={leadingIcon}
        size={18}
        className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted"
      />
      <input dir={dir} className={cn(CONTROL_CLASSES, "h-11 ps-10", className)} {...rest} />
    </div>
  );
}

export interface TextFieldProps extends Omit<InputProps, "id"> {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  /** Class for the wrapper (layout), not the input. */
  fieldClassName?: string;
}

/** Labelled input with hint and inline error. */
export function TextField({ label, hint, error, required, fieldClassName, ...inputProps }: TextFieldProps) {
  return (
    <Field label={label} hint={hint} error={error} required={required} className={fieldClassName}>
      {(control) => <Input {...inputProps} {...control} />}
    </Field>
  );
}
