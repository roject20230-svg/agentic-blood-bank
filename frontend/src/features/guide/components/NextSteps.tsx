/** "What needs you now": at most three tasks, one button each, on top of every role's home. */
import { useDashPath } from "@/app/dashboard/paths";
import { ButtonLink, Card, CardTitle, Icon, Skeleton } from "@/design-system";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/cn";
import type { NextStep } from "../logic";

const TONES: Record<NextStep["tone"], string> = {
  danger: "bg-danger-soft text-danger",
  warning: "bg-warning-soft text-warning-strong",
  success: "bg-success-soft text-success-strong",
  info: "bg-blush text-brand",
};

export function NextSteps({ steps, className }: { steps: NextStep[] | undefined; className?: string }) {
  const { t } = useI18n();
  const s = t.guide.next;
  const dash = useDashPath();
  return (
    <Card as="section" padding="none" className={cn("mb-6 overflow-hidden", className)} aria-label={s.title}>
      <div className="flex items-center gap-2 border-b border-border bg-blush/60 px-5 py-3">
        <Icon name="list" size={20} className="text-brand" />
        <CardTitle as="h2" className="text-base">{s.title}</CardTitle>
      </div>
      {!steps ? (
        <div className="p-5"><Skeleton className="h-12" /></div>
      ) : steps.length === 0 ? (
        <div className="flex items-center gap-4 px-5 py-4">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-success-soft text-success-strong">
            <Icon name="check-circle" size={22} />
          </span>
          <span>
            <span className="block font-semibold text-ink">{s.clear}</span>
            <span className="block text-sm text-muted">{s.clearText}</span>
          </span>
        </div>
      ) : (
        <ol className="divide-y divide-border">
          {steps.map((step) => (
            <li key={step.key} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4 sm:flex-nowrap">
              <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-full", TONES[step.tone])}>
                <Icon name={step.icon} size={22} />
              </span>
              <span className="min-w-0 flex-1 basis-[12rem]">
                <span className="block font-semibold text-ink">{step.title}</span>
                <span className="block text-sm text-muted">{step.text}</span>
              </span>
              <ButtonLink to={dash(step.to)} size="sm" variant="outline" className="max-sm:w-full">
                {step.action}
              </ButtonLink>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
