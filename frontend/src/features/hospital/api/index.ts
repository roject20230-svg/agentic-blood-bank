/** Hospital portal API (S-20 … S-23). Every endpoint is scoped to the user's own hospital by the backend. */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, type Paginated } from "@/lib/api";
import type { HospitalSummary, HospitalUrgent, NewRequestInput, OwnRequest, OwnRequestDetail } from "../types";

type Query = Record<string, string>;

export const hospitalKeys = {
  all: ["hospital"] as const,
  summary: ["hospital", "summary"] as const,
  requests: ["hospital", "requests"] as const,
  urgent: ["hospital", "urgent"] as const,
};

export const hospitalApi = {
  summary: () => apiClient.get<HospitalSummary>("/dashboard/hospital/"),
  requests: (query: Query) => apiClient.get<Paginated<OwnRequest>>("/hospital/requests/", { query }),
  request: (code: string) => apiClient.get<OwnRequestDetail>(`/hospital/requests/${encodeURIComponent(code)}/`),
  create: (body: NewRequestInput) => apiClient.post<OwnRequestDetail>("/hospital/requests/", body),
  edit: (code: string, body: NewRequestInput) => apiClient.put<OwnRequestDetail>(`/hospital/requests/${encodeURIComponent(code)}/`, body),
  cancel: (code: string) => apiClient.post<OwnRequestDetail>(`/hospital/requests/${encodeURIComponent(code)}/cancel/`, {}),
  urgent: (query: Query) => apiClient.get<Paginated<HospitalUrgent>>("/hospital/urgent-requests/", { query }),
  confirmUrgent: (code: string) => apiClient.post<HospitalUrgent>(`/hospital/urgent-requests/${encodeURIComponent(code)}/confirm/`, {}),
  rejectUrgent: (code: string, reason: string) =>
    apiClient.post<HospitalUrgent>(`/hospital/urgent-requests/${encodeURIComponent(code)}/reject/`, { reason }),
};

export const useHospitalSummary = () => useQuery({ queryKey: hospitalKeys.summary, queryFn: hospitalApi.summary, refetchInterval: 60_000 });
export const useOwnRequests = (q: Query) =>
  useQuery({ queryKey: [...hospitalKeys.requests, q], queryFn: () => hospitalApi.requests(q), placeholderData: keepPreviousData, refetchInterval: 30_000 });
export const useOwnRequest = (code: string) =>
  useQuery({ queryKey: [...hospitalKeys.requests, "detail", code], queryFn: () => hospitalApi.request(code) });
export const useHospitalUrgent = (q: Query) =>
  useQuery({ queryKey: [...hospitalKeys.urgent, q], queryFn: () => hospitalApi.urgent(q), placeholderData: keepPreviousData });

/** A mutation that refreshes every hospital list and the KPI cards when it succeeds. */
function useHospitalMutation<TData, TVariables>(mutationFn: (v: TVariables) => Promise<TData>) {
  const client = useQueryClient();
  return useMutation({ mutationFn, onSuccess: () => client.invalidateQueries({ queryKey: hospitalKeys.all }) });
}

export const useCreateRequest = () => useHospitalMutation(hospitalApi.create);
export const useEditRequest = () =>
  useHospitalMutation(({ code, body }: { code: string; body: NewRequestInput }) => hospitalApi.edit(code, body));
export const useCancelRequest = () => useHospitalMutation(hospitalApi.cancel);
export const useConfirmUrgent = () => useHospitalMutation(hospitalApi.confirmUrgent);
export const useRejectUrgent = () =>
  useHospitalMutation(({ code, reason }: { code: string; reason: string }) => hospitalApi.rejectUrgent(code, reason));
