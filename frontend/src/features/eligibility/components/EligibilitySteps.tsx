/**
 * The five question steps of the eligibility wizard. Each step only renders
 * fields; state and validation live in useEligibilityWizard.
 */
import { ChoiceGroup, TextField } from "@/design-system";
import { useI18n } from "@/i18n";
import { toIsoDay } from "@/lib/dates";
import {
  NONE,
  toggleWithNone,
  type DraftErrors,
  type EligibilityDraft,
  type StepId,
  type YesNo,
} from "../hooks/useEligibilityWizard";
import type { Condition, RecentEvent } from "../types";

export interface StepProps {
  step: StepId;
  draft: EligibilityDraft;
  errors: DraftErrors;
  update: <K extends keyof EligibilityDraft>(field: K, value: EligibilityDraft[K]) => void;
}

const RECENT: readonly RecentEvent[] = ["tattoo", "surgery", "pregnancy", "travel"];
const CONDITIONS: readonly Condition[] = ["heart", "hepatitis", "hiv", "cancer", "bleeding"];

/** Renders the fields of the current step. */
export function EligibilityStepFields({ step, draft, errors, update }: StepProps) {
  const { t } = useI18n();
  const s = t.eligibility.steps;
  const msg = (field: keyof EligibilityDraft) => (errors[field] ? t.validation[errors[field]] : undefined);
  const yesNo = [
    { value: "yes" as const, label: t.eligibility.yes },
    { value: "no" as const, label: t.eligibility.no },
  ];

  switch (step) {
    case "about":
      return (
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            label={s.about.age}
            hint={s.about.ageHint}
            inputMode="numeric"
            autoComplete="off"
            required
            value={draft.age}
            onChange={(event) => update("age", event.target.value)}
            error={msg("age")}
          />
          <TextField
            label={s.about.weight}
            hint={s.about.weightHint}
            inputMode="decimal"
            autoComplete="off"
            required
            value={draft.weight}
            onChange={(event) => update("weight", event.target.value)}
            error={msg("weight")}
          />
        </div>
      );
    case "lastDonation":
      return (
        <div className="flex flex-col gap-5">
          <ChoiceGroup<YesNo>
            type="radio"
            legend={s.lastDonation.legend}
            columns={2}
            required
            value={draft.donatedBefore}
            onChange={(value) => update("donatedBefore", value)}
            options={[
              { value: "no", label: s.lastDonation.never },
              { value: "yes", label: s.lastDonation.before },
            ]}
            error={msg("donatedBefore")}
          />
          {draft.donatedBefore === "yes" && (
            <ChoiceGroup<"male" | "female">
              type="radio"
              legend={s.lastDonation.sexLegend}
              hint={s.lastDonation.sexHint}
              columns={2}
              required
              value={draft.sex}
              onChange={(value) => update("sex", value)}
              options={[
                { value: "male", label: s.lastDonation.male },
                { value: "female", label: s.lastDonation.female },
              ]}
              error={msg("sex")}
            />
          )}
          {draft.donatedBefore === "yes" && (
            <TextField
              label={s.lastDonation.dateLabel}
              type="date"
              max={toIsoDay(new Date())}
              required
              value={draft.lastDonation}
              onChange={(event) => update("lastDonation", event.target.value)}
              error={msg("lastDonation")}
              fieldClassName="sm:max-w-xs"
            />
          )}
        </div>
      );
    case "today":
      return (
        <div className="flex flex-col gap-6">
          <ChoiceGroup<YesNo>
            type="radio"
            legend={s.today.wellLegend}
            columns={2}
            required
            value={draft.feelsWell}
            onChange={(value) => update("feelsWell", value)}
            options={yesNo}
            error={msg("feelsWell")}
          />
          <ChoiceGroup<YesNo>
            type="radio"
            legend={s.today.antibioticsLegend}
            columns={2}
            required
            value={draft.antibiotics}
            onChange={(value) => update("antibiotics", value)}
            options={yesNo}
            error={msg("antibiotics")}
          />
        </div>
      );
    case "recent":
      return (
        <ChoiceGroup<RecentEvent | typeof NONE>
          type="checkbox"
          legend={s.recent.legend}
          hint={s.recent.hint}
          required
          value={draft.recent}
          onChange={(value) => update("recent", toggleWithNone(value, draft.recent))}
          options={[...RECENT.map((value) => ({ value, label: s.recent[value] })), { value: NONE, label: s.recent.none }]}
          error={msg("recent")}
        />
      );
    case "conditions":
      return (
        <ChoiceGroup<Condition | typeof NONE>
          type="checkbox"
          legend={s.conditions.legend}
          hint={s.conditions.hint}
          columns={2}
          required
          value={draft.conditions}
          onChange={(value) => update("conditions", toggleWithNone(value, draft.conditions))}
          options={[
            ...CONDITIONS.map((value) => ({ value, label: s.conditions[value] })),
            { value: NONE, label: s.conditions.none },
          ]}
          error={msg("conditions")}
        />
      );
  }
}
