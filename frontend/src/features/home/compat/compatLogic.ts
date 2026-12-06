/**
 * "Who can you give to / receive from?" (S-01). The rule itself is NOT here:
 * the table comes from GET /api/compatibility/, built by the backend's
 * apps/core/compatibility.py (the same rule inventory and outreach use).
 * This file only turns that table into what the panel shows.
 */
import type { BloodGroup } from "@/design-system";

/** Body of GET /api/compatibility/ (red cells). */
export interface CompatibilityTable {
  groups: BloodGroup[];
  /** Recipient -> donor groups whose red cells they may receive. */
  receive_from: Record<BloodGroup, BloodGroup[]>;
  /** Donor -> recipient groups who may receive their red cells. */
  give_to: Record<BloodGroup, BloodGroup[]>;
}

/** Why a group gets the "always needed" banner. */
export type GroupHighlight = "universal" | "rare" | null;

export interface CompatibilityView {
  giveTo: ReadonlySet<BloodGroup>;
  receiveFrom: ReadonlySet<BloodGroup>;
  highlight: GroupHighlight;
}

/**
 * Banner rule: O− (it can give red cells to everyone) is "universal"; the other
 * Rh-negative groups are "rare" (they can only receive from negative donors).
 */
export function groupHighlight(group: BloodGroup): GroupHighlight {
  if (group === "O-") return "universal";
  return group.endsWith("-") ? "rare" : null;
}

/** What to light up for `group`: the groups it can give to and receive from. */
export function compatibilityView(table: CompatibilityTable, group: BloodGroup): CompatibilityView {
  return {
    giveTo: new Set(table.give_to[group] ?? []),
    receiveFrom: new Set(table.receive_from[group] ?? []),
    highlight: groupHighlight(group),
  };
}
