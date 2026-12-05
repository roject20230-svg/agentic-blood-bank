/** TextareaField: labelled multi-line input with hint and inline error. */
import type { ReactNode, TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { CONTROL_CLASSES } from "./controlClasses";
import { Field } from "./Field";

export interface TextareaFieldProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id"> {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  fieldClassName?: string;
}

/** Labelled <textarea>; vertical resize only so it never breaks the layout. */
export function TextareaField({ label, hint, error, required, fieldClassName, className, rows = 4, ...rest }: TextareaFieldProps) {
  return (
    <Field label={label} hint={hint} error={error} required={required} className={fieldClassName}>
      {(control) => (
        <textarea rows={rows} className={cn(CONTROL_CLASSES, "resize-y py-2.5", className)} {...rest} {...control} />
      )}
    </Field>
  );
}
