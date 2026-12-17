/**
 * Idle session timeout (NFR security): a team account (staff, lab, admin, hospital) left
 * untouched for IDLE_MINUTES is logged out, so an unattended screen does not keep blood bank
 * data open. Donors are not timed out. Activity in any open tab counts (shared timestamp).
 */
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useToast } from "@/design-system";
import { useLogout } from "@/features/auth/hooks/useAuth";
import type { Role } from "@/features/auth/types";
import { useI18n } from "@/i18n";

export const IDLE_MINUTES = 15;
const KEY = "bb.lastActivity";
const EVENTS = ["pointerdown", "keydown", "scroll", "touchstart"] as const;

function stamp(): void {
  try {
    localStorage.setItem(KEY, String(Date.now()));
  } catch {
    /* storage off: this tab's own timer still works */
  }
}

function lastActivity(fallback: number): number {
  try {
    return Number(localStorage.getItem(KEY)) || fallback;
  } catch {
    return fallback;
  }
}

export function useIdleLogout(role: Role | undefined): void {
  const logout = useLogout();
  const navigate = useNavigate();
  const toast = useToast();
  const { t, lang } = useI18n();
  const active = role !== undefined && role !== "donor";

  useEffect(() => {
    if (!active) return;
    let mine = Date.now();
    stamp();
    let lastWrite = 0;
    const onActivity = () => {
      mine = Date.now();
      if (mine - lastWrite > 15_000) {
        lastWrite = mine;
        stamp();
      }
    };
    EVENTS.forEach((e) => window.addEventListener(e, onActivity, { passive: true }));
    const timer = window.setInterval(() => {
      const idle = Date.now() - Math.max(mine, lastActivity(mine));
      if (idle >= IDLE_MINUTES * 60_000) {
        window.clearInterval(timer);
        logout.mutate(undefined, {
          onSettled: () => {
            toast.show({ tone: "info", title: t.dashboard.idleLogout });
            navigate(`/${lang}`, { replace: true });
          },
        });
      }
    }, 30_000);
    return () => {
      window.clearInterval(timer);
      EVENTS.forEach((e) => window.removeEventListener(e, onActivity));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- restart only when the role changes
  }, [active]);
}
