/**
 * KpiCard: one key number on a dashboard ("12 urgent requests to verify").
 * Optional link makes the whole card a shortcut to the matching list.
 */
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { formatNumber, useI18n } from "@/i18n";
import { cn } from "@/lib/cn";
import { Icon, type IconName } from "../Icon";
import { Skeleton } from "../Skeleton";

export type KpiTone = "neutral" | "brand" | "warning" | "danger" | "success";

const TONES: Record<KpiTone, string> = {
  neutral: "bg-page text-ink",
  brand: "bg-blush text-brand",
  warning: "bg-warning-soft text-warning-strong",
  danger: "bg-danger-soft text-danger",
  success: "bg-success-soft text-success-strong",
};

export interface KpiCardProps {
  label: string;
  value: number | undefined;
  icon: IconName;
  tone?: KpiTone;
  /** Small text under the number. */
  caption?: ReactNode;
  /** Makes the card a link (localized path). */
  to?: string;
}

/** A key figure with icon, label and optional caption/link. */
export function KpiCard({ label, value, icon, tone = "neutral", caption, to }: KpiCardProps) {
  const { lang } = useI18n();
  const body = (
    <>
      <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-md", TONES[tone])}>
        <Icon name={icon} size={22} />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="text-sm font-semibold text-muted">{label}</span>
        {value === undefined ? (
          <Skeleton className="mt-1 h-8 w-16" />
        ) : (
          <span className="text-stat font-extrabold text-ink">{formatNumber(value, lang)}</span>
        )}
        {caption && <span className="text-xs text-muted">{caption}</span>}
      </span>
    </>
  );
  const className =
    "relative flex h-full flex-col items-start gap-3 rounded-md border border-border bg-surface p-4 sm:flex-row sm:gap-4 sm:p-5 shadow-card transition-transform duration-200 ease-out";
  return to ? (
    <Link to={to} className={cn(className, "hover:-translate-y-0.5 focus-visible:-translate-y-0.5")}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}
