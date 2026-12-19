/**
 * State of the eligibility wizard: the draft answers (as the user types them),
 * which step is shown, per-step validation, and conversion to API answers.
 */
import { useMutation } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { toIsoDay } from "@/lib/dates";
import { numberInRange, toLatinDigits, type ValidationCode } from "@/lib/validation";
import { eligibilityApi } from "../api";
import type { Condition, EligibilityAnswers, RecentEvent } from "../types";

export type YesNo = "yes" | "no";
export const NONE = "none";

/** Raw form values; strings while typing, converted on submit. */
export interface EligibilityDraft {
  age: string;
  weight: string;
  donatedBefore: YesNo | undefined;
  lastDonation: string;
  sex: "male" | "female" | undefined;
  feelsWell: YesNo | undefined;
  antibiotics: YesNo | undefined;
  recent: (RecentEvent | typeof NONE)[];
  conditions: (Condition | typeof NONE)[];
}

export const STEPS = ["about", "lastDonation", "today", "recent", "conditions"] as const;
export type StepId = (typeof STEPS)[number];

export type DraftErrors = Partial<Record<keyof EligibilityDraft, ValidationCode>>;

const EMPTY: EligibilityDraft = {
  age: "",
  weight: "",
  donatedBefore: undefined,
  sex: undefined,
  lastDonation: "",
  feelsWell: undefined,
  antibiotics: undefined,
  recent: [],
  conditions: [],
};

/** Validate only the fields shown on `step`. */
export function validateStep(step: StepId, draft: EligibilityDraft): DraftErrors {
  const errors: DraftErrors = {};
  const setIf = (field: keyof EligibilityDraft, code: ValidationCode | null) => {
    if (code) errors[field] = code;
  };
  switch (step) {
    case "about":
      setIf("age", numberInRange(10, 100)(draft.age));
      setIf("weight", numberInRange(20, 250)(draft.weight));
      break;
    case "lastDonation":
      if (!draft.donatedBefore) errors.donatedBefore = "required";
      else if (draft.donatedBefore === "yes") {
        if (!draft.sex) errors.sex = "required";
        if (!draft.lastDonation) errors.lastDonation = "required";
        else if (draft.lastDonation > toIsoDay(new Date())) errors.lastDonation = "datePast";
      }
      break;
    case "today":
      if (!draft.feelsWell) errors.feelsWell = "required";
      if (!draft.antibiotics) errors.antibiotics = "required";
      break;
    case "recent":
      if (draft.recent.length === 0) errors.recent = "required";
      break;
    case "conditions":
      if (draft.conditions.length === 0) errors.conditions = "required";
      break;
  }
  return errors;
}

/** Turn the finished draft into the API payload. */
export function toAnswers(draft: EligibilityDraft): EligibilityAnswers {
  return {
    age: Number(toLatinDigits(draft.age)),
    weight_kg: Number(toLatinDigits(draft.weight)),
    last_donation: draft.donatedBefore === "yes" ? draft.lastDonation : null,
    sex: draft.donatedBefore === "yes" ? (draft.sex ?? null) : null,
    feels_well: draft.feelsWell === "yes",
    antibiotics_last_7_days: draft.antibiotics === "yes",
    recent: draft.recent.filter((v): v is RecentEvent => v !== NONE),
    conditions: draft.conditions.filter((v): v is Condition => v !== NONE),
  };
}

/** "None of these" excludes the other options and vice versa. */
export function toggleWithNone<V extends string>(next: (V | typeof NONE)[], previous: (V | typeof NONE)[]): (V | typeof NONE)[] {
  const added = next.find((value) => !previous.includes(value));
  if (added === NONE) return [NONE];
  return next.filter((value) => value !== NONE);
}

/** Wizard controller used by EligibilityWizard. */
export function useEligibilityWizard() {
  const [draft, setDraft] = useState<EligibilityDraft>(EMPTY);
  const [stepIndex, setStepIndex] = useState(0);
  const [errors, setErrors] = useState<DraftErrors>({});
  /** +1 forward, -1 back: drives the slide direction. */
  const [direction, setDirection] = useState<1 | -1>(1);
  const check = useMutation({ mutationFn: eligibilityApi.check });

  const step = STEPS[stepIndex] ?? "about";
  const isLast = stepIndex === STEPS.length - 1;

  const update = useCallback(<K extends keyof EligibilityDraft>(field: K, value: EligibilityDraft[K]) => {
    setDraft((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  }, []);

  const next = useCallback(() => {
    const stepErrors = validateStep(step, draft);
    setErrors(stepErrors);
    if (Object.keys(stepErrors).length > 0) return false;
    if (isLast) check.mutate(toAnswers(draft));
    else {
      setDirection(1);
      setStepIndex((index) => index + 1);
    }
    return true;
  }, [check, draft, isLast, step]);

  const back = useCallback(() => {
    setErrors({});
    setDirection(-1);
    setStepIndex((index) => Math.max(0, index - 1));
  }, []);

  const restart = useCallback(() => {
    setDraft(EMPTY);
    setErrors({});
    setDirection(-1);
    setStepIndex(0);
    check.reset();
  }, [check]);

  return { draft, update, step, stepIndex, total: STEPS.length, isLast, errors, direction, next, back, restart, check };
}
