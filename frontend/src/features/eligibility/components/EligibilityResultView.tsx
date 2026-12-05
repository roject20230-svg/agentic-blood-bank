/**
 * Result of the eligibility check: eligible / wait / cannot donate, the
 * reasons in plain words, the next eligible date when known, and next steps.
 */
import { m } from "motion/react";
import { useEffect, useRef } from "react";
import { useRoutePath } from "@/app/paths";
import { Button, ButtonLink, Icon, type IconName } from "@/design-system";
import { interpolate, useI18n } from "@/i18n";
import { formatDate } from "@/lib/dates";
import { cn } from "@/lib/cn";
import type { EligibilityResult, EligibilityStatus } from "../types";

const LOOK: Record<EligibilityStatus, { icon: IconName; circle: string }> = {
  eligible: { icon: "check", circle: "bg-success-soft text-success-strong" },
  temporary: { icon: "clock", circle: "bg-warning-soft text-warning-strong" },
  ineligible: { icon: "heart", circle: "bg-blush text-brand" },
};

interface EligibilityResultViewProps {
  result: EligibilityResult;
  onRestart: () => void;
}

/** Final screen of S-02. */
export function EligibilityResultView({ result, onRestart }: EligibilityResultViewProps) {
  const { t, lang } = useI18n();
  const to = useRoutePath();
  const r = t.eligibility.result;
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => headingRef.current?.focus(), []);

  const title = { eligible: r.eligibleTitle, temporary: r.temporaryTitle, ineligible: r.ineligibleTitle }[result.status];
  const text = { eligible: r.eligibleText, temporary: r.temporaryText, ineligible: r.ineligibleText }[result.status];
  const look = LOOK[result.status];

  return (
    <m.div
      className="flex flex-col items-center gap-5 text-center"
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      role="status"
    >
      <m.span
        className={cn("flex size-20 items-center justify-center rounded-full", look.circle)}
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 320, damping: 18, delay: 0.1 }}
      >
        <Icon name={look.icon} size={40} />
      </m.span>
      <h2 ref={headingRef} tabIndex={-1} className="text-h3 font-semibold text-ink outline-none">
        {title}
      </h2>
      <p className="max-w-xl text-lead text-muted">{text}</p>
      {result.next_eligible_date && (
        <p className="rounded-full bg-gold-soft px-4 py-2 font-semibold text-gold-strong">
          {interpolate(r.nextDate, { date: formatDate(result.next_eligible_date, lang, { year: "numeric" }) })}
        </p>
      )}
      {result.reasons.length > 0 && (
        <div className="w-full max-w-xl rounded-md border border-border bg-page p-5 text-start">
          <p className="mb-2 font-semibold text-ink">{r.reasonsTitle}</p>
          <ul className="flex flex-col gap-2">
            {result.reasons.map((reason) => (
              <li key={reason} className="flex items-start gap-2 text-muted">
                <Icon name="info" size={18} className="mt-0.5 text-brand" />
                {r.reasons[reason]}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-wrap justify-center gap-3">
        {result.status !== "ineligible" && (
          <ButtonLink to={to("donorSignup")} trailingIcon="arrow-right">
            {r.signup}
          </ButtonLink>
        )}
        {result.status === "eligible" && (
          <ButtonLink to={to("whereToDonate")} variant="outline" leadingIcon="map-pin">
            {r.places}
          </ButtonLink>
        )}
        <Button variant="ghost" onClick={onRestart}>
          {r.startOver}
        </Button>
      </div>
    </m.div>
  );
}
