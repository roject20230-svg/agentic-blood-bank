# Free hosting · الاستضافة المجانية

Nothing here needs a credit card. Everything runs on free tiers.

| Part | Where | Live link |
|---|---|---|
| Website (React) | Vercel project `agentic-blood-bank` (root `frontend/`) | https://agentic-blood-bank.vercel.app |
| API (Django) | Vercel project `agentic-blood-bank-api` (root `backend/`, Python serverless function) | https://agentic-blood-bank-api.vercel.app/api/ |
| API docs (Swagger) | same API | https://agentic-blood-bank-api.vercel.app/api/docs/ |
| Database | Neon Postgres + pgvector, added from the Vercel Marketplace (sets `DATABASE_URL`) | — |
| Daily jobs | GitHub Actions cron (`.github/workflows/daily-jobs.yml`) → `POST /api/jobs/run-daily/` | Actions tab |

The live site is a **demo**: `DEMO_MODE=True` and the database holds only synthetic data from `manage.py seed`.

## How the API runs on Vercel
- `backend/vercel.json` sends every request to `config/wsgi.py` (`app` = Django's WSGI application) on the `@vercel/python` runtime.
- Dependencies come from `backend/requirements.txt`. `.vercelignore` (repo root, and `backend/`) leaves out `pyproject.toml` (it only holds ruff settings; Vercel would otherwise install from it instead).
- Static files (admin, DRF) are served by WhiteNoise straight from the installed apps (`ON_VERCEL` in `config/settings/base.py`), so there is no `collectstatic` step.
- Database connections are not kept between requests on Vercel (`conn_max_age=0`).
- Production settings (`config/settings/production.py`) pass `python manage.py check --deploy` with no warnings.

## How the website runs on Vercel
`frontend/vercel.json`: Vite build to `dist/`, every unknown path rewritten to `index.html` (React Router), `Cache-Control: immutable` for the hashed files in `/assets/`, and security headers (HSTS, nosniff, frame-ancestors none, Referrer-Policy, Permissions-Policy).

## Environment variables (set with `vercel env add`, Production + Preview)
API:
- `DJANGO_DEBUG=False`
- `DJANGO_SECRET_KEY`, `FIELD_ENCRYPTION_KEY`, `JOBS_TOKEN` (secret)
- `DJANGO_ALLOWED_HOSTS=.vercel.app`
- `CORS_ALLOWED_ORIGINS` and `FRONTEND_URL`: the website URL
- `CSRF_TRUSTED_ORIGINS`: the website and API URLs
- `DEMO_MODE=True`
- `DATABASE_URL` (from Neon)
- Optional: email settings, see **Email** below. Without them, emails are written to the API log and a warning is logged at start-up.
- Optional: `GROQ_API_KEY`, `GEMINI_API_KEY`

Website: `VITE_API_URL=https://agentic-blood-bank-api.vercel.app/api`, `VITE_USE_MOCKS=false`.

**Variables the code never reads.** The Neon and AWS Marketplace integrations add many variables to the API project.
The code (checked on 19 Dec 2026 with a grep of `backend/`, `frontend/src/`, `ai/` and `.github/`) reads only
`DATABASE_URL` for the database. These are **not read anywhere** and can be removed from the Vercel API project:
`NEON_AUTH_*`, `NEON_AI_GATEWAY_*`, `NEON_DATA_API_URL`, `VITE_NEON_AUTH_URL`, every `AWS_*`, `POSTGRES_PRISMA_URL`.
Keep `DATABASE_URL`. The other `PG*` / `POSTGRES_*` variables (`POSTGRES_URL`, `PGHOST`...) are also unused by the
code, but Neon manages them, so keep them too. Removing one never breaks Django as long as `DATABASE_URL` stays.

The secret values are kept **only** in a private file on the project owner's computer, never in the repo. If `FIELD_ENCRYPTION_KEY` is lost, the stored national IDs can never be decrypted, so that file must be backed up.

## How to change the demo passwords
The five demo logins (`donor`, `staff`, `lab`, `hospital`, `admin`) use the public password `123456`
(accounts migration 0002). To give them strong passwords before the defence, without putting them in the repo:
1. Vercel → **agentic-blood-bank-api** → Settings → **Environment Variables** → add `DEMO_PASSWORDS_JSON`
   for **Production**, value: `{"admin": "...", "staff": "...", "lab": "...", "hospital": "...", "donor": "..."}`
   (you may leave out a login to keep its current password). Mark it **Sensitive**.
2. **Redeploy** the API project (Deployments → latest → Redeploy), so the function sees the new variable.
3. GitHub → **Actions** → **Migrate database** → **Run workflow** (branch `main`). The job answers
   `"demo_passwords_set": 5`. It never prints a password.
4. Share the passwords with the team privately (not in GitHub, not in a group chat that is public).

Without the variable nothing changes. To go back to `123456`, delete the variable and run
`manage.py seed --demo-users --passwords-file <private file>` or set the variable to `123456` values.
Code: `apps/accounts/demo_passwords.py` (migration 0005 and `POST /api/jobs/migrate/`).

## Email (free, no credit card)
Emails sent by the API:
- password-reset links (S-05);
- invitations to new users (S-53);
- approved donor outreach on the email channel (S-56).

All settings come from environment variables only. Pick **one** provider and set these on the API project (`vercel env add …`, Production + Preview).

| Variable | Brevo (free: 300 emails/day) | Gmail SMTP |
|---|---|---|
| `EMAIL_HOST` | `smtp-relay.brevo.com` | `smtp.gmail.com` |
| `EMAIL_PORT` | `587` | `587` |
| `EMAIL_USE_TLS` | `True` | `True` |
| `EMAIL_HOST_USER` | the **SMTP login** shown in Brevo → *SMTP & API* | the Gmail address |
| `EMAIL_HOST_PASSWORD` | a Brevo **SMTP key** (not the account password) | a 16-character **app password** (needs 2-Step Verification on the Google account) |
| `DEFAULT_FROM_EMAIL` | a sender address verified in Brevo | the same Gmail address |

Neither provider asks for a credit card. Then redeploy the API.

- **Fallback:** with no `EMAIL_HOST`, the console backend is used. Emails go to the API log, and outreach messages are marked **"logged, not sent"** in the message log (S-56).
- **Demo mode:** while `DEMO_MODE=True`, donor outreach is **always** only logged, even with a provider set. Only password resets and invitations are really sent (to the staff's own addresses).
- **WhatsApp:** no free provider is configured, so WhatsApp messages are always logged.

## Database set-up (once, from a laptop)
```bash
cd backend
vercel env pull .env.production.local --environment production   # gets DATABASE_URL (git-ignored)
# load those variables into the shell, then:
python manage.py migrate
python manage.py seed --demo-users --passwords-file <private json file>   # synthetic data only
```
Demo logins (`donor`, `staff`, `lab`, `hospital`, `admin`) get strong random passwords from that private file. They are never printed or committed.

## New migrations after a deploy
You do not need the production `DATABASE_URL` for this. When a merge to `main` adds a migration,
the **Migrate database** workflow (`.github/workflows/migrate.yml`) waits for Vercel's new
version and calls `POST /api/jobs/migrate/` with the jobs token; the API runs `migrate` itself.
It can also be started by hand from the Actions tab. Running it again changes nothing.

## Daily jobs (GitHub Actions)
Repository **variable** `API_URL=https://agentic-blood-bank-api.vercel.app/api` and **secret** `JOBS_TOKEN` (same value as on Vercel). The workflow runs every day at 06:00 Cairo time and can be started by hand from the Actions tab.

What it runs:
1. **`POST /api/jobs/run-daily/`** → `apps/core/jobs.py: run_daily()`:
   - expire old units and warn about units expiring soon;
   - propose shortage outreach (a human approves it);
   - deliver approved messages (`send_messages`);
   - record yesterday's units used per group;
   - store a **moving-average** demand forecast.
2. **`python -m ai.forecasting.daily`**, on the free Actions runner (the API function cannot install Prophet):
   - reads the demand history from `GET /api/jobs/demand-history/`;
   - fits **Prophet** (chosen by `ai/forecasting/compare.py`, see `ai/forecasting/RESULTS.md`);
   - posts 7- and 30-day forecasts with their MAE to `POST /api/jobs/forecasts/`.
   - If this step fails, the moving-average forecast from step 1 stays. The admin screen (S-51) only reads stored forecasts.

## Deploying
Production is deployed from the `main` branch. Both Vercel projects have a Root Directory
(`frontend` / `backend`), so a manual deploy runs from the **repo root** and names the project
(the root `.vercelignore` keeps `.venv`, `node_modules` and local files out of the upload):
```bash
git switch main && git pull
VERCEL_ORG_ID=<team id> VERCEL_PROJECT_ID=<api project id> vercel deploy --prod   # API
VERCEL_ORG_ID=<team id> VERCEL_PROJECT_ID=<web project id> vercel deploy --prod   # website
```
The ids are in `backend/.vercel/project.json` and `frontend/.vercel/project.json` (created by `vercel link`, git-ignored).

## Fallback
`render.yaml` is kept as a fallback: the same API can run as a free Render web service (it sleeps after 15 minutes without visits).

## AI keys (free)
- Groq: console.groq.com → **API Keys** → `GROQ_API_KEY`.
- Gemini (backup): aistudio.google.com → **Get API key** → `GEMINI_API_KEY`.
