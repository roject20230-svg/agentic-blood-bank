/** Data hooks for urgent requests: hospitals list, create mutation, live status polling. */
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ApiError } from "@/lib/api";
import { urgentApi } from "../api";

/** How often the status page asks for news (FR-48 "live"). */
export const STATUS_POLL_MS = 15_000;

export function useHospitals() {
  return useQuery({ queryKey: ["hospitals"], queryFn: urgentApi.hospitals, staleTime: 60 * 60_000 });
}

export function useCreateUrgentRequest() {
  return useMutation({ mutationFn: urgentApi.create });
}

/** Poll the status every 15 s while the page is open; stop once delivered or unknown. */
export function useUrgentStatus(code: string | null) {
  return useQuery({
    queryKey: ["urgent-status", code],
    queryFn: () => urgentApi.status(code ?? ""),
    enabled: Boolean(code),
    retry: (count, error) => !(error instanceof ApiError && error.status === 404) && count < 2,
    refetchInterval: (query) => {
      const data = query.state.data;
      if (query.state.error || data?.stage === "delivered" || data?.rejected) return false;
      return STATUS_POLL_MS;
    },
  });
}

/** Current time, refreshed every `intervalMs` (for "updated 10 seconds ago"). */
export function useNow(intervalMs = 5000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}
