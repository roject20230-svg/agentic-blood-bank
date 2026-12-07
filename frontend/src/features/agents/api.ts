/** Agents API (S-57). Staff and admins only on the server. */
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api";
import type { AgentRun } from "./types";

export const agentsApi = {
  runs: () => apiClient.get<AgentRun[]>("/agents/runs/"),
};

export const useAgentRuns = () => useQuery({ queryKey: ["agents", "runs"], queryFn: agentsApi.runs });
