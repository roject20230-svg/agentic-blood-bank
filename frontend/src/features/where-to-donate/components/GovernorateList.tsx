/**
 * Clickable list of the 27 governorates with how many places each has (with the other
 * filters applied). One click shows that governorate's centres and vans on the list and
 * the map; "All governorates" (the default) shows everything.
 */
import { formatNumber, useI18n } from "@/i18n";
import { cn } from "@/lib/cn";
import { GOVERNORATES } from "@/lib/reference/governorates";

interface GovernorateListProps {
  counts: Record<string, number>;
  /** Selected governorate id, or "" for all. */
  value: string;
  onChange: (governorate: string) => void;
}

export function GovernorateList({ counts, value, onChange }: GovernorateListProps) {
  const { t, lang } = useI18n();
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
  const chip = (id: string, label: string, count: number) => {
    const active = value === id;
    return (
      <li key={id || "all"}>
        <button
          type="button"
          aria-pressed={active}
          onClick={() => onChange(id)}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors duration-150",
            active ? "border-brand bg-brand text-surface" : "border-border bg-surface text-ink hover:border-brand hover:text-brand",
            count === 0 && !active && "opacity-60",
          )}
        >
          {label}
          {/* Fixed width for up to 3 digits: chips keep their size when the counts arrive. */}
          <span className={cn("min-w-[calc(3.5ch+0.75rem)] rounded-full px-1.5 text-center text-xs tabular-nums", active ? "bg-surface/20" : "bg-page text-muted")}>
            {formatNumber(count, lang)}
          </span>
        </button>
      </li>
    );
  };
  return (
    <nav aria-label={t.places.filters.byGovernorate}>
      <h2 className="mb-2 text-sm font-semibold text-ink">{t.places.filters.byGovernorate}</h2>
      <ul className="flex max-h-44 flex-wrap gap-2 overflow-y-auto p-0.5 md:max-h-none">
        {chip("", t.places.filters.allGovernorates, total)}
        {GOVERNORATES.map((g) => chip(g.id, g.name[lang], counts[g.id] ?? 0))}
      </ul>
    </nav>
  );
}
