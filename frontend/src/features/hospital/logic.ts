/**
 * Pure rules of the hospital screens (unit-tested in logic.test.ts).
 * The file-number rule mirrors backend/apps/blood_requests/hospital.py: a file
 * number, never a phone number (S-21).
 */
import { toLatinDigits } from "@/lib/validation";
import type { RequestStatus, TimelineEvent } from "./types";

export interface RequestFormValues {
  blood_group: string;
  component: string;
  units: string;
  urgency: string;
  patient_ref: string;
}

export type RequestFormError = "required" | "range" | "fileNo" | "fileNoPhone";

const FILE_NUMBER = /^[A-Za-z0-9][A-Za-z0-9\-/. ]{1,38}$/;

/** True when the text holds 8 or more digits in a row once separators are removed. */
export function looksLikePhone(value: string): boolean {
  return /\d{8,}/.test(toLatinDigits(value).replace(/[\s\-/.+()]/g, ""));
}

export function validateRequestForm(v: RequestFormValues): Partial<Record<keyof RequestFormValues, RequestFormError>> {
  const errors: Partial<Record<keyof RequestFormValues, RequestFormError>> = {};
  if (!v.blood_group) errors.blood_group = "required";
  if (!v.component) errors.component = "required";
  if (!v.urgency) errors.urgency = "required";
  const units = Number(toLatinDigits(v.units.trim()));
  if (!v.units.trim()) errors.units = "required";
  else if (!Number.isInteger(units) || units < 1 || units > 10) errors.units = "range";
  const ref = v.patient_ref.trim();
  if (!ref) errors.patient_ref = "required";
  else if (looksLikePhone(ref)) errors.patient_ref = "fileNoPhone";
  else if (!FILE_NUMBER.test(toLatinDigits(ref))) errors.patient_ref = "fileNo";
  return errors;
}

export const OPEN_STATUSES: readonly RequestStatus[] = ["pending", "partial", "reserved"];

/** Tone of a timeline dot: the closing events are coloured, the rest neutral. */
export function timelineTone(event: TimelineEvent): "success" | "danger" | "neutral" | "brand" {
  if (event === "issued") return "success";
  if (event === "rejected" || event === "cancelled") return "danger";
  if (event === "reserved") return "brand";
  return "neutral";
}
