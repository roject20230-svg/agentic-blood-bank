# Security · الأمان

## Built in from day one
- **Secrets** only in environment variables (`.env`, GitHub Secrets, Render/Vercel settings). `.env` is git-ignored.
- **Passwords**: at least 10 characters, plus Django's validators.
- **Login**: JWT access tokens expire after 30 minutes. Refresh tokens rotate and are blacklisted after use.
- **Roles**: every endpoint checks the role (admin, staff, lab, requester, donor). Default is *login required*.
- **Rate limiting** on the API: 60/min for anonymous users and 300/min for logged-in users.
- **Production**: HTTPS only, secure cookies, HSTS, no-sniff and frame-deny headers.
- **Daily jobs endpoint** is protected by a shared secret and compared in constant time.
- **Docker** runs as a non-root user.
- **Dependabot** checks dependencies every month. CI runs lint, migration checks and tests on every PR.

## Data rules
- Real patient data never goes to an external AI API. We use only synthetic or demo data.
- National IDs are stored encrypted and never shown in lists.
- Every important change is written to the audit log (`core.AuditLog`).
- We follow Egypt's Personal Data Protection Law No. 151 of 2020.

## Reporting a problem
Open a private message to the team lead. Do not post secrets or personal data in public issues.
