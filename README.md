# 🩸 Agentic Based Blood Bank · بنك الدم الذكي

> Sinai University — Faculty of Computers & Information — Graduation Project 2026/2027
> Supervisor: Dr. Mohammed Al-Talbani

A web system for **one blood bank centre and its official mobile units**.
- It connects donors, the lab, the stock and hospital requests.
- An **AI agent** predicts shortages and prepares donor outreach.
- A human approves every important decision.

نظام ويب لمركز بنك دم واحد وعرباته المتنقلة الرسمية:
- يربط المتبرعين والمختبر والمخزون وطلبات المستشفيات.
- يتضمن **وكيل ذكاء اصطناعي** يتوقع النقص ويُعِدّ التواصل مع المتبرعين.
- يعتمد الإنسان كل قرار مهم قبل تنفيذه.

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
Demo logins (local and live demo): `donor`, `staff`, `lab`, `hospital`, `admin` with password `123456`.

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
| WhatsApp by QR code (optional) | `whatsapp-bridge/` on a laptop or server (Baileys) |
| Daily jobs (forecast, expiry alerts, agents) | GitHub Actions cron → `POST /api/jobs/run-daily/` |
| LLM | Groq free tier (main) · Gemini free tier (backup) |
| Forecasting | Prophet (chosen over XGBoost on synthetic data), fitted daily in GitHub Actions; moving-average fallback in the API |
| Email | Brevo free or Gmail SMTP (env vars only); without them emails go to the log |
| WhatsApp | donors: logged, never sent (demo). Team phones only: Meta's free test number, `docs/whatsapp.md` |

Details: `docs/hosting.md`.

## 🖥️ Screens and roles · الشاشات والأدوار

Every screen exists in English (`/en`, LTR) and Arabic (`/ar`, RTL, Modern Standard Arabic).
Each role sees only its own data: another hospital's request or another donor's certificate answers *not found*.

| Role | Login (demo) | Screens |
|---|---|---|
| Public (no login) | — | S-01 home · S-02 can I donate? · S-03 become a donor · S-06 where to donate (map) · S-07 verify a van · S-08/S-09 urgent request + status · S-04d request a team account |
| Donor | `donor` | S-10 home (eligibility, next date, nearest verified places, "your group is needed") · S-11 donation history + certificate · S-12 messages & consent |
| Hospital requester | `hospital` | S-20 my requests · S-21 new request · S-22 request detail (timeline, cancel) · S-23 confirm or reject urgent requests naming the hospital |
| Blood bank staff | `staff` | S-30 today · S-31 donors · S-32 record donation · S-33 unit label · S-34 inventory · S-35 requests · S-36 urgent requests · S-37 mobile units · S-38 outreach approval |
| Lab technician | `lab` | S-40 screening queue · S-41 record results (pass releases to stock, discard needs a reason) · recent results |
| Admin | `admin` | S-50 overview · S-51 demand forecasts · S-52 monthly report (CSV, print/PDF) · S-53 users & roles, verify donors · S-58 team access requests (phone check with the workplace, then approve) · S-54 settings · S-55 audit log · S-56 message log · S-62 live demo of the agents (demo site only), plus the staff and lab screens |
| Everyone logged in | | S-60 notifications · S-61 profile · quick tour (account menu) |

**Login tabs (FR-02):** the login page has three tabs, and each account works only on its own tab (any other tab gives the same "incorrect username or password" message):
- **Donor** (`/login`): `donor`.
- **Medical team** (`/staff/login`): `staff`, `lab`, `admin`.
- **Hospital** (`/hospital/login`): `hospital`.

**Team accounts (FR-02b):** nobody signs up for a team account. A person sends a request (S-04d, `/team/request-access`); an admin calls the workplace on its **official** number stored in the system (never the number the person typed), records who confirmed it, checks a doctor's licence on the Egyptian Medical Syndicate site, then approves (S-58). Approval creates the account and emails a one-time link to choose a password. Set `ACCESS_REQUEST_FOUR_EYES=True` to require a second admin to approve.

**Two-step login (FR-01b):** every real team account (staff, lab, admin, hospital) types a 6-digit code from a free authenticator app (Google/Microsoft Authenticator) after the password; the first login shows a QR code to set it up. Codes change every 30 s and work once. An admin can reset a lost phone (S-53). Donors and the team's five demo logins skip it. `TEAM_MFA_REQUIRED=False` turns it off for local development.

**Demo logins:**
- **Local and live demo:** the five usernames above with the password `123456` (set by migration `accounts/0002`; synthetic data only).

Safety rules visible in the screens:
- The AI agent and the rules only **propose**: a person approves every donor alert.
- Urgent requests alert donors only after the named hospital confirms them.
- Only verified donors are ever contacted.

## 👥 How we work · طريقة العمل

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
