/**
 * The step-by-step questionnaire: progress bar, the current step (slides in
 * from the reading direction), Back / Continue, then the result.
 * Focus moves to each new step's heading so screen readers announce it.
 */
import { AnimatePresence, m } from "motion/react";
import { useEffect, useRef, type FormEvent } from "react";
import { Alert, Button, ProgressBar } from "@/design-system";
import { formatNumber, interpolate, useI18n } from "@/i18n";
import { useEligibilityWizard } from "../hooks/useEligibilityWizard";
import { EligibilityResultView } from "./EligibilityResultView";
import { EligibilityStepFields } from "./EligibilitySteps";

/** Questionnaire + result, inside one card. */
export function EligibilityWizard() {
  const { t, lang, dir } = useI18n();
  const wizard = useEligibilityWizard();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [wizard.stepIndex]);

  if (wizard.check.data) return <EligibilityResultView result={wizard.check.data} onRestart={wizard.restart} />;

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!wizard.next()) {
      const form = event.currentTarget;
      requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid="true"] input, [aria-invalid="true"]')?.focus());
    }
  };

  const progressLabel = interpolate(t.eligibility.progress, {
    current: formatNumber(wizard.stepIndex + 1, lang),
    total: formatNumber(wizard.total, lang),
  });
  // Slide distance flips in RTL so "forward" always moves in the reading direction.
  const offset = 24 * wizard.direction * (dir === "rtl" ? -1 : 1);

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <p className="text-sm font-semibold text-muted">{progressLabel}</p>
        <ProgressBar value={(wizard.stepIndex + 1) / wizard.total} label={progressLabel} />
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <m.div
          key={wizard.step}
          initial={{ opacity: 0, x: offset }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -offset }}
          className="flex flex-col gap-5"
        >
          <h2 ref={headingRef} tabIndex={-1} className="text-h4 font-semibold text-ink outline-none">
            {t.eligibility.steps[wizard.step].title}
          </h2>
          <EligibilityStepFields step={wizard.step} draft={wizard.draft} errors={wizard.errors} update={wizard.update} />
        </m.div>
      </AnimatePresence>

      {wizard.check.isError && <Alert tone="danger" title={t.errors.generic} />}

      <div className="flex items-center justify-between gap-3 border-t border-border pt-5">
        <Button variant="ghost" leadingIcon="arrow-left" onClick={wizard.back} disabled={wizard.stepIndex === 0}>
          {t.actions.back}
        </Button>
        <Button type="submit" loading={wizard.check.isPending} trailingIcon={wizard.isLast ? undefined : "arrow-right"}>
          {wizard.check.isPending ? t.eligibility.checking : wizard.isLast ? t.eligibility.seeResult : t.actions.continue}
        </Button>
      </div>
    </form>
  );
}
