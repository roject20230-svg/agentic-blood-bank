/**
 * Filters stored in the URL (?type=mobile&when=today&gov=cairo&q=nasr),
 * plus an optional ?group=O- from the home quick-start card (kept while the
 * other filters change; places themselves accept every group),
 * so a filtered view can be shared, bookmarked, and survives the language switch.
 */
import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { DEFAULT_FILTERS } from "../logic";
import type { PlaceFilters, PlaceTypeFilter, PlaceWhenFilter } from "../types";

const TYPES: readonly PlaceTypeFilter[] = ["all", "centre", "mobile"];
const WHENS: readonly PlaceWhenFilter[] = ["today", "week", "any"];

function pick<T extends string>(value: string | null, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

/** Read and update the place filters through the query string. */
export function usePlaceFilters(): [PlaceFilters, (patch: Partial<PlaceFilters>) => void, () => void] {
  const [params, setParams] = useSearchParams();

  const filters = useMemo<PlaceFilters>(
    () => ({
      type: pick(params.get("type"), TYPES, DEFAULT_FILTERS.type),
      when: pick(params.get("when"), WHENS, DEFAULT_FILTERS.when),
      governorate: params.get("gov") ?? "",
      query: params.get("q") ?? "",
    }),
    [params],
  );

  const update = useCallback(
    (patch: Partial<PlaceFilters>) => {
      const next = { ...filters, ...patch };
      const query = new URLSearchParams();
      if (next.type !== DEFAULT_FILTERS.type) query.set("type", next.type);
      if (next.when !== DEFAULT_FILTERS.when) query.set("when", next.when);
      if (next.governorate) query.set("gov", next.governorate);
      if (next.query) query.set("q", next.query);
      const group = params.get("group");
      if (group) query.set("group", group);
      setParams(query, { replace: true });
    },
    [filters, params, setParams],
  );

  const clear = useCallback(() => setParams(new URLSearchParams(), { replace: true }), [setParams]);

  return [filters, update, clear];
}
