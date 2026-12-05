# Free hosting — step by step · الاستضافة المجانية خطوة بخطوة

Nothing here needs a credit card.

## 1. Database: Neon
1. Sign up at neon.com with GitHub.
2. Create a project named `bloodbank` and pick the region closest to Egypt (Frankfurt).
3. Copy the **connection string**. It becomes `DATABASE_URL`.
4. In the SQL editor run: `CREATE EXTENSION IF NOT EXISTS vector;`

## 2. API: Render (free web service)
1. Sign up at render.com with GitHub.
2. Go to **New → Blueprint** and choose this repo. It reads `render.yaml`.
3. Fill in the environment variables it asks for:
   - `DATABASE_URL` (from Neon)
   - `DJANGO_SECRET_KEY`
   - `JOBS_TOKEN`
   - `GROQ_API_KEY`
4. You get a URL like `https://agentic-blood-bank-api.onrender.com`.

The free service sleeps after 15 minutes without visits, and the first request after that takes about 1 minute. Open the site 2 minutes before a demo.

## 3. Website: Vercel
1. Sign up at vercel.com with GitHub and import this repo.
2. Set **Root directory** to `frontend`.
3. Add the env var `VITE_API_URL` = `https://<your-render-url>/api`.

## 4. Daily jobs: GitHub Actions
In the repo go to **Settings → Secrets and variables → Actions**:
- **Variable** `API_URL` = `https://<your-render-url>/api`
- **Secret** `JOBS_TOKEN` = the same value as on Render

The workflow `.github/workflows/daily-jobs.yml` then runs every day at 06:00 Cairo time.

## 5. AI keys (free)
- Groq: console.groq.com, then **API Keys**. Put the key in `GROQ_API_KEY`.
- Gemini (backup): aistudio.google.com, then **Get API key**. Put the key in `GEMINI_API_KEY`.
