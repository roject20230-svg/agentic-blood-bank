/**
 * BloodGroupTag: shows a blood group (A+, O−…) with an optional stock status.
 * The group is always written in Latin letters (it is a medical code, the
 * same in Arabic), isolated with `dir="ltr"` so "+"/"−" never jump sides.
 */
import type { CSSProperties } from "react";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/cn";

/** The eight ABO/Rh groups, in the order dashboards list them. */
export const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;
export type BloodGroup = (typeof BLOOD_GROUPS)[number];

/** Stock level shown next to the group. */
export type BloodStatus = "ok" | "low" | "critical";

const STATUS_STYLES: Record<BloodStatus, string> = {
  ok: "bg-success",
  low: "bg-warning",
  critical: "bg-danger",
};

export interface BloodGroupTagProps {
  group: BloodGroup;
  /** solid = red chip (emphasis); soft = blush chip (lists). */
  variant?: "solid" | "soft";
  size?: "sm" | "md" | "lg";
  status?: BloodStatus;
  className?: string;
  /** Inline style, e.g. an animation delay variable. */
  style?: CSSProperties;
}

const SIZES = { sm: "h-7 min-w-10 px-2 text-sm", md: "h-9 min-w-12 px-2.5 text-base", lg: "h-12 min-w-16 px-3 text-xl" };

/** Display "A−" with a typographic minus, which reads better than a hyphen. */
function displayGroup(group: BloodGroup): string {
  return group.replace("-", "−");
}

/** Blood group chip with optional status dot (status is also given as text for screen readers). */
export function BloodGroupTag({ group, variant = "soft", size = "md", status, className, style }: BloodGroupTagProps) {
  const { t } = useI18n();
  return (
    <span
      style={style}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-sm font-extrabold tracking-wide",
        variant === "solid" ? "bg-brand text-surface" : "bg-blush text-brand-deep",
        SIZES[size],
        className,
      )}
    >
      <bdi dir="ltr">{displayGroup(group)}</bdi>
      {status && (
        <>
          <span className={cn("size-2 rounded-full ring-2 ring-surface", STATUS_STYLES[status])} aria-hidden="true" />
          <span className="sr-only">{t.bloodStatus[status]}</span>
        </>
      )}
    </span>
  );
}
