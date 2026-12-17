/**
 * S-57 AI agents: today's briefing and the decision log (FR-35, FR-60).
 * "Run now" wakes the agents at once; live runs (events) and autonomous alerts are shown here.
 */
import { Link } from "react-router-dom";
import { useDashPath, STAFF_PATHS } from "@/app/dashboard/paths";
import { PageHeading } from "@/app/dashboard/PageHeading";
import { Alert, Badge, BloodGroupTag, Button, Card, CardTitle, DataTable, EmptyState, Skeleton, useToast, type Column } from "@/design-system";
import { dateTime, shortDate } from "@/features/staff/components/shared";
import { interpolate, useI18n } from "@/i18n";
import { apiErrorText } from "@/lib/apiErrorText";
import { useAgentRuns, useAutonomy, useRunAgentsNow } from "../api";
import type { AgentDecision, RiskLevel } from "../types";

const LEVEL_TONES: Record<RiskLevel, "danger" | "warning" | "info" | "success"> = {
  critical: "danger",
  high: "warning",
  medium: "info",
  ok: "success",
};

export function AgentsPage() {
  const { t, lang } = useI18n();
  const s = t.agents.page;
  const dash = useDashPath();
  const runs = useAgentRuns();
  const runNow = useRunAgentsNow();
  const autonomy = useAutonomy();
  const toast = useToast();
  const triggerText = (why?: string) =>
    why && why in s.triggers ? interpolate(s.triggeredBy, { why: s.triggers[why as keyof typeof s.triggers] }) : null;
  const [latest, ...older] = runs.data ?? [];
  const providerName = (p: string) => (p in s.providers ? s.providers[p as keyof typeof s.providers] : p);

  const columns: Column<AgentDecision>[] = [
    { key: "agent", header: s.columns.agent, render: (d) => s.agentNames[d.agent] },
    {
      key: "group",
      header: s.columns.group,
      render: (d) => (d.blood_group ? <BloodGroupTag group={d.blood_group} size="sm" /> : t.dashboard.common.none),
    },
    { key: "level", header: s.columns.level, render: (d) => <Badge tone={LEVEL_TONES[d.level]} dot>{s.levels[d.level]}</Badge> },
    {
      key: "action",
      header: s.columns.action,
      render: (d) =>
        d.action === "auto_sent" ? (
          <span className="inline-flex flex-wrap items-center gap-2 font-semibold text-brand-deep">
            {s.actions.auto_sent}
            <Badge tone="danger" dot>{s.autoSentBadge}</Badge>
          </span>
        ) : d.action === "propose_outreach" && d.campaign_id ? (
          <Link className="font-semibold text-brand underline-offset-4 hover:underline" to={dash(STAFF_PATHS.outreach)}>
            {s.actions[d.action]} · {s.openOutreach}
          </Link>
        ) : (
          s.actions[d.action]
        ),
    },
    { key: "reason", header: s.columns.reason, className: "min-w-72", render: (d) => <span className="text-sm">{d.reason[lang]}</span> },
  ];

  return (
    <>
      <PageHeading
        title={s.title}
        lead={s.lead}
        actions={
          <Button
            leadingIcon="activity"
            loading={runNow.isPending}
            onClick={() =>
              runNow.mutate(undefined, {
                onSuccess: (run) => toast.show({ tone: "success", title: interpolate(s.ranNow, { count: run.decisions.length }) }),
              })
            }
          >
            {runNow.isPending ? s.running : s.runNow}
          </Button>
        }
      />
      {autonomy.data && (
        <Alert tone={autonomy.data.agent_auto_send ? "warning" : "info"} className="mb-4">
          {autonomy.data.agent_auto_send ? interpolate(s.autoOn, { max: autonomy.data.agent_auto_max_donors }) : s.autoOff}
        </Alert>
      )}
      {runNow.isError && <Alert tone="danger" className="mb-4">{apiErrorText(t, runNow.error)}</Alert>}
      {runs.isError && <Alert tone="danger">{apiErrorText(t, runs.error)}</Alert>}
      {!runs.data ? (
        !runs.isError && <Skeleton className="h-96" />
      ) : !latest ? (
        <EmptyState icon="activity" title={s.none} />
      ) : (
        <>
          <section className="mb-6 grid gap-4 lg:grid-cols-3">
            <Card variant="blush" className="lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle as="h2">{s.briefing}</CardTitle>
                <Badge tone={latest.llm_provider === "template" ? "neutral" : "gold"}>
                  {s.writtenBy}: {providerName(latest.llm_provider)}
                </Badge>
              </div>
              <p className="mt-1 text-sm text-muted">
                {interpolate(s.ranAt, { date: shortDate(latest.run_date, lang) })} · {dateTime(latest.created_at, lang)} ·{" "}
                {s.sources[latest.source] ?? latest.source}
              </p>
              {triggerText(latest.trigger) && <p className="mt-1 text-sm font-semibold text-brand-deep">{triggerText(latest.trigger)}</p>}
              <p className="mt-3 leading-relaxed text-ink" dir="auto">
                {latest.report[lang]}
              </p>
            </Card>
            <Card>
              <CardTitle as="h2">{s.howTitle}</CardTitle>
              <p className="mt-2 text-sm text-muted">{s.how}</p>
            </Card>
          </section>

          <h2 className="mb-3 text-lg font-semibold text-ink">{s.decisions}</h2>
          <DataTable
            caption={s.decisions}
            columns={columns}
            rows={latest.decisions}
            getRowId={(d) => String(d.id)}
            emptyTitle={s.none}
          />

          {older.length > 0 && (
            <section className="mt-8">
              <h2 className="mb-3 text-lg font-semibold text-ink">{s.history}</h2>
              <ul className="grid gap-3">
                {older.map((run) => (
                  <li key={run.id}>
                    <Card variant="outline">
                      <p className="text-sm text-muted">
                        {dateTime(run.created_at, lang)} · {s.sources[run.source] ?? run.source} · {providerName(run.llm_provider)} ·{" "}
                        {interpolate(s.decisionsCount, { count: run.decisions.length })}
                      </p>
                      <p className="mt-1 text-sm text-ink" dir="auto">
                        {run.report[lang]}
                      </p>
                    </Card>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </>
  );
}
