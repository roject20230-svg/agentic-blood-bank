/** Remembers which login tab (donor / medical team / hospital) this browser used last,
 * so the header's single "Log in" button opens the right one next time. */
import type { Portal } from "./types";

const KEY = "bb.lastPortal";
const PORTALS: readonly Portal[] = ["donor", "staff", "hospital", "admin"];

export function readLastPortal(): Portal {
  try {
    const value = window.localStorage.getItem(KEY);
    return PORTALS.includes(value as Portal) ? (value as Portal) : "donor";
  } catch {
    return "donor";
  }
}

export function rememberPortal(portal: Portal): void {
  try {
    window.localStorage.setItem(KEY, portal);
  } catch {
    // Private mode or storage disabled: the donor tab is the default.
  }
}

/** Route key of each login tab. */
export const PORTAL_ROUTE = { donor: "login", staff: "staffLogin", hospital: "hospitalLogin", admin: "adminLogin" } as const;
