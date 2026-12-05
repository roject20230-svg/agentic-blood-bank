/**
 * NavLink: a navigation link that knows when it is the current page.
 *
 * Active: bold + red, with an underline that SLIDES from the previous active
 * link (motion shared-layout animation via `layoutId`; transform only).
 * The bold text width is reserved invisibly, so switching weight never makes
 * neighbouring links jump. Sets aria-current="page" automatically.
 *
 * Wrap a group of NavLinks in <LayoutGroup id="..."> so two menus on one page
 * (desktop + mobile) do not share one underline.
 */
import { m } from "motion/react";
import type { ReactNode } from "react";
import { NavLink as RouterNavLink } from "react-router-dom";
import { cn } from "@/lib/cn";

export interface NavLinkProps {
  to: string;
  children: ReactNode;
  /** Match the path exactly (use for "Home", otherwise it is active everywhere). */
  end?: boolean;
  /** "row" for the top bar, "stack" for the mobile menu. */
  layout?: "row" | "stack";
  className?: string;
  onClick?: () => void;
}

/** Router link with active styling and a sliding underline. */
export function NavLink({ to, children, end = false, layout = "row", className, onClick }: NavLinkProps) {
  return (
    <RouterNavLink
      to={to}
      end={end}
      onClick={onClick}
      className={({ isActive }) =>
        cn(
          "relative inline-flex items-center transition-colors duration-150 ease-out",
          layout === "row" ? "h-10 px-1 text-nav" : "h-12 w-full px-2 text-base",
          isActive ? "font-bold text-brand" : "font-medium text-ink hover:text-brand",
          className,
        )
      }
    >
      {({ isActive }) => (
        <>
          <span className="grid">
            {/* invisible bold copy reserves the active width */}
            <span className="invisible col-start-1 row-start-1 font-bold" aria-hidden="true">
              {children}
            </span>
            <span className="col-start-1 row-start-1">{children}</span>
          </span>
          {isActive && (
            <m.span
              layoutId="nav-underline"
              className={cn(
                "absolute rounded-full bg-brand",
                layout === "row" ? "inset-x-1 -bottom-0.5 h-0.5" : "inset-y-2 start-0 w-1",
              )}
              transition={{ type: "spring", stiffness: 500, damping: 40 }}
            />
          )}
        </>
      )}
    </RouterNavLink>
  );
}
