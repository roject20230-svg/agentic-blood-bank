# AI · الذكاء الاصطناعي

| Folder | What goes here |
|---|---|
| `notebooks/` | EDA and experiments (Jupyter). Clear the outputs before you commit. |
| `data/` | The **synthetic** data generator and small sample CSVs. Real data is never stored here. |
| `forecasting/` | Demand forecast per blood group, 7 and 30 days ahead: a baseline, then Prophet and XGBoost, compared (AI-01..05). |
| `agents/` | LangGraph agents: Coordinator, Forecasting, Inventory watch, Donor outreach, Assistant (RAG). |

## Rules
- Data comes from Kaggle (synthetic) plus our generator, which adds Egypt seasonality: Ramadan, Eid, summer and weekdays.
- The LLM is called only through `llm.py` (one place). That way we can switch between Groq, Gemini and Ollama with the `LLM_PROVIDER` env var.
- Agents **suggest**; staff **approve**. Every agent decision is logged (FR-60).
