# AI · الذكاء الاصطناعي

| Folder | What goes here |
|---|---|
| `notebooks/` | EDA and experiments (Jupyter). Clear the outputs before you commit. |
| `data/` | The **synthetic** data generator (`synthetic_demand.py`: daily demand with Egyptian seasonality) and small sample CSVs. Real data is never stored here. |
| `forecasting/` | Demand forecast per blood group, 7 and 30 days ahead (AI-01..05). `compare.py` backtests the moving-average baseline, XGBoost and Prophet on synthetic data (results in `RESULTS.md`; Prophet won). `daily.py` runs in GitHub Actions and stores the forecasts through the API. |
| `agents/` | The daily AI agents (LangGraph): a **Coordinator** graph runs **Inventory watch** → **Donor outreach** → **Reports** every morning after the forecast (see below). |

## Rules
- Data comes from Kaggle (synthetic) plus our generator, which adds Egypt seasonality: Ramadan, Eid, summer and weekdays.
- The LLM is called only through `llm.py` (one place). That way we can switch between Groq, Gemini and Ollama with the `LLM_PROVIDER` env var.
- Agents **suggest**; staff **approve**. Every agent decision is logged (FR-60).

## Run the forecast comparison
```bash
pip install -r ai/requirements.txt
python -m ai.forecasting.compare      # from the repository root; rewrites RESULTS.md and choice.json
```

## The AI agents (FR-33, FR-34, FR-35, FR-60, FR-61)

From the team's list of 26 agent ideas we built the ones that fit **one centre** and **zero cost**,
and left the rest as features that already exist in the system or as future work.

| Agent | Where | What it does |
|---|---|---|
| Coordinator | `agents/graph.py` | LangGraph state graph: context → inventory watch → donor outreach → reports. |
| Inventory watch (stock, shortage, expiry) | `agents/watch.py` | Turns stock into **days of cover** with the forecast, predicts the shortage date, finds units that will expire unused. |
| Donor outreach (matching, emergency, campaigns) | `agents/outreach.py` | Proposes outreach for groups at risk, with the reason in English and Arabic. Drafts only. |
| Reports (daily briefing, analysis) | `agents/report.py` | Facts by code; the LLM writes a short bilingual briefing (template when no LLM). |
| Website assistant (chatbot, availability, compatibility, eligibility) | `backend/apps/ai_agents/assistant.py` | RAG over approved answers (`knowledge/en.md`, `ar.md`) + live public data; answers in the visitor's language. |
| Demand forecasting | `forecasting/` | Prophet, already in place. |

Safety rules, enforced by the API (`backend/apps/ai_agents/agents.py`), not by the agent:
only aggregate numbers reach an LLM; the allowed actions are *propose outreach* (a draft a human
approves), *notify staff* and *note*; at most 4 proposals and 3 notices per run; no new campaign
for a group contacted in the last 3 days. Every decision is stored (`AgentRun`, `AgentDecision`)
and shown on the staff screen **AI agents** (S-57).

```bash
python manage.py run_agents          # run the agents on your laptop (from backend/)
python -m ai.agents.run              # GitHub Actions: API_URL + JOBS_TOKEN (+ GROQ_API_KEY)
```
