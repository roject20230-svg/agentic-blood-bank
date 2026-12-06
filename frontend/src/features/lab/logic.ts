/** Pure rules of the result form (S-41); the API enforces the same ones. */
import type { BloodGroup } from "@/design-system";
import { MARKERS, type Decision, type Marker, type MarkerResult } from "./types";

export interface ScreeningForm {
  markers: Partial<Record<Marker, MarkerResult>>;
  confirmed_group: BloodGroup | null;
  decision: Decision | null;
  discard_reason: string;
}

export type ScreeningError = "required" | "groupRequired" | "reasonRequired" | "reactiveNote";

export const anyReactive = (markers: ScreeningForm["markers"]) => MARKERS.some((m) => markers[m] === "reactive");

/** Errors by field; empty when the form can be sent. */
export function validateScreening(form: ScreeningForm): Partial<Record<"markers" | "group" | "decision" | "reason", ScreeningError>> {
  const errors: Partial<Record<"markers" | "group" | "decision" | "reason", ScreeningError>> = {};
  if (MARKERS.some((m) => !form.markers[m])) errors.markers = "required";
  if (!form.confirmed_group) errors.group = "groupRequired";
  if (!form.decision) errors.decision = "required";
  else if (form.decision === "pass" && anyReactive(form.markers)) errors.decision = "reactiveNote";
  if (form.decision === "discard" && !form.discard_reason.trim()) errors.reason = "reasonRequired";
  return errors;
}

/** Whole days from an ISO day until today. */
export function daysSince(isoDay: string, today: Date = new Date()): number {
  const start = new Date(today);
  start.setHours(0, 0, 0, 0);
  return Math.max(0, Math.round((start.getTime() - new Date(`${isoDay}T00:00:00`).getTime()) / 86_400_000));
}
