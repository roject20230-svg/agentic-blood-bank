/** Donor self-service API: booking (FR-49), blood journey (FR-51), privacy centre (FR-57). */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api";

export type Slot = "morning" | "afternoon" | "evening";
export type JourneyStage = "testing" | "ready" | "matched" | "helped" | "ended";

export interface Appointment {
  code: string;
  centre: { id: number; en: string; ar: string };
  day: string;
  slot: Slot;
  status: "booked" | "cancelled" | "attended" | "missed";
}

export interface BookingInfo {
  appointments: Appointment[];
  centres: { id: number; en: string; ar: string; address_en: string; address_ar: string }[];
  first_day: string;
  last_day: string;
}

export interface Journey {
  donations: { donated_on: string; stage: JourneyStage }[];
  helped: number;
}

export interface Privacy {
  access_log: { at: string; role: string }[];
  deletion_requested_at: string | null;
}

const keys = {
  booking: ["donor-self", "booking"] as const,
  journey: ["donor-self", "journey"] as const,
  privacy: ["donor-self", "privacy"] as const,
};

export const selfApi = {
  booking: () => apiClient.get<BookingInfo>("/me/appointments/"),
  book: (body: { centre: number; day: string; slot: Slot }) => apiClient.post<Appointment>("/me/appointments/", body),
  cancel: (code: string) => apiClient.post<Appointment>(`/me/appointments/${encodeURIComponent(code)}/cancel/`),
  journey: () => apiClient.get<Journey>("/me/journey/"),
  privacy: () => apiClient.get<Privacy>("/me/privacy/"),
  exportData: () => apiClient.download("/me/export/"),
  deleteRequest: () => apiClient.post<{ deletion_requested_at: string }>("/me/delete-request/"),
};

export const useBooking = () => useQuery({ queryKey: keys.booking, queryFn: selfApi.booking });
export const useJourney = () => useQuery({ queryKey: keys.journey, queryFn: selfApi.journey });
export const usePrivacy = () => useQuery({ queryKey: keys.privacy, queryFn: selfApi.privacy });

function useSelfMutation<A, R>(fn: (arg: A) => Promise<R>, key: readonly string[]) {
  const client = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => client.invalidateQueries({ queryKey: key }) });
}
export const useBook = () => useSelfMutation(selfApi.book, keys.booking);
export const useCancelBooking = () => useSelfMutation(selfApi.cancel, keys.booking);
export const useDeleteRequest = () => useSelfMutation(() => selfApi.deleteRequest(), keys.privacy);

export interface StaffBooking {
  code: string;
  slot: Slot;
  donor_code: string;
  donor_name: string;
  blood_group: string | null;
  centre: { en: string; ar: string };
}
export const useTodayBookings = () =>
  useQuery({
    queryKey: ["donor-self", "staff-bookings"],
    queryFn: () => apiClient.get<{ day: string; results: StaffBooking[] }>("/appointments/"),
  });
