/** Donor dashboard API (S-10 … S-12). The backend scopes every call to the logged-in donor. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, type Paginated } from "@/lib/api";
import type { Certificate, DonorHome, OwnDonation, Preferences, PreferencesPatch } from "../types";

export const donorKeys = {
  all: ["donor-portal"] as const,
  home: ["donor-portal", "home"] as const,
  donations: ["donor-portal", "donations"] as const,
  preferences: ["donor-portal", "preferences"] as const,
};

export const donorApi = {
  home: () => apiClient.get<DonorHome>("/me/donor/"),
  donations: (page: number) => apiClient.get<Paginated<OwnDonation>>("/me/donations/", { query: { page } }),
  certificate: (id: number) => apiClient.get<Certificate>(`/me/donations/${id}/certificate/`),
  preferences: () => apiClient.get<Preferences>("/me/preferences/"),
  updatePreferences: (patch: PreferencesPatch) => apiClient.patch<Preferences>("/me/preferences/", patch),
  setLocation: (point: { latitude: number; longitude: number }) => apiClient.put<{ latitude: string; longitude: string }>("/me/location/", point),
  clearLocation: () => apiClient.delete("/me/location/"),
};

export const useDonorHome = () => useQuery({ queryKey: donorKeys.home, queryFn: donorApi.home });
export const useOwnDonations = (page: number) =>
  useQuery({ queryKey: [...donorKeys.donations, page], queryFn: () => donorApi.donations(page) });
export const useCertificate = (id: number) =>
  useQuery({ queryKey: [...donorKeys.donations, "certificate", id], queryFn: () => donorApi.certificate(id) });
export const usePreferences = () => useQuery({ queryKey: donorKeys.preferences, queryFn: donorApi.preferences });

export function useUpdatePreferences() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: donorApi.updatePreferences,
    onSuccess: (data) => {
      client.setQueryData(donorKeys.preferences, data);
      return client.invalidateQueries({ queryKey: donorKeys.home });
    },
  });
}

/** FR-47: share or forget the donor's approximate location. */
export function useDonorLocation() {
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: donorKeys.preferences });
  return {
    set: useMutation({ mutationFn: donorApi.setLocation, onSuccess: refresh }),
    clear: useMutation({ mutationFn: donorApi.clearLocation, onSuccess: refresh }),
  };
}
