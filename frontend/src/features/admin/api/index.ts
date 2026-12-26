/** Admin API (S-50 … S-56). Every endpoint is admin-only on the server. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, type Paginated } from "@/lib/api";
import type {
  AdminKpis,
  AdminSettings,
  AdminUser,
  AuditRow,
  Forecasts,
  MessageRow,
  MessageStatus,
  MonthRow,
  NewUser,
  PendingDonor,
  UserChanges,
  Van,
  AdminHospital,
  EmailStatus,
  WhatsAppLinkStatus,
} from "../types";

type Query = Record<string, string | number | undefined>;

export const adminKeys = {
  all: ["admin"] as const,
  kpis: ["admin", "kpis"] as const,
  forecasts: ["admin", "forecasts"] as const,
  report: ["admin", "report"] as const,
  users: ["admin", "users"] as const,
  pending: ["admin", "pending"] as const,
  settings: ["admin", "settings"] as const,
  vans: ["admin", "vans"] as const,
  audit: ["admin", "audit"] as const,
  messages: ["admin", "messages"] as const,
  hospitals: ["admin", "hospitals"] as const,
  email: ["admin", "email"] as const,
};

export type AuditPage = Paginated<AuditRow> & { action_groups: string[] };
export type MessagePage = Paginated<MessageRow> & { counts: Partial<Record<MessageStatus, number>>; demo_mode: boolean };

export const adminApi = {
  kpis: () => apiClient.get<AdminKpis>("/dashboard/admin/"),
  forecasts: () => apiClient.get<Forecasts>("/admin/forecasts/"),
  report: () => apiClient.get<MonthRow[]>("/admin/reports/monthly/"),
  reportCsv: () => apiClient.download("/admin/reports/monthly/", { export: "csv" }),
  reportXlsx: () => apiClient.download("/admin/reports/monthly/", { export: "xlsx" }),
  users: (query: Query) => apiClient.get<Paginated<AdminUser>>("/admin/users/", { query }),
  createUser: (body: NewUser) => apiClient.post<AdminUser>("/admin/users/", body),
  updateUser: ({ id, ...body }: UserChanges & { id: number }) => apiClient.patch<AdminUser>(`/admin/users/${id}/`, body),
  pending: (query: Query) => apiClient.get<Paginated<PendingDonor>>("/admin/donors/pending/", { query }),
  verify: (code: string) => apiClient.post<PendingDonor>(`/admin/donors/${encodeURIComponent(code)}/verify/`),
  settings: () => apiClient.get<AdminSettings>("/admin/settings/"),
  saveSettings: (body: Partial<AdminSettings>) => apiClient.patch<AdminSettings>("/admin/settings/", body),
  vans: () => apiClient.get<Paginated<Van>>("/admin/vans/", { query: { page_size: 100 } }),
  createVan: (body: Van) => apiClient.post<Van>("/admin/vans/", body),
  updateVan: ({ code, ...body }: Partial<Van> & { code: string }) => apiClient.patch<Van>(`/admin/vans/${encodeURIComponent(code)}/`, body),
  hospitals: () => apiClient.get<{ id: string; name: { en: string; ar: string } }[]>("/hospitals/", { auth: false }),
  adminHospitals: () => apiClient.get<AdminHospital[]>("/admin/hospitals/"),
  createHospital: (body: Partial<AdminHospital>) => apiClient.post<AdminHospital>("/admin/hospitals/", body),
  updateHospital: ({ slug, ...body }: Partial<AdminHospital> & { slug: string }) =>
    apiClient.patch<AdminHospital>(`/admin/hospitals/${encodeURIComponent(slug)}/`, body),
  email: () => apiClient.get<EmailStatus>("/admin/email/"),
  testEmail: () => apiClient.post<EmailStatus>("/admin/email/test/"),
  audit: (query: Query) => apiClient.get<AuditPage>("/admin/audit-log/", { query }),
  messages: (query: Query) => apiClient.get<MessagePage>("/admin/messages/", { query }),
};

export const useAdminKpis = () => useQuery({ queryKey: adminKeys.kpis, queryFn: adminApi.kpis });
export const useForecasts = () => useQuery({ queryKey: adminKeys.forecasts, queryFn: adminApi.forecasts });
export const useMonthlyReport = () => useQuery({ queryKey: adminKeys.report, queryFn: adminApi.report });
export const useUsers = (q: Query) => useQuery({ queryKey: [...adminKeys.users, q], queryFn: () => adminApi.users(q) });
export const usePendingDonors = (q: Query) => useQuery({ queryKey: [...adminKeys.pending, q], queryFn: () => adminApi.pending(q) });
export const useAdminSettings = () => useQuery({ queryKey: adminKeys.settings, queryFn: adminApi.settings });
export const useVans = () => useQuery({ queryKey: adminKeys.vans, queryFn: adminApi.vans });
export const useHospitalOptions = () => useQuery({ queryKey: ["hospitals"], queryFn: adminApi.hospitals, staleTime: 3_600_000 });
export const useAuditLog = (q: Query) => useQuery({ queryKey: [...adminKeys.audit, q], queryFn: () => adminApi.audit(q) });
export const useMessageLog = (q: Query) => useQuery({ queryKey: [...adminKeys.messages, q], queryFn: () => adminApi.messages(q) });

function useAdminMutation<A, R>(fn: (arg: A) => Promise<R>, keys: readonly (readonly string[])[]) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => Promise.all(keys.map((queryKey) => client.invalidateQueries({ queryKey }))),
  });
}

export const useCreateUser = () => useAdminMutation(adminApi.createUser, [adminKeys.users]);
export const useUpdateUser = () => useAdminMutation(adminApi.updateUser, [adminKeys.users]);
export const useVerifyDonor = () => useAdminMutation(adminApi.verify, [adminKeys.pending, adminKeys.kpis]);
export const useSaveSettings = () => useAdminMutation(adminApi.saveSettings, [adminKeys.settings, adminKeys.kpis, ["staff"]]);
export const useCreateVan = () => useAdminMutation(adminApi.createVan, [adminKeys.vans]);
export const useUpdateVan = () => useAdminMutation(adminApi.updateVan, [adminKeys.vans]);

export const useAdminHospitals = () => useQuery({ queryKey: adminKeys.hospitals, queryFn: adminApi.adminHospitals });
export const useCreateHospital = () => useAdminMutation(adminApi.createHospital, [adminKeys.hospitals, ["hospitals"]]);
export const useUpdateHospital = () => useAdminMutation(adminApi.updateHospital, [adminKeys.hospitals, ["hospitals"]]);
export const useEmailStatus = () => useQuery({ queryKey: adminKeys.email, queryFn: adminApi.email });
export const useTestEmail = () => useMutation({ mutationFn: adminApi.testEmail });

const WHATSAPP_KEY = ["admin", "whatsapp-link"] as const;
/** Refreshed every 3 seconds: a QR code lives about 20 seconds, then WhatsApp gives a new one. */
export const useWhatsAppLink = () =>
  useQuery({ queryKey: WHATSAPP_KEY, queryFn: () => apiClient.get<WhatsAppLinkStatus>("/admin/whatsapp/link/"), refetchInterval: 3_000 });
export function useWhatsAppAction() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (action: "link" | "logout" | "test") => apiClient.post<WhatsAppLinkStatus>("/admin/whatsapp/link/", { action }),
    onSuccess: (status) => client.setQueryData(WHATSAPP_KEY, status),
  });
}
