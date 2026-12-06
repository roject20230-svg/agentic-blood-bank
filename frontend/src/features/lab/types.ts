/** Lab contracts (S-40, S-41): same shapes as backend/apps/inventory/lab_serializers.py. */
import type { BloodGroup } from "@/design-system";
import type { Component, UnitStatus } from "@/features/staff/types";

export const MARKERS = ["hiv", "hbv", "hcv", "syphilis", "malaria"] as const;
export type Marker = (typeof MARKERS)[number];
export type MarkerResult = "negative" | "reactive";
export type Decision = "pass" | "discard";
export type Need = "critical" | "low";

export interface LabSummary {
  waiting: number;
  oldest_waiting_days: number;
  tested_today: number;
  passed_today: number;
  discarded_today: number;
}

export interface QueueUnit {
  unit_number: string;
  blood_group: BloodGroup;
  component: Component;
  volume_ml: number;
  collected_on: string;
  expires_on: string;
  need: Need | null;
}

export type ScreeningResult = Record<Marker, MarkerResult> & {
  unit_number: string;
  component: Component;
  confirmed_group: BloodGroup;
  decision: Decision;
  discard_reason: string;
  reactive_markers: Marker[];
  recorded_at: string;
};

export interface LabUnit extends QueueUnit {
  status: UnitStatus;
  screening: ScreeningResult | null;
}

export type ScreeningInput = Record<Marker, MarkerResult> & {
  confirmed_group: BloodGroup;
  decision: Decision;
  discard_reason: string;
};
