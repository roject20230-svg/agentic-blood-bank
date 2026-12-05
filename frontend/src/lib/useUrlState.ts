/**
 * Table/list state in the URL query string (?page=2&ordering=-needed_by&status=open).
 * Why: links can be shared, the back button works, and the EN⇄AR switch keeps the view.
 */
import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import type { SortState } from "@/design-system";

export interface UrlState {
  /** Current value of a parameter ("" when absent). */
  get: (key: string) => string;
  /** Set several parameters at once; "" / undefined removes them. Resets the page unless given. */
  set: (patch: Record<string, string | undefined>) => void;
  page: number;
  setPage: (page: number) => void;
  sort: SortState | null;
  setSort: (sort: SortState) => void;
  /** Query object for the API (page, ordering and every other parameter). */
  query: Record<string, string>;
}

/** @param defaults - values used when a parameter is absent (not written to the URL). */
export function useUrlState(defaults: Record<string, string> = {}): UrlState {
  const [params, setParams] = useSearchParams();

  const get = useCallback((key: string) => params.get(key) ?? defaults[key] ?? "", [params, defaults]);

  const set = useCallback(
    (patch: Record<string, string | undefined>) => {
      const next = new URLSearchParams(params);
      Object.entries(patch).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
      if (!("page" in patch)) next.delete("page");
      setParams(next, { replace: true });
    },
    [params, setParams],
  );

  const ordering = get("ordering");
  const sort = useMemo<SortState | null>(
    () => (ordering ? { key: ordering.replace(/^-/, ""), direction: ordering.startsWith("-") ? "desc" : "asc" } : null),
    [ordering],
  );

  const query = useMemo(() => {
    const merged: Record<string, string> = { ...defaults };
    params.forEach((value, key) => {
      merged[key] = value;
    });
    return Object.fromEntries(Object.entries(merged).filter(([, v]) => v !== ""));
  }, [params, defaults]);

  return {
    get,
    set,
    page: Math.max(1, Number(get("page")) || 1),
    setPage: (page) => set({ page: page > 1 ? String(page) : undefined }),
    sort,
    setSort: (s) => set({ ordering: `${s.direction === "desc" ? "-" : ""}${s.key}` }),
    query,
  };
}
