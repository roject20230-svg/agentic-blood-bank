/**
 * Slim announcement bar at the very top of the public site: the blood groups
 * in critical supply right now (GET /api/stock/needs/, the same cached query
 * as the home hero), with a link to Where to donate. When nothing is critical
 * it thanks donors instead.
 *
 * - Fixed height from first paint (empty while loading), so nothing below
 *   jumps when the data arrives (no layout shift).
 * - Dismissible; hidden for the rest of the browser session (sessionStorage).
 * - Never shows people: only blood groups and official places.
 */
import { useState, useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import { useRoutePath } from "@/app/paths";
import { Icon } from "@/design-system";
import { useBloodNeeds } from "@/features/home/hooks/useHomeData";
import { interpolate, useI18n } from "@/i18n";

const STORAGE_KEY = "bb.announce.hidden";

/** Dismissal is per tab; nothing to subscribe to. */
const noSubscribe = () => () => undefined;

function wasDismissed(): boolean {
  try {
    return sessionStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function AnnouncementBar() {
  const { t, lang } = useI18n();
  const a = t.home.announce;
  const to = useRoutePath();
  const needs = useBloodNeeds();
  // Read through useSyncExternalStore: the prerendered /en and /ar HTML has the bar
  // (server snapshot `false`), so hydration matches; it then hides if dismissed earlier.
  const dismissedBefore = useSyncExternalStore(noSubscribe, wasDismissed, () => false);
  const [hidden, setHidden] = useState(false);
  if (hidden || dismissedBefore) return null;

  const critical = (needs.data ?? []).filter((need) => need.status === "critical").map((need) => need.group);
  // Blood group codes stay left-to-right inside Arabic text (Unicode isolates).
  const groups = critical.map((group) => `⁦${group.replace("-", "−")}⁩`).join(lang === "ar" ? "، " : ", ");

  const dismiss = () => {
    try {
      sessionStorage.setItem(STORAGE_KEY, "1");
    } catch {
      // Private mode: hide for this page view only.
    }
    setHidden(true);
  };

  return (
    <div className="bg-brand-deep text-surface" role="region" aria-label={a.label}>
      <div className="container-site flex h-10 items-center gap-3 text-sm">
        {needs.data && (
          <p className="animate-enter flex min-w-0 flex-1 items-center gap-2">
            <Icon name={critical.length > 0 ? "drop" : "heart"} size={16} className="shrink-0 text-gold-light" />
            {critical.length > 0 ? (
              <>
                <span className="truncate">
                  <strong className="font-bold">{a.label}: </strong>
                  {interpolate(a.needed, { groups })}
                </span>
                <Link to={to("whereToDonate")} className="shrink-0 font-bold text-gold-light underline underline-offset-2 hover:text-surface">
                  {a.cta}
                </Link>
              </>
            ) : (
              <span className="truncate">{a.calm}</span>
            )}
          </p>
        )}
        <button
          type="button"
          onClick={dismiss}
          className="ms-auto flex size-8 shrink-0 items-center justify-center rounded-full text-surface/85 transition-colors hover:bg-surface/15 hover:text-surface"
        >
          <Icon name="x" size={16} />
          <span className="sr-only">{a.dismiss}</span>
        </button>
      </div>
    </div>
  );
}
