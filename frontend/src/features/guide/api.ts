/** Live demo (S-62) and the free WhatsApp test number. Admins only on the server. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { BloodGroup } from "@/design-system";
import type { AgentAction, RiskLevel } from "@/features/agents/types";
import type { Localized } from "@/i18n";
import { apiClient } from "@/lib/api";

export interface DemoGroup {
  blood_group: BloodGroup;
  available: number;
  donors_available: number;
  ready: boolean;
}

export interface DemoResult {
  blood_group: BloodGroup;
  stock_before: number;
  stock_after: number;
  started_at: string;
  ends_at: string;
  decision: { action: AgentAction; level: RiskLevel; reason: Localized; days_of_cover: number | null } | null;
  messages: number;
  message_text: Localized | null;
  briefing: Localized | null;
  llm_provider: string;
}

export interface DemoState {
  enabled: boolean;
  groups: DemoGroup[];
  show: DemoResult | null;
  whatsapp_ready: boolean;
}

export interface WhatsAppStatus {
  configured: boolean;
  numbers: string[];
  accepted?: number;
  error?: string;
}

const KEY = ["demo-show"] as const;

export const useDemoShow = () => useQuery({ queryKey: KEY, queryFn: () => apiClient.get<DemoState>("/admin/demo-show/") });

/** Starting or ending changes the stock, the agents' log and the counters everywhere. */
function useDemoChange<V>(mutationFn: (variables: V) => Promise<DemoState>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (state) => {
      client.setQueryData(KEY, state);
      return client.invalidateQueries({ predicate: (query) => query.queryKey[0] !== KEY[0] });
    },
  });
}
export const useStartDemo = () => useDemoChange((group: BloodGroup) => apiClient.post<DemoState>("/admin/demo-show/", { blood_group: group }));
export const useEndDemo = () => useDemoChange((_: void) => apiClient.delete<DemoState>("/admin/demo-show/"));
export const useDemoWhatsApp = () =>
  useMutation({ mutationFn: (lang: string) => apiClient.post<WhatsAppStatus>(`/admin/demo-show/whatsapp/?lang=${lang}`) });

export const useWhatsAppStatus = () => useQuery({ queryKey: ["admin", "whatsapp"], queryFn: () => apiClient.get<WhatsAppStatus>("/admin/whatsapp/") });
export const useTestWhatsApp = () => useMutation({ mutationFn: () => apiClient.post<WhatsAppStatus>("/admin/whatsapp/") });

/** WhatsApp's own share link: opens the app with the text written; the user picks the chat. Free, no setup. */
export const whatsappShareUrl = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;
