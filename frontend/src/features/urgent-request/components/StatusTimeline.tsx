/**
 * Vertical timeline of an urgent request's stages: done (green check + time),
 * current (red dot, softly pulsing), waiting (grey). The connector line fills
 * with a transform (scaleY), never a height animation.
 */
import { Icon } from "@/design-system";
import { useI18n } from "@/i18n";
import { formatTime } from "@/lib/dates";
import { cn } from "@/lib/cn";
import { REQUEST_STAGES, type UrgentRequestStatus } from "../types";

export function StatusTimeline({ status }: { status: UrgentRequestStatus }) {
  const { t, lang } = useI18n();
  const s = t.urgent.status;
  const currentIndex = REQUEST_STAGES.indexOf(status.stage);
  const finished = status.stage === "delivered";

  return (
    <ol className="flex flex-col">
      {REQUEST_STAGES.map((stage, index) => {
        const state = index < currentIndex || (finished && index === currentIndex) ? "done" : index === currentIndex ? "current" : "pending";
        const at = status.history.find((h) => h.stage === stage)?.at;
        const isLast = index === REQUEST_STAGES.length - 1;
        return (
          <li key={stage} className="relative flex gap-4 pb-7 last:pb-0" aria-current={state === "current" ? "step" : undefined}>
            {!isLast && (
              <span aria-hidden="true" className="absolute start-[15px] top-8 bottom-0 w-0.5 bg-border">
                <span
                  className="block h-full w-full origin-top bg-success transition-transform duration-500 ease-out"
                  style={{ transform: `scaleY(${index < currentIndex ? 1 : 0})` }}
                />
              </span>
            )}
            <span
              className={cn(
                "relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full border-2",
                state === "done" && "border-success bg-success text-surface",
                state === "current" && "border-brand bg-blush text-brand",
                state === "pending" && "border-border bg-surface text-muted",
              )}
            >
              {state === "done" ? (
                <Icon name="check" size={16} />
              ) : state === "current" ? (
                <span className="size-2.5 animate-pulse rounded-full bg-brand" />
              ) : (
                <span className="size-2 rounded-full bg-border-strong" />
              )}
            </span>
            <div className="flex flex-col gap-0.5 pt-1">
              <p className={cn("font-semibold", state === "pending" ? "text-muted" : "text-ink")}>
                {s.stages[stage].title}
                <span className="sr-only"> ({s.stepState[state]})</span>
              </p>
              <p className="text-sm text-muted">{s.stages[stage].text}</p>
              {at && (
                <time dateTime={at} className="text-xs font-semibold text-muted">
                  {formatTime(at, lang)}
                </time>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
