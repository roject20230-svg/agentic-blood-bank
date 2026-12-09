/** Result panels for S-07: verified (green, unit details) or not registered (red, report action). */
import { m } from "motion/react";
import type { ReactNode } from "react";
import { Button, Icon } from "@/design-system";
import { interpolate, timeRange, useI18n } from "@/i18n";
import { formatDate } from "@/lib/dates";
import type { VanVerification } from "../types";

interface VanResultProps {
  result: VanVerification;
  onReport: () => void;
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-4">
      <dt className="text-sm text-muted sm:w-48 sm:shrink-0">{label}</dt>
      <dd className="font-semibold text-ink">{children}</dd>
    </div>
  );
}

export function VanResult({ result, onReport }: VanResultProps) {
  const { t, lang } = useI18n();
  const v = t.van;

  if (result.status === "not_registered") {
    return (
      <m.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        role="alert"
        className="flex flex-col gap-4 rounded-md border-2 border-danger/40 bg-danger-soft p-6"
      >
        <div className="flex items-center gap-3">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-danger text-surface">
            <Icon name="alert-triangle" size={26} />
          </span>
          <div>
            <h2 className="text-h4 font-semibold text-danger">{v.notRegistered.title}</h2>
            <p className="font-bold text-ink" dir="ltr">
              {result.code}
            </p>
          </div>
        </div>
        <p className="text-ink">{v.notRegistered.text}</p>
        <Button variant="danger" leadingIcon="alert-triangle" onClick={onReport} className="self-start">
          {v.notRegistered.report}
        </Button>
      </m.section>
    );
  }

  const { van } = result;
  const visit = van.next_visit;
  return (
    <m.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      role="status"
      className="flex flex-col gap-5 rounded-md border-2 border-success/40 bg-success-soft p-6"
    >
      <div className="flex items-center gap-3">
        <m.span
          className="flex size-12 shrink-0 items-center justify-center rounded-full bg-success text-surface"
          initial={{ scale: 0.6 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", stiffness: 320, damping: 16 }}
        >
          <Icon name="shield-check" size={26} />
        </m.span>
        <div>
          <h2 className="text-h4 font-semibold text-success-strong">{v.verified.title}</h2>
          <p className="text-ink">{v.verified.text}</p>
        </div>
      </div>
      {van.is_demo && (
        <p className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning-soft px-4 py-3 text-sm font-semibold text-warning-strong">
          <Icon name="info" size={18} className="mt-0.5 shrink-0" />
          {t.places.demo}: {v.verified.demoNote}
        </p>
      )}
      <dl className="flex flex-col gap-3 rounded-md bg-surface p-5">
        <Row label={v.verified.unit}>
          <span dir="ltr">{van.code}</span>
        </Row>
        <Row label={v.verified.plate}>
          <span dir="rtl">{van.plate}</span>
        </Row>
        <Row label={v.verified.team}>{van.team_leader[lang]}</Row>
        {visit && (
          <>
            <Row label={v.verified.location}>{visit.name[lang]}</Row>
            <Row label={v.verified.schedule}>
              {interpolate(t.places.schedule, {
                date: formatDate(visit.date ?? new Date(), lang),
                hours: timeRange(visit.opens, visit.closes),
              })}
            </Row>
          </>
        )}
        <Row label={v.verified.validUntil}>{formatDate(van.valid_until, lang, { weekday: undefined, year: "numeric" })}</Row>
      </dl>
    </m.section>
  );
}
