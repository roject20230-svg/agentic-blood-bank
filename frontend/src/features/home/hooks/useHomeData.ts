/** Cached home data (5 minutes: these numbers change slowly). */
import { useQuery } from "@tanstack/react-query";
import { homeApi } from "../api";

const FIVE_MINUTES = 5 * 60_000;

export function usePublicStats() {
  return useQuery({ queryKey: ["home", "stats"], queryFn: homeApi.stats, staleTime: FIVE_MINUTES });
}

export function useBloodNeeds() {
  return useQuery({ queryKey: ["home", "needs"], queryFn: homeApi.needs, staleTime: FIVE_MINUTES });
}

/** The compatibility table never changes while the page is open. */
export function useCompatibilityTable() {
  return useQuery({ queryKey: ["home", "compatibility"], queryFn: homeApi.compatibility, staleTime: Infinity });
}
