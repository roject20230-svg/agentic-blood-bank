/** S-01 stats band (40px vertical padding): four public numbers that count up into view, Arabic digits in /ar. */
import { CountUp, Section, Skeleton, Stagger, StaggerItem } from "@/design-system";
import { formatNumber, useI18n } from "@/i18n";
import { usePublicStats } from "../hooks/useHomeData";
import type { PublicStats } from "../types";

const ITEMS: readonly { key: keyof PublicStats; label: "donors" | "units" | "mobileUnits" | "hospitals" }[] = [
  { key: "donors", label: "donors" },
  { key: "units_this_year", label: "units" },
  { key: "mobile_units", label: "mobileUnits" },
  { key: "hospitals", label: "hospitals" },
];

export function StatsBand() {
  const { t, lang } = useI18n();
  const stats = usePublicStats();
  return (
    <Section spacing="stats" className="border-y border-border bg-surface">
      <h2 className="sr-only">{t.home.stats.label}</h2>
      <Stagger as="ul" className="grid grid-cols-2 gap-y-8 lg:grid-cols-4">
        {ITEMS.map((item, index) => (
          <StaggerItem
            as="li"
            key={item.key}
            className={`flex flex-col items-center gap-1 text-center ${index > 0 ? "lg:border-s lg:border-border" : ""}`}
          >
            {stats.data ? (
              <CountUp value={stats.data[item.key]} format={(n) => formatNumber(n, lang)} className="text-stat font-extrabold text-brand" />
            ) : (
              <Skeleton className="h-10 w-24" />
            )}
            <span className="text-sm font-semibold text-muted">{t.home.stats[item.label]}</span>
          </StaggerItem>
        ))}
      </Stagger>
    </Section>
  );
}
