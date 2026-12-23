/** Which roles already saw the tour (per browser), and how the account menu opens it again. */
import type { Role } from "@/features/auth/types";

export const OPEN_TOUR_EVENT = "bb:open-tour";
const key = (role: Role) => `bb.tour.${role}`;

export function tourSeen(role: Role): boolean {
  try {
    return localStorage.getItem(key(role)) === "1";
  } catch {
    return true; // cannot remember: do not show it on every page load
  }
}

export function markTourSeen(role: Role): void {
  try {
    localStorage.setItem(key(role), "1");
  } catch {
    /* not remembered */
  }
}
