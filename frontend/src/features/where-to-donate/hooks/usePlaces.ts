/** Data hooks for places: cached list (5 min) and the filtered/sorted view. */
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import type { Lang } from "@/i18n";
import { placesApi } from "../api";
import { matchesFilters, sortPlaces } from "../logic";
import type { Place, PlaceFilters } from "../types";

export const placesQueryKey = ["places"] as const;

/** All places, cached and shared by the home preview and the full page.
 * `enabled: false` waits (the home preview loads them only when it nears the screen). */
export function usePlaces({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({ queryKey: placesQueryKey, queryFn: placesApi.list, staleTime: 5 * 60_000, enabled });
}

/** Places matching `filters`, sorted centre-first then soonest. */
export function useFilteredPlaces(places: readonly Place[] | undefined, filters: PlaceFilters, lang: Lang): Place[] {
  return useMemo(() => {
    if (!places) return [];
    const now = new Date();
    return sortPlaces(
      places.filter((place) => matchesFilters(place, filters, lang, now)),
      now,
    );
  }, [places, filters, lang]);
}
