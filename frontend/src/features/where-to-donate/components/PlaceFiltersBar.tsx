/** Filters for S-06: type, day, governorate and free-text search (all synced to the URL). */
import { SegmentedControl, SelectField, TextField } from "@/design-system";
import { useI18n } from "@/i18n";
import { GOVERNORATES } from "@/lib/reference/governorates";
import type { PlaceFilters } from "../types";

interface PlaceFiltersBarProps {
  filters: PlaceFilters;
  onChange: (patch: Partial<PlaceFilters>) => void;
}

/** Filter controls in a card above the results. */
export function PlaceFiltersBar({ filters, onChange }: PlaceFiltersBarProps) {
  const { t, lang } = useI18n();
  const f = t.places.filters;
  return (
    <form role="search" aria-label={f.label} onSubmit={(event) => event.preventDefault()} className="grid gap-5 rounded-md border border-border bg-surface p-5 shadow-card md:grid-cols-2 md:items-end xl:grid-cols-[auto_auto_1fr_1fr]">
      <SegmentedControl
        label={f.type}
        value={filters.type}
        onChange={(type) => onChange({ type })}
        options={[
          { value: "all", label: f.all },
          { value: "centre", label: f.centre },
          { value: "mobile", label: f.mobile },
        ]}
      />
      <SegmentedControl
        label={f.when}
        value={filters.when}
        onChange={(when) => onChange({ when })}
        options={[
          { value: "today", label: f.today },
          { value: "week", label: f.week },
          { value: "any", label: f.any },
        ]}
      />
      <SelectField
        label={f.governorate}
        value={filters.governorate}
        onChange={(event) => onChange({ governorate: event.target.value })}
        placeholder={f.allGovernorates}
        options={GOVERNORATES.map((g) => ({ value: g.id, label: g.name[lang] }))}
      />
      <TextField
        label={f.search}
        type="search"
        leadingIcon="search"
        placeholder={f.searchPlaceholder}
        value={filters.query}
        onChange={(event) => onChange({ query: event.target.value })}
      />
    </form>
  );
}
