/**
 * Staff dashboard API (S-30 … S-38). Thin typed wrappers + query hooks.
 * Every action is a backend service call (audited); the UI asks for confirmation first.
 */
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { apiClient, type Paginated } from "@/lib/api";
import type {
  BloodUnit,
  Campaign,
  CampaignDetail,
  DonorDetail,
  DonorRow,
  HospitalRequestDetail,
  HospitalRequestRow,
  MobileUnit,
  RecordedDonation,
  StaffToday,
  StockRow,
  UnitVisit,
  UrgentStaffRow,
  VanReport,
} from "../types";
import type { NewRequestInput } from "@/features/hospital/types";
import { staffKeys } from "./keys";
import { useStaffMutation } from "./useStaffMutation";

type Query = Record<string, string>;

export const staffApi = {
  today: () => apiClient.get<StaffToday>("/dashboard/staff/"),
  stock: () => apiClient.get<StockRow[]>("/stock/summary/"),
  units: (query: Query) => apiClient.get<Paginated<BloodUnit>>("/units/", { query }),
  discardUnit: (id: number, reason: string) => apiClient.post<BloodUnit>(`/units/${id}/discard/`, { reason }),
  donors: (query: Query) => apiClient.get<Paginated<DonorRow>>("/donors/", { query }),
  donor: (code: string) => apiClient.get<DonorDetail>(`/donors/${encodeURIComponent(code)}/`),
  lookupDonor: (nationalId: string) =>
    apiClient.post<{ found: boolean; donor: DonorRow | null }>("/donors/lookup/", { national_id: nationalId }),
  registerDonor: (body: Record<string, unknown>) => apiClient.post<DonorDetail>("/donors/", body),
  recordDonation: (body: Record<string, unknown>) => apiClient.post<RecordedDonation>("/donations/", body),
  requests: (query: Query) => apiClient.get<Paginated<HospitalRequestRow>>("/hospital-requests/", { query }),
  request: (code: string) => apiClient.get<HospitalRequestDetail>(`/hospital-requests/${code}/`),
  editRequest: (code: string, body: NewRequestInput) => apiClient.put<HospitalRequestDetail>(`/hospital-requests/${code}/`, body),
  reserve: (code: string, unitIds: number[]) =>
    apiClient.post<HospitalRequestDetail>(`/hospital-requests/${code}/reserve/`, { unit_ids: unitIds }),
  release: (code: string, unitIds: number[]) =>
    apiClient.post<HospitalRequestDetail>(`/hospital-requests/${code}/release/`, { unit_ids: unitIds }),
  issue: (code: string) => apiClient.post<HospitalRequestDetail>(`/hospital-requests/${code}/issue/`, {}),
  rejectRequest: (code: string, reason: string) =>
    apiClient.post<HospitalRequestDetail>(`/hospital-requests/${code}/reject/`, { note: reason }),
  urgent: (query: Query) => apiClient.get<Paginated<UrgentStaffRow>>("/urgent-requests/review/", { query }),
  verifyUrgent: (code: string) => apiClient.post<UrgentStaffRow>(`/urgent-requests/${code}/verify/`, {}),
  rejectUrgent: (code: string, note: string) => apiClient.post<unknown>(`/urgent-requests/${code}/reject/`, { note }),
  mobileUnits: () => apiClient.get<MobileUnit[]>("/mobile-units/"),
  createUnit: (body: Partial<MobileUnit>) => apiClient.post<MobileUnit>("/mobile-units/", body),
  updateUnit: (code: string, body: Partial<MobileUnit>) => apiClient.patch<MobileUnit>(`/mobile-units/${code}/`, body),
  visits: (query: Query) => apiClient.get<Paginated<UnitVisit>>("/visits/", { query }),
  createVisit: (body: Partial<UnitVisit>) => apiClient.post<UnitVisit>("/visits/", body),
  updateVisit: (id: number, body: Partial<UnitVisit>) => apiClient.patch<UnitVisit>(`/visits/${id}/`, body),
  deleteVisit: (id: number) => apiClient.delete(`/visits/${id}/`),
  reports: (query: Query) => apiClient.get<Paginated<VanReport>>("/van-reports/", { query }),
  reviewReport: (id: number, status: "reviewed" | "dismissed", note: string) =>
    apiClient.patch<VanReport>(`/van-reports/${id}/`, { status, note }),
  outreach: (query: Query) => apiClient.get<Paginated<Campaign>>("/outreach/", { query }),
  campaign: (id: number) => apiClient.get<CampaignDetail>(`/outreach/${id}/`),
  propose: (bloodGroup: string) => apiClient.post<Campaign>("/outreach/", { blood_group: bloodGroup }),
  approve: (id: number) => apiClient.post<{ queued: number }>(`/outreach/${id}/approve/`, {}),
  rejectCampaign: (id: number, reason: string) => apiClient.post<Campaign>(`/outreach/${id}/reject/`, { reason }),
};

const listOptions = { placeholderData: keepPreviousData } as const;
/** Lists that fill up while staff watch them: a new request appears without a reload. */
const liveListOptions = { ...listOptions, refetchInterval: 30_000 } as const;

export const useStaffToday = () => useQuery({ queryKey: staffKeys.today, queryFn: staffApi.today, refetchInterval: 60_000 });
export const useStock = () => useQuery({ queryKey: staffKeys.stock, queryFn: staffApi.stock });
export const useUnits = (q: Query) => useQuery({ queryKey: [...staffKeys.units, q], queryFn: () => staffApi.units(q), ...listOptions });
export const useDonors = (q: Query, enabled = true) =>
  useQuery({ queryKey: [...staffKeys.donors, q], queryFn: () => staffApi.donors(q), enabled, ...listOptions });
export const useDonor = (code: string | null) =>
  useQuery({ queryKey: [...staffKeys.donors, "detail", code], queryFn: () => staffApi.donor(code ?? ""), enabled: Boolean(code) });
export const useRequests = (q: Query) =>
  useQuery({ queryKey: [...staffKeys.requests, q], queryFn: () => staffApi.requests(q), ...liveListOptions });
export const useRequestDetail = (code: string | null) =>
  useQuery({ queryKey: [...staffKeys.requests, "detail", code], queryFn: () => staffApi.request(code ?? ""), enabled: Boolean(code) });
export const useUrgent = (q: Query) => useQuery({ queryKey: [...staffKeys.urgent, q], queryFn: () => staffApi.urgent(q), ...liveListOptions });
export const useMobileUnits = () => useQuery({ queryKey: staffKeys.mobileUnits, queryFn: staffApi.mobileUnits });
export const useVisits = (q: Query) => useQuery({ queryKey: [...staffKeys.visits, q], queryFn: () => staffApi.visits(q), ...listOptions });
export const useReports = (q: Query) => useQuery({ queryKey: [...staffKeys.reports, q], queryFn: () => staffApi.reports(q), ...listOptions });
export const useOutreach = (q: Query) =>
  useQuery({ queryKey: [...staffKeys.outreach, q], queryFn: () => staffApi.outreach(q), ...listOptions });
export const useCampaign = (id: number | null) =>
  useQuery({ queryKey: [...staffKeys.outreach, "detail", id], queryFn: () => staffApi.campaign(id ?? 0), enabled: id !== null });

export const useDiscardUnit = () =>
  useStaffMutation(({ id, reason }: { id: number; reason: string }) => staffApi.discardUnit(id, reason), [staffKeys.units, staffKeys.stock]);
export const useRegisterDonor = () => useStaffMutation(staffApi.registerDonor, [staffKeys.donors]);
export const useRecordDonation = () => useStaffMutation(staffApi.recordDonation, [staffKeys.donors, staffKeys.units]);
const requestLists = [staffKeys.requests, staffKeys.units, staffKeys.stock, staffKeys.urgent] as const;
export const useEditRequest = () =>
  useStaffMutation(({ code, body }: { code: string; body: NewRequestInput }) => staffApi.editRequest(code, body), requestLists);
export const useReserve = () =>
  useStaffMutation(({ code, ids }: { code: string; ids: number[] }) => staffApi.reserve(code, ids), requestLists);
export const useRelease = () =>
  useStaffMutation(({ code, ids }: { code: string; ids: number[] }) => staffApi.release(code, ids), requestLists);
export const useIssue = () => useStaffMutation((code: string) => staffApi.issue(code), requestLists);
export const useRejectRequest = () =>
  useStaffMutation(({ code, reason }: { code: string; reason: string }) => staffApi.rejectRequest(code, reason), requestLists);
export const useVerifyUrgent = () =>
  useStaffMutation((code: string) => staffApi.verifyUrgent(code), [staffKeys.urgent, staffKeys.requests, staffKeys.outreach]);
export const useRejectUrgent = () =>
  useStaffMutation(({ code, note }: { code: string; note: string }) => staffApi.rejectUrgent(code, note), [staffKeys.urgent]);
export const useSaveUnit = () =>
  useStaffMutation(
    ({ code, body }: { code: string | null; body: Partial<MobileUnit> }) => (code ? staffApi.updateUnit(code, body) : staffApi.createUnit(body)),
    [staffKeys.mobileUnits],
  );
export const useSaveVisit = () =>
  useStaffMutation(
    ({ id, body }: { id: number | null; body: Partial<UnitVisit> }) => (id ? staffApi.updateVisit(id, body) : staffApi.createVisit(body)),
    [staffKeys.visits, staffKeys.mobileUnits],
  );
export const useDeleteVisit = () => useStaffMutation((id: number) => staffApi.deleteVisit(id), [staffKeys.visits, staffKeys.mobileUnits]);
export const useReviewReport = () =>
  useStaffMutation(
    ({ id, status, note }: { id: number; status: "reviewed" | "dismissed"; note: string }) => staffApi.reviewReport(id, status, note),
    [staffKeys.reports],
  );
export const usePropose = () => useStaffMutation((group: string) => staffApi.propose(group), [staffKeys.outreach]);
export const useApprove = () => useStaffMutation((id: number) => staffApi.approve(id), [staffKeys.outreach]);
export const useRejectCampaign = () =>
  useStaffMutation(({ id, reason }: { id: number; reason: string }) => staffApi.rejectCampaign(id, reason), [staffKeys.outreach]);
