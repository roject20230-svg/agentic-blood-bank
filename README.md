# 🩸 Agentic Based Blood Bank · بنك الدم الذكي

> Sinai University — Faculty of Computers & Information — Graduation Project 2026/2027
> Supervisor: Dr. Mohammed Al-Talbani

A web system for **one blood bank centre and its official mobile units**.
- It connects donors, the lab, the stock and hospital requests.
- An **AI agent** predicts shortages and prepares donor outreach.
- A human approves every important decision.

نظام ويب لمركز بنك دم واحد وعرباته المتنقلة الرسمية:
- بيربط المتبرعين والمعمل والمخزون وطلبات المستشفيات.
- فيه **وكيل ذكاء اصطناعي** بيتوقع النقص ويجهّز التواصل مع المتبرعين.
- الإنسان هو اللي بيوافق على كل قرار مهم.

---

## 📁 Repository structure · هيكل المشروع

```
agentic-blood-bank/
├── backend/        Django + DRF API (auth, donors, inventory, requests, notifications, AI jobs)
├── frontend/       React + Vite + TypeScript + Tailwind — /en and /ar (RTL)
├── ai/             notebooks, data generator, forecasting models, agents (LangGraph)
├── docs/           chapters, diagrams, Figma links, decisions
├── .github/        CI, daily scheduled jobs, issue & PR templates
├── docker-compose.yml
└── .env.example    copy to .env — never commit real secrets
```

## 🚀 Run it locally (one command) · التشغيل على جهازك

Requirements: **Docker Desktop** + **Git**.

```bash
git clone https://github.com/roject20230-svg/agentic-blood-bank.git
cd agentic-blood-bank
cp .env.example .env          # Windows: copy .env.example .env
docker compose up --build
```

| Service | URL |
|---|---|
| Website (React) | http://localhost:5173 |
| API | http://localhost:8000/api/ |
| API docs (Swagger) | http://localhost:8000/api/docs/ |
| Django admin | http://localhost:8000/admin/ |
| Health check | http://localhost:8000/api/health/ |

On start the backend runs `python manage.py seed`: synthetic demo data (centre, 10 official vans with
this week's visits, hospitals, stock, 250 fake donors, demo urgent request `UR-<year>-00042`).
Demo logins (development only): `donor`, `staff`, `lab`, `hospital`, `admin` with password `Demo-2026-pass`.

Create your own admin user:
```bash
docker compose exec backend python manage.py createsuperuser
```

Tests:
```bash
docker compose exec backend pytest -q        # backend (pytest)
cd frontend && npm test                      # frontend unit tests (Vitest)
```

Frontend without a backend: set `VITE_USE_MOCKS=true` in `.env` to use the in-browser mock API.

## 💸 Zero-cost hosting · استضافة مجانية بالكامل

| Part | Free service |
|---|---|
| Website | Vercel (free) → https://agentic-blood-bank.vercel.app |
| API | Vercel Python function (free) → https://agentic-blood-bank-api.vercel.app/api/docs/ |
| Database (PostgreSQL + pgvector) | Neon (free, via the Vercel Marketplace) |
| Daily jobs (forecast, expiry alerts, agents) | GitHub Actions cron → `POST /api/jobs/run-daily/` |
| LLM | Groq free tier (main) · Gemini free tier (backup) |
| Forecasting | Prophet / XGBoost / scikit-learn (open source, runs on our server) |
| WhatsApp | Meta Cloud API test number (up to 5 numbers) |

Details: `docs/hosting.md`.

## 👥 How we work · طريقة الشغل

- Pick a task from the **GitHub Project board**. Tasks have codes: `FE-`, `BE-`, `AI-`, `UX-`, `DOC-`, `QA-`, `OPS-`.
- Make a branch, e.g. `be/donors-api`, then open a **Pull Request**. Someone reviews it, then merge.
- Full rules are in [`CONTRIBUTING.md`](CONTRIBUTING.md).

## 🔐 Security · الأمان

- Secrets live in `.env` locally and in **GitHub Secrets / Vercel** settings. Never put them in code.
- Real patient data **never** goes to an external AI API. We use only synthetic data.
- See [`SECURITY.md`](SECURITY.md).

## 🎨 Design

- Figma (UX + UI, EN + AR): https://www.figma.com/design/nwUpWIbuRQfnC4e3ZU9muw
- Design tokens: `frontend/src/design-system/tokens/tokens.css` (Cairo font, blood red `#C8404B`, gold `#D4A24A`).

## 🧑‍🤝‍🧑 Team

Mahmoud Magdy Elside · Mahmoud Ezzat Bassiouni Said · Ahmed Adel Wahby · Abdelfattah Ibrahim · Ahmed Tarek Mohammed Hegazi
