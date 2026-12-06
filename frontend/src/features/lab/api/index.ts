/** Lab API (S-40, S-41). */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, type Paginated } from "@/lib/api";
import type { LabSummary, LabUnit, QueueUnit, ScreeningInput, ScreeningResult } from "../types";

type Query = Record<string, string | number | undefined>;

export const labKeys = {
  all: ["lab"] as const,
  summary: ["lab", "summary"] as const,
  queue: (q: Query) => ["lab", "queue", q] as const,
  results: (q: Query) => ["lab", "results", q] as const,
  unit: (n: string) => ["lab", "unit", n] as const,
};

export const labApi = {
  summary: () => apiClient.get<LabSummary>("/dashboard/lab/"),
  queue: (query: Query) => apiClient.get<Paginated<QueueUnit>>("/lab/queue/", { query }),
  results: (query: Query) => apiClient.get<Paginated<ScreeningResult>>("/lab/results/", { query }),
  unit: (n: string) => apiClient.get<LabUnit>(`/lab/units/${encodeURIComponent(n)}/`),
  record: (n: string, body: ScreeningInput) => apiClient.post<LabUnit>(`/lab/units/${encodeURIComponent(n)}/screening/`, body),
};

export const useLabSummary = () => useQuery({ queryKey: labKeys.summary, queryFn: labApi.summary });
export const useScreeningQueue = (q: Query) => useQuery({ queryKey: labKeys.queue(q), queryFn: () => labApi.queue(q) });
export const useLabResults = (q: Query) => useQuery({ queryKey: labKeys.results(q), queryFn: () => labApi.results(q) });
export const useLabUnit = (n: string) => useQuery({ queryKey: labKeys.unit(n), queryFn: () => labApi.unit(n) });

export function useRecordScreening(unitNumber: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: ScreeningInput) => labApi.record(unitNumber, body),
    onSuccess: async (unit) => {
      client.setQueryData(labKeys.unit(unitNumber), unit);
      // Queue, KPIs and stock all change.
      await Promise.all([client.invalidateQueries({ queryKey: labKeys.all }), client.invalidateQueries({ queryKey: ["staff"] })]);
    },
  });
}
