/**
 * When a team member opens the dashboard, the AI agents wake up if they have been idle for
 * 15 minutes or more (the API decides), so the team always finds them up to date and acting.
 * Once per browser session; donors never trigger it.
 */
import { useEffect } from "react";
import type { Role } from "@/features/auth/types";
import { apiClient } from "@/lib/api";

const KEY = "bb.agentsWoken";

export function useWakeAgents(role: Role | undefined): void {
  useEffect(() => {
    if (!role || role === "donor") return;
    try {
      if (sessionStorage.getItem(KEY)) return;
      sessionStorage.setItem(KEY, "1");
    } catch {
      /* storage off: wake anyway, the API debounces */
    }
    apiClient.post("/agents/wake/").catch(() => undefined);
  }, [role]);
}
