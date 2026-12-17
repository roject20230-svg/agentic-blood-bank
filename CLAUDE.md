# Instructions for AI assistants (Claude, Copilot, Gemini…)

Project: **Agentic Based Blood Bank**, a Sinai University graduation project.
Team: 5 students. Keep everything **simple, free and explained**.

## Always
- **Zero cost:** never add a paid service or a service that needs a credit card. Hosting is Vercel (website + Django API as a Python function), Neon (free Postgres + pgvector) and GitHub Actions cron; see `docs/hosting.md`. Live: https://agentic-blood-bank.vercel.app, API docs https://agentic-blood-bank-api.vercel.app/api/docs/. The live site is a demo (`DEMO_MODE=True`, synthetic data only). The LLM is Groq/Gemini on their free tiers.
- **Bilingual:** every user-facing screen exists in English (`/en`, LTR) and Arabic (`/ar`, RTL, Modern Standard Arabic). Never mix the two languages on one screen.
- **Roles:** every API view sets `permission_classes` from `apps/accounts/permissions.py`.
- **Secrets:** read them from env vars only. Never commit `.env`, keys or real personal data.
- **AI safety:** only synthetic data goes to external LLMs. The agents decide, the API checks and acts (`apps/ai_agents/agents.py`). The agents run every hour (`.github/workflows/agents-hourly.yml`), on every stock change, when the team opens the dashboard, and on "Run now". With "AI agent autonomy" on (default, admin setting) they alert donors THEMSELVES whenever a group or component runs low (from the admin's minimum level), within hard limits: capped donors per alert, 1 message per donor per week, 3-day cooldown per group, everything logged (FR-60). Autonomy off = drafts that staff approve (FR-34).
- **Agents copy:** `backend/apps/ai_agents/cycle/` is an exact copy of `ai/agents/` (the API runs it live on events and "Run now"). Edit `ai/agents/` and copy the file over; a test fails if they differ.
- **Design:** follow Figma (https://www.figma.com/design/nwUpWIbuRQfnC4e3ZU9muw) and `frontend/src/design-system/tokens/tokens.css`. Font is Cairo, red is `#C8404B`, gold is `#D4A24A`.
- **Requirements:** reference FR-xx / UC-xx from Chapter 2 in code comments and PRs.
- **Tests:** add a pytest test for each new endpoint, and keep CI green.
- **Small PRs:** one task per branch (`be/…`, `fe/…`, `ai/…`).

## Structure
- `backend/`: Django 5.2 + DRF + SimpleJWT + drf-spectacular. Apps live in `backend/apps/`.
- `frontend/`: React + Vite + TypeScript + Tailwind v4 + TanStack Query + React Router.
- `ai/`: notebooks, synthetic data generator, forecasting (Prophet/XGBoost), agents (LangGraph).
- Daily jobs: `apps/core/jobs.py → run_daily()`. Celery runs it locally; GitHub Actions runs it in production.

## Commands
```bash
docker compose up --build                          # everything
docker compose exec backend python manage.py makemigrations
docker compose exec backend pytest -q
```
