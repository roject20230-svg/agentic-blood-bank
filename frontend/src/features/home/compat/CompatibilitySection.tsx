/**
 * S-01 "Who can you give to / receive from?" (own lazy chunk).
 * Pick a blood group; two panels light up the compatible groups one after
 * another (opacity of a red layer, short stagger) and show how many there are.
 * O− and the other Rh-negative groups get a red "always needed" banner.
 * The table comes from GET /api/compatibility/ (backend rule, single source of
 * truth); compatLogic.ts only shapes it for display.
 */
import { useMemo, useState } from "react";
import { Alert, BloodGroupPicker, Button, Icon, Section, SectionHeader, Skeleton, type BloodGroup } from "@/design-system";
import { formatNumber, INTL_LOCALE, interpolate, useI18n } from "@/i18n";
import { cn } from "@/lib/cn";
import { useCompatibilityTable } from "../hooks/useHomeData";
import { compatibilityView } from "./compatLogic";

interface PanelProps {
  title: string;
  groups: readonly BloodGroup[];
  lit: ReadonlySet<BloodGroup> | null;
}

/** Eight group tiles; the compatible ones light up red, one after another. */
function Panel({ title, groups, lit }: PanelProps) {
  const { t, lang } = useI18n();
  const c = t.home.compat;
  const count = lit?.size ?? 0;
  const plural = new Intl.PluralRules(INTL_LOCALE[lang]).select(count) as keyof typeof c.groups;
  return (
    <div className="rounded-lg border border-border bg-surface p-5 shadow-card md:p-6">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-lg font-bold text-ink">{title}</h3>
        {lit && (
          <span key={count} className="animate-enter text-sm font-bold text-brand">
            {interpolate(c.groups[plural], { n: formatNumber(count, lang) })}
          </span>
        )}
      </div>
      <ul className="mt-4 grid grid-cols-4 gap-2">
        {groups.map((group, index) => {
          const on = lit?.has(group) ?? false;
          return (
            <li
              key={group}
              className={cn(
                "relative flex h-12 items-center justify-center overflow-hidden rounded-sm bg-blush/60 text-base font-extrabold transition-colors duration-300",
                on ? "text-surface" : "text-brand-deep/45",
              )}
              style={{ transitionDelay: on ? `${index * 45}ms` : "0ms" }}
            >
              {/* The red layer fades in (opacity only), staggered by position. */}
              <span
                aria-hidden="true"
                className={cn("absolute inset-0 bg-brand transition-opacity duration-300", on ? "opacity-100" : "opacity-0")}
                style={{ transitionDelay: on ? `${index * 45}ms` : "0ms" }}
              />
              <bdi dir="ltr" className="relative">
                {group.replace("-", "−")}
              </bdi>
              {on && <span className="sr-only">{c.compatible}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function CompatibilitySection() {
  const { t } = useI18n();
  const c = t.home.compat;
  const table = useCompatibilityTable();
  const [group, setGroup] = useState<BloodGroup | null>(null);
  const view = useMemo(() => (table.data && group ? compatibilityView(table.data, group) : null), [table.data, group]);

  return (
    <Section labelledBy="compat-title">
      <SectionHeader id="compat-title" eyebrow={c.eyebrow} title={c.title} lead={c.lead} gap={32} />
      {table.isError ? (
        <Alert
          tone="danger"
          action={
            <Button size="sm" variant="outline" onClick={() => void table.refetch()}>
              {t.actions.tryAgain}
            </Button>
          }
        >
          {c.loadFailed}
        </Alert>
      ) : !table.data ? (
        <Skeleton className="h-80 w-full" />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,20rem)_1fr]">
          <div className="flex flex-col gap-4">
            <BloodGroupPicker label={c.pick} value={group} onChange={setGroup} />
            <p className="text-sm text-muted" aria-live="polite">
              {group ? c.note : c.prompt}
            </p>
            {view?.highlight && group && (
              <div key={group} className="animate-enter flex items-start gap-3 rounded-md bg-brand p-4 text-surface shadow-raised">
                <Icon name="heart" size={22} className="mt-0.5 shrink-0 text-gold-light" />
                <p className="font-semibold">
                  {view.highlight === "universal" ? c.universal : interpolate(c.rare, { group: `⁦${group.replace("-", "−")}⁩` })}
                </p>
              </div>
            )}
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <Panel title={c.giveTo} groups={table.data.groups} lit={view?.giveTo ?? null} />
            <Panel title={c.receiveFrom} groups={table.data.groups} lit={view?.receiveFrom ?? null} />
          </div>
        </div>
      )}
    </Section>
  );
}
