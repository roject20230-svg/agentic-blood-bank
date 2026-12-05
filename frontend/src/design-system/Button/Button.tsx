/**
 * Button: the one clickable action component.
 * States: default, hover, pressed, focus, loading (spinner + aria-busy, not
 * clickable), disabled. Use <ButtonLink> instead when it navigates.
 */
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Icon, type IconName } from "../Icon";
import { Spinner } from "../Spinner";
import { buttonClasses, type ButtonStyleProps } from "./buttonClasses";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, ButtonStyleProps {
  /** Show a spinner and block clicks while an action runs. */
  loading?: boolean;
  /** Icon before the label (start side: left in EN, right in AR). */
  leadingIcon?: IconName;
  /** Icon after the label; arrows mirror automatically in RTL. */
  trailingIcon?: IconName;
  children: ReactNode;
}

/** A styled <button>. Defaults to type="button" so it never submits a form by accident. */
export function Button({
  variant,
  size,
  fullWidth,
  loading = false,
  leadingIcon,
  trailingIcon,
  disabled,
  className,
  type = "button",
  children,
  ...rest
}: ButtonProps) {
  const iconSize = size === "sm" ? 16 : 20;
  return (
    <button
      type={type}
      className={buttonClasses({ variant, size, fullWidth }, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <Spinner size={iconSize} /> : leadingIcon && <Icon name={leadingIcon} size={iconSize} />}
      {children}
      {trailingIcon && !loading && <Icon name={trailingIcon} size={iconSize} />}
    </button>
  );
}
