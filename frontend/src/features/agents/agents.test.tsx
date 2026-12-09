// @vitest-environment jsdom
/** Screen tests: AI agents decision log (S-57). */
import { cleanup, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { mockApi, renderPage } from "@/test/render";
import { AgentsPage } from "./components/AgentsPage";
import type { AgentRun } from "./types";

afterEach(cleanup);

const run: AgentRun = {
  id: 1,
  run_date: "2026-12-08",
  created_at: "2026-12-08T04:10:00Z",
  source: "github_actions",
  llm_provider: "groq",
  llm_model: "llama",
  report: { en: "A+ lasts 3 days.", ar: "فصيلة A+ تكفي ٣ أيام." },
  facts: {},
  decisions: [
    {
      id: 7,
      agent: "donor_outreach",
      action: "propose_outreach",
      level: "high",
      blood_group: "A+",
      reason: { en: "A+: 45 free units ≈ 3.8 days of use.", ar: "فصيلة A+: ٤٥ وحدة متاحة تكفي نحو ٣٫٨ يوم." },
      data: {},
      campaign_id: 3,
      campaign_status: "draft",
    },
  ],
};

describe("S-57 AI agents", () => {
  it("shows the briefing, who wrote it and each decision with its reason", async () => {
    mockApi({ "GET /agents/runs/": () => [run] });
    renderPage(<AgentsPage />, { path: "/en/dashboard/staff/agents" });
    expect(await screen.findByText("A+ lasts 3 days.")).toBeTruthy();
    expect(screen.getByText(/Groq LLM/)).toBeTruthy();
    expect(screen.getByText("A+: 45 free units ≈ 3.8 days of use.")).toBeTruthy();
    expect(screen.getByText(/Proposed outreach · Review/)).toBeTruthy();
  });

  it("is translated in Arabic and says when the agents have not run", async () => {
    mockApi({ "GET /agents/runs/": () => [] });
    renderPage(<AgentsPage />, { path: "/ar/dashboard/staff/agents" });
    expect(await screen.findByText("لم يعمل الوكلاء بعد. يعملون كل صباح بعد حساب التوقعات.")).toBeTruthy();
  });
});

// The website assistant (FR-61) is tested in src/features/assistant/assistant.test.tsx.
