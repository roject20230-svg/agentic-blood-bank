/** Small display pieces shared by staff screens: status badges, the "need" cell, dates. */
import { Badge, BloodGroupTag, type BadgeTone } from "@/design-system";
import { useI18n, type Lang } from "@/i18n";
import { formatDate, formatTime } from "@/lib/dates";
import type { BloodGroup } from "@/design-system";
import type { Component, RequestStatus, UnitStatus, UrgentStage, Urgency } from "../types";

const UNIT_TONES: Record<UnitStatus, BadgeTone> = {
  quarantine: "warning",
  available: "success",
  reserved: "info",
  issued: "neutral",
  discarded: "danger",
  expired: "danger",
  held: "neutral",
};
const REQUEST_TONES: Record<RequestStatus, BadgeTone> = {
  pending: "warning",
  partial: "info",
  reserved: "brand",
  issued: "success",
  rejected: "danger",
  cancelled: "neutral",
};
const URGENCY_TONES: Record<Urgency, BadgeTone> = { critical: "danger", urgent: "warning", planned: "info" };
const STAGE_TONES: Record<UrgentStage | "rejected", BadgeTone> = {
  received: "warning",
  verified: "info",
  matching: "info",
  ready: "brand",
  delivered: "success",
  rejected: "danger",
};

export function UnitStatusBadge({ status }: { status: UnitStatus }) {
  const { t } = useI18n();
  return (
    <Badge tone={UNIT_TONES[status]} size="sm" dot>
      {t.dashboard.common.unitStatus[status]}
    </Badge>
  );
}

export function RequestStatusBadge({ status }: { status: RequestStatus }) {
  const { t } = useI18n();
  return (
    <Badge tone={REQUEST_TONES[status]} size="sm" dot>
      {t.dashboard.common.requestStatus[status]}
    </Badge>
  );
}

export function UrgencyBadge({ urgency }: { urgency: Urgency }) {
  const { t } = useI18n();
  return (
    <Badge tone={URGENCY_TONES[urgency]} size="sm">
      {t.dashboard.common.urgencies[urgency]}
    </Badge>
  );
}

export function StageBadge({ stage, rejected = false }: { stage: UrgentStage; rejected?: boolean }) {
  const { t } = useI18n();
  const key = rejected ? "rejected" : stage;
  return (
    <Badge tone={STAGE_TONES[key]} size="sm" dot>
      {t.dashboard.common.stages[key]}
    </Badge>
  );
}

/** "2 × [A+] Red cells". */
export function NeedCell({ units, group, component }: { units: number; group: BloodGroup; component: Component }) {
  const { t, lang } = useI18n();
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span className="font-semibold" dir="ltr">
        {new Intl.NumberFormat(lang === "ar" ? "ar-EG" : "en-GB").format(units)} ×
      </span>
      <BloodGroupTag group={group} size="sm" />
      <span className="text-muted">{t.dashboard.common.components[component]}</span>
    </span>
  );
}

/** "Sat 5 Dec · 14:30". */
export function dateTime(value: string, lang: Lang): string {
  return `${formatDate(value, lang, { weekday: "short", month: "short" })} · ${formatTime(value, lang)}`;
}

/** "5 Dec 2026". */
export function shortDate(value: string, lang: Lang): string {
  return formatDate(`${value}T00:00:00`, lang, { weekday: undefined, month: "short", year: "numeric" });
}

/** Whole days from today to an ISO day (negative when past). */
export function daysUntil(isoDay: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((new Date(`${isoDay}T00:00:00`).getTime() - today.getTime()) / 86_400_000);
}
