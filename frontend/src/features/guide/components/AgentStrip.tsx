/** The AI agents at a glance (admin overview, staff today): alive, last check, what they did. */
import { ADMIN_PATHS, STAFF_PATHS, useDashPath } from "@/app/dashboard/paths";
import { ButtonLink, Icon } from "@/design-system";
import { useAgentRuns } from "@/features/agents/api";
import { formatNumber, interpolate, useI18n } from "@/i18n";
import { formatRelative } from "@/lib/dates";

export function AgentStrip({ showDemo = false }: { showDemo?: boolean }) {
  const { t, lang } = useI18n();
  const s = t.guide.strip;
  const dash = useDashPath();
  const latest = useAgentRuns().data?.[0];
  if (!latest) return null; // never ran, loading or not allowed: the page works without it
  const risk = new Set(latest.decisions.filter((d) => d.level !== "ok" && d.agent === "donor_outreach").map((d) => d.blood_group)).size;
  const sent = latest.decisions.filter((d) => d.action === "auto_sent").length;
  return (
    <section
      aria-label={s.title}
      className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-md border border-artery/50 bg-soft p-4 shadow-card sm:p-5"
    >
      <span className="relative flex size-12 shrink-0 items-center justify-center rounded-full bg-brand text-surface">
        <Icon name="sparkle" size={24} />
        <span aria-hidden="true" className="animate-pulse-soft absolute end-0 top-0 size-3 rounded-full bg-success ring-2 ring-surface" />
      </span>
      <div className="min-w-0 flex-1 basis-[12rem]">
        <h2 className="font-bold text-ink">{s.title}</h2>
        <p className="flex flex-wrap gap-x-3 text-sm text-muted">
          <span>{interpolate(s.checked, { when: formatRelative(latest.created_at, lang) })}</span>
          <span className="font-semibold text-brand-deep">{risk ? interpolate(s.risk, { count: formatNumber(risk, lang) }) : s.calm}</span>
          {sent > 0 && <span className="font-semibold text-success-strong">{interpolate(s.sent, { count: formatNumber(sent, lang) })}</span>}
        </p>
      </div>
      <div className="flex flex-wrap gap-2 max-sm:w-full max-sm:*:flex-1">
        {showDemo && <ButtonLink to={dash(ADMIN_PATHS.demo)} size="sm" leadingIcon="play">{s.demo}</ButtonLink>}
        <ButtonLink to={dash(STAFF_PATHS.agents)} size="sm" variant="outline">{s.open}</ButtonLink>
      </div>
    </section>
  );
}
