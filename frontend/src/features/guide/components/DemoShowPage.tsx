/**
 * S-62 Live demo: the story of one shortage in five steps, for the project discussion.
 * Everything shown comes from a real run of the agents (POST /api/admin/demo-show/).
 */
import { m } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";
import { PageHeading } from "@/app/dashboard/PageHeading";
import { STAFF_PATHS, useDashPath } from "@/app/dashboard/paths";
import { Alert, Badge, BloodGroupTag, Button, ButtonLink, Card, Icon, Skeleton, Spinner, useToast, type BloodGroup, type IconName } from "@/design-system";
import type { RiskLevel } from "@/features/agents/types";
import { formatNumber, interpolate, useI18n } from "@/i18n";
import { apiErrorText } from "@/lib/apiErrorText";
import { cn } from "@/lib/cn";
import { useDemoShow, useDemoWhatsApp, useEndDemo, useStartDemo, whatsappShareUrl, type DemoGroup, type DemoResult } from "../api";

const STEP_COUNT = 5;
/** Pause between two steps, long enough to say one sentence about each. */
const STEP_MS = 2200;
const LEVEL_TONES: Record<RiskLevel, "danger" | "warning" | "info" | "success"> = { critical: "danger", high: "warning", medium: "info", ok: "success" };

export function DemoShowPage() {
  const { t } = useI18n();
  const s = t.guide.demo;
  const demo = useDemoShow();
  const start = useStartDemo();
  const [justStarted, setJustStarted] = useState(false);
  const d = demo.data;

  return (
    <>
      <PageHeading title={s.title} lead={s.lead} />
      {demo.isError && <Alert tone="danger">{apiErrorText(t, demo.error)}</Alert>}
      {start.isError && <Alert tone="danger" className="mb-4">{apiErrorText(t, start.error)}</Alert>}
      {!d ? (
        !demo.isError && <Skeleton className="h-72" />
      ) : !d.enabled ? (
        <Alert tone="info">{s.disabled}</Alert>
      ) : start.isPending ? (
        <Card variant="blush" className="flex flex-col items-center gap-3 py-16 text-center" role="status">
          <Spinner size={36} />
          <p className="text-xl font-bold text-ink">{s.working}</p>
          <p className="text-muted">{s.workingText}</p>
        </Card>
      ) : d.show ? (
        <Story show={d.show} animate={justStarted} whatsappReady={d.whatsapp_ready} />
      ) : (
        <Chooser
          groups={d.groups}
          onStart={(group) => {
            setJustStarted(true);
            start.mutate(group);
          }}
        />
      )}
    </>
  );
}

function Chooser({ groups, onStart }: { groups: DemoGroup[]; onStart: (group: BloodGroup) => void }) {
  const { t, lang } = useI18n();
  const s = t.guide.demo;
  const [group, setGroup] = useState<BloodGroup | null>(groups.find((g) => g.ready)?.blood_group ?? null);
  return (
    <Card padding="lg" className="max-sm:p-5">
      <fieldset>
        <legend className="text-lg font-bold text-ink">{s.choose}</legend>
        <p className="mt-1 mb-4 text-sm text-muted">{s.chooseHint}</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {groups.map((g) => (
            <label
              key={g.blood_group}
              className={cn(
                "flex flex-col items-center gap-1 rounded-md border p-4 text-center transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand",
                g.ready ? "cursor-pointer hover:border-brand" : "cursor-not-allowed bg-page opacity-50",
                group === g.blood_group ? "border-brand bg-blush" : "border-border bg-surface",
              )}
            >
              <input
                type="radio"
                name="demo-group"
                className="sr-only"
                value={g.blood_group}
                disabled={!g.ready}
                checked={group === g.blood_group}
                onChange={() => setGroup(g.blood_group)}
              />
              <span dir="ltr" className="text-2xl font-extrabold text-brand-deep">{g.blood_group.replace("-", "−")}</span>
              <span className="text-sm text-muted">{interpolate(s.units, { count: formatNumber(g.available, lang) })}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {group === null && <Alert tone="warning" className="mt-4">{s.noneReady}</Alert>}
      <Button size="lg" className="mt-6 max-sm:w-full" leadingIcon="play" disabled={group === null} onClick={() => group && onStart(group)}>
        {s.start}
      </Button>
    </Card>
  );
}

/** Steps appear one after the other after "Start"; all at once on reload or with reduced motion. */
function useReveal(animate: boolean): number {
  const [shown, setShown] = useState(() => (animate && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? 1 : STEP_COUNT));
  useEffect(() => {
    if (shown >= STEP_COUNT) return undefined;
    const timer = setTimeout(() => setShown((n) => n + 1), STEP_MS);
    return () => clearTimeout(timer);
  }, [shown]);
  return shown;
}

function Story({ show, animate, whatsappReady }: { show: DemoResult; animate: boolean; whatsappReady: boolean }) {
  const { t, lang } = useI18n();
  const s = t.guide.demo;
  const dash = useDashPath();
  const toast = useToast();
  const end = useEndDemo();
  const team = useDemoWhatsApp();
  const shown = useReveal(animate);
  const n = (value: number) => formatNumber(value, lang);
  const text = show.message_text?.[lang];
  const decision = show.decision;

  const steps: { icon: IconName; title: string; body: ReactNode }[] = [
    {
      icon: "drop",
      title: s.steps.drop,
      body: (
        <div className="flex flex-wrap items-center gap-4 sm:gap-6">
          <BloodGroupTag group={show.blood_group} />
          <Count label={s.before} value={n(show.stock_before)} className="text-success-strong" />
          <Icon name="arrow-right" size={28} className="text-muted" />
          <Count label={s.after} value={n(show.stock_after)} className="text-danger" />
        </div>
      ),
    },
    {
      icon: "sparkle",
      title: s.steps.noticed,
      body: decision ? (
        <>
          <p className="mb-2 flex flex-wrap items-center gap-2">
            <Badge tone={LEVEL_TONES[decision.level]} dot>{`${s.level}: ${t.agents.page.levels[decision.level]}`}</Badge>
            {decision.days_of_cover !== null && <Badge tone="neutral">{decision.days_of_cover < 1 ? s.coverLess : interpolate(s.cover, { days: n(decision.days_of_cover) })}</Badge>}
          </p>
          <p className="text-ink">{decision.reason[lang]}</p>
        </>
      ) : (
        <p>{s.decidedText.none}</p>
      ),
    },
    {
      icon: "check-circle",
      title: s.steps.decided,
      body: (
        <>
          <p className="text-lg font-semibold text-ink">{s.decidedText[decision?.action ?? "none"]}</p>
          {show.briefing?.[lang] && (
            <blockquote className="mt-3 border-s-4 border-gold bg-page p-3 text-sm text-muted" dir="auto">{show.briefing[lang]}</blockquote>
          )}
          <ButtonLink to={dash(STAFF_PATHS.agents)} variant="ghost" size="sm" className="mt-2">{s.allDecisions}</ButtonLink>
        </>
      ),
    },
    {
      icon: "chat",
      title: s.steps.message,
      body: text ? (
        <>
          <p className="mb-2 font-semibold text-ink">{interpolate(s.donors, { count: n(show.messages) })}</p>
          <p className="max-w-lg rounded-lg rounded-ss-none bg-success-soft p-4 leading-relaxed break-words whitespace-pre-line text-ink">{text}</p>
          <p className="mt-2 text-sm text-muted">{s.logged}</p>
          <div className="mt-3 flex flex-wrap gap-3">
            <a
              href={whatsappShareUrl(text)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-11 items-center gap-2 rounded-sm border border-brand px-5 font-semibold text-brand hover:bg-blush max-sm:w-full max-sm:justify-center"
            >
              <Icon name="external-link" size={18} />
              {s.openWhatsapp}
            </a>
            {whatsappReady && (
              <Button leadingIcon="phone" loading={team.isPending} onClick={() => team.mutate(lang)}>{s.sendTeam}</Button>
            )}
          </div>
          {team.isError && <Alert tone="danger" className="mt-3">{apiErrorText(t, team.error)}</Alert>}
          {team.data && (
            <Alert tone={team.data.accepted ? "success" : "danger"} className="mt-3">
              {team.data.accepted
                ? interpolate(s.teamAccepted, { count: n(team.data.accepted) })
                : interpolate(s.teamFailed, { error: team.data.error ?? "?" })}
            </Alert>
          )}
        </>
      ) : (
        <p>{s.decidedText[decision?.action === "notify_staff" ? "notify_staff" : "note"]}</p>
      ),
    },
    {
      icon: "refresh",
      title: s.steps.end,
      body: (
        <>
          <p className="mb-4 text-muted">{interpolate(s.endText, { count: n(show.stock_before - show.stock_after) })}</p>
          {end.isError && <Alert tone="danger" className="mb-3">{apiErrorText(t, end.error)}</Alert>}
          <Button
            leadingIcon="refresh"
            loading={end.isPending}
            onClick={() => end.mutate(undefined, { onSuccess: () => toast.show({ tone: "success", title: s.ended }) })}
          >
            {s.end}
          </Button>
        </>
      ),
    },
  ];

  return (
    <ol className="flex flex-col gap-4" aria-live="polite">
      {steps.slice(0, shown).map((step, i) => (
        <m.li key={step.title} initial={animate && i > 0 ? { opacity: 0, y: 16 } : false} animate={{ opacity: 1, y: 0 }}>
          <Card className="flex gap-4 max-sm:flex-col">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-brand text-surface">
              <Icon name={step.icon} size={24} />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="mb-3 text-xl font-bold text-ink">{`${n(i + 1)}. ${step.title}`}</h2>
              {step.body}
            </div>
          </Card>
        </m.li>
      ))}
      {shown < STEP_COUNT && (
        <li className="flex justify-center py-2" aria-hidden="true"><Spinner size={24} /></li>
      )}
    </ol>
  );
}

function Count({ label, value, className }: { label: string; value: string; className: string }) {
  return (
    <span className="flex flex-col items-center">
      <span className="text-sm text-muted">{label}</span>
      <span className={cn("text-5xl font-extrabold", className)}>{value}</span>
    </span>
  );
}
