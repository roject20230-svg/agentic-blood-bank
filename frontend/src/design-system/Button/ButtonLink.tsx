/**
 * ButtonLink: a router link that looks like a <Button>.
 * Use it for navigation ("Become a donor"); use <Button> for actions.
 */
import type { ReactNode } from "react";
import { Link, type LinkProps } from "react-router-dom";
import { Icon, type IconName } from "../Icon";
import { buttonClasses, type ButtonStyleProps } from "./buttonClasses";

export interface ButtonLinkProps extends LinkProps, ButtonStyleProps {
  leadingIcon?: IconName;
  trailingIcon?: IconName;
  children: ReactNode;
}

/** A styled react-router <Link>. */
export function ButtonLink({
  variant,
  size,
  fullWidth,
  leadingIcon,
  trailingIcon,
  className,
  children,
  ...rest
}: ButtonLinkProps) {
  const iconSize = size === "sm" ? 16 : 20;
  return (
    <Link className={buttonClasses({ variant, size, fullWidth }, className)} {...rest}>
      {leadingIcon && <Icon name={leadingIcon} size={iconSize} />}
      {children}
      {trailingIcon && <Icon name={trailingIcon} size={iconSize} />}
    </Link>
  );
}
