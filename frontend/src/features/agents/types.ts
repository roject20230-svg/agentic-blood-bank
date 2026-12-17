/** Shapes of GET /api/agents/runs/ (apps/ai_agents/serializers.py). */
import type { BloodGroup } from "@/design-system";
import type { Localized } from "@/i18n";

export type AgentName = "inventory_watch" | "donor_outreach" | "reports";
export type AgentAction = "propose_outreach" | "notify_staff" | "note" | "auto_sent";
export type RiskLevel = "critical" | "high" | "medium" | "ok";
export type LlmProvider = "groq" | "gemini" | "ollama" | "template";

export interface AgentDecision {
  id: number;
  agent: AgentName;
  action: AgentAction;
  level: RiskLevel;
  blood_group: BloodGroup | "";
  reason: Localized;
  data: Record<string, unknown>;
  campaign_id: number | null;
  campaign_status: "draft" | "approved" | "rejected" | null;
  campaign_auto_sent?: boolean;
}

export interface AgentRun {
  id: number;
  run_date: string;
  created_at: string;
  source: "github_actions" | "local" | "event" | "manual" | "schedule";
  /** What woke the agents (live runs). */
  trigger?: string;
  llm_provider: LlmProvider | string;
  llm_model: string;
  report: Localized;
  facts: Record<string, unknown>;
  decisions: AgentDecision[];
}
