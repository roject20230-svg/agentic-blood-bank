/** Agents API (S-57). Staff and admins only on the server. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api";
import type { AgentRun } from "./types";

export const agentsApi = {
  runs: () => apiClient.get<AgentRun[]>("/agents/runs/"),
  runNow: () => apiClient.post<AgentRun>("/agents/run/"),
  autonomy: () => apiClient.get<{ agent_auto_send: boolean; agent_auto_max_donors: number }>("/agents/autonomy/"),
};

export const useAgentRuns = () => useQuery({ queryKey: ["agents", "runs"], queryFn: agentsApi.runs, refetchInterval: 30_000 });
export const useAutonomy = () => useQuery({ queryKey: ["agents", "autonomy"], queryFn: agentsApi.autonomy });

/** "Run now": the agents look at the stock at once; the log and outreach lists refresh. */
export function useRunAgentsNow() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: agentsApi.runNow,
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ["agents"] }),
        client.invalidateQueries({ queryKey: ["staff"] }),
      ]),
  });
}
