/**
 * PasswordField: labelled password input with a show/hide toggle button
 * (announced with aria-pressed). Passwords are typed left to right in both languages,
 * so the toggle always sits on the RIGHT, where it cannot cover the first characters.
 */
import { useState, type ReactNode } from "react";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/cn";
import { Icon } from "../Icon";
import { CONTROL_CLASSES } from "./controlClasses";
import { Field } from "./Field";
import type { InputProps } from "./Input";

export interface PasswordFieldProps extends Omit<InputProps, "id" | "type" | "leadingIcon"> {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  fieldClassName?: string;
}

/** Password input with visibility toggle. */
export function PasswordField({ label, hint, error, required, fieldClassName, className, ...rest }: PasswordFieldProps) {
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);
  return (
    <Field label={label} hint={hint} error={error} required={required} className={fieldClassName}>
      {(control) => (
        <div className="relative">
          <input
            type={visible ? "text" : "password"}
            dir="ltr"
            className={cn(CONTROL_CLASSES, "h-11 pr-12 text-left", className)}
            {...rest}
            {...control}
          />
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-pressed={visible}
            aria-label={visible ? t.a11y.hidePassword : t.a11y.showPassword}
            className="absolute right-1 top-1/2 -translate-y-1/2 rounded-sm p-2 text-muted transition-colors hover:text-brand"
          >
            <Icon name={visible ? "eye-off" : "eye"} size={18} />
          </button>
        </div>
      )}
    </Field>
  );
}
