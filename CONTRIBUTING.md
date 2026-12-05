# How we work · طريقة الشغل

## 1. Pick a task · اختار مهمة
Open the **GitHub Project board**, take a task from *To do*, assign yourself and move it to *In progress*.
Task codes: `BE` backend · `FE` frontend · `AI` · `UX` · `DOC` · `QA` testing · `OPS` deploy.

## 2. Make a branch · اعمل فرع
```bash
git checkout main
git pull
git checkout -b be/donors-api        # area/short-name
```
Never push directly to `main`.

## 3. Commit · احفظ شغلك
Small commits with a clear message:
```
feat(donors): add donor registration API (BE-03)
fix(frontend): RTL alignment on login (FE-05)
docs: update chapter 3 ERD
```

## 4. Pull Request · اطلب دمج
Push your branch and open a Pull Request to `main`.
- Fill in the template.
- Wait for **CI to be green** and **one teammate's review**.
- Then merge.

## Rules · قواعد ثابتة
- Secrets go in `.env`, never in code.
- Real patient data never goes into the repo or into an AI API. Use synthetic data only.
- Every screen comes in **English and Arabic (RTL)**, and it should match Figma.
- Every API endpoint checks the user's **role** (`apps/accounts/permissions.py`).
- If you're not sure about something, ask in the group before you start.
