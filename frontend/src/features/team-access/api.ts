/** Team access request API (FR-02b): public form + admin queue (admin-only on the server). */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, type Paginated } from "@/lib/api";
import type { AccessRequestDetail, AccessRequestRow, AccessStatus, NewAccessRequest, Verification } from "./types";

const key = ["admin", "access-requests"] as const;
const path = (code: string, action = "") => `/admin/access-requests/${encodeURIComponent(code)}/${action ? `${action}/` : ""}`;

export const teamAccessApi = {
  submit: (body: NewAccessRequest) => apiClient.post<{ code: string }>("/access-requests/", body, { auth: false }),
  list: (status: AccessStatus | "", page: number) =>
    apiClient.get<Paginated<AccessRequestRow>>("/admin/access-requests/", { query: { status: status || undefined, page } }),
  detail: (code: string) => apiClient.get<AccessRequestDetail>(path(code)),
  verify: ({ code, ...body }: Verification & { code: string }) => apiClient.post<AccessRequestDetail>(path(code, "verify"), body),
  approve: ({ code, username }: { code: string; username: string }) => apiClient.post<AccessRequestDetail>(path(code, "approve"), { username }),
  reject: ({ code, reason }: { code: string; reason: string }) => apiClient.post<AccessRequestDetail>(path(code, "reject"), { reason }),
};

export const useSubmitAccessRequest = () => useMutation({ mutationFn: teamAccessApi.submit });
export const useAccessRequests = (status: AccessStatus | "", page: number) =>
  useQuery({ queryKey: [...key, status, page], queryFn: () => teamAccessApi.list(status, page) });
export const useAccessRequest = (code: string | null) =>
  useQuery({ queryKey: [...key, "detail", code], queryFn: () => teamAccessApi.detail(code as string), enabled: Boolean(code) });

function useAction<A>(fn: (arg: A) => Promise<AccessRequestDetail>) {
  const client = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => client.invalidateQueries({ queryKey: key }) });
}
export const useVerifyAccessRequest = () => useAction(teamAccessApi.verify);
export const useApproveAccessRequest = () => useAction(teamAccessApi.approve);
export const useRejectAccessRequest = () => useAction(teamAccessApi.reject);
