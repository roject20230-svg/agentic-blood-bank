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
- Optional: `EMAIL_HOST`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD` (any free SMTP). Without them, emails such as password-reset links are written to the API log and a warning is logged at start-up.
- Optional: `GROQ_API_KEY`, `GEMINI_API_KEY`

Website: `VITE_API_URL=https://agentic-blood-bank-api.vercel.app/api`, `VITE_USE_MOCKS=false`.

The secret values are kept **only** in a private file on the project owner's computer, never in the repo. If `FIELD_ENCRYPTION_KEY` is lost, the stored national IDs can never be decrypted, so that file must be backed up.

## Database set-up (once, from a laptop)
```bash
cd backend
vercel env pull .env.production.local --environment production   # gets DATABASE_URL (git-ignored)
# load those variables into the shell, then:
python manage.py migrate
python manage.py seed --demo-users --passwords-file <private json file>   # synthetic data only
```
Demo logins (`donor`, `staff`, `lab`, `hospital`, `admin`) get strong random passwords from that private file. They are never printed or committed.

## Daily jobs (GitHub Actions)
Repository **variable** `API_URL=https://agentic-blood-bank-api.vercel.app/api` and **secret** `JOBS_TOKEN` (same value as on Vercel). The workflow runs every day at 06:00 Cairo time and can be started by hand from the Actions tab.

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
