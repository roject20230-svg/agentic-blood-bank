/**
 * Code: an identifier such as a van code, unit number or request code.
 * Always left-to-right and never broken across lines ("BB-MU-" / "001" read wrong).
 */
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Code({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <bdi dir="ltr" className={cn("whitespace-nowrap font-semibold", className)}>
      {children}
    </bdi>
  );
}
