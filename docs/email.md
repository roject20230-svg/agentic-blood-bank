# Email delivery (free)

The API sends email for: password reset (S-05), team account invitations (FR-02b),
the welcome email to new donors, and donor outreach (FR-37: WhatsApp falls back to email).
With no provider configured, every email is only written to the log.

## Brevo (free: 300 emails/day, no credit card)

1. Sign up at https://www.brevo.com with the project's Gmail address and confirm it.
2. **Senders, Domains & Dedicated IPs → Senders → Add a sender**: the same Gmail address. Confirm the code Brevo emails you.
3. **SMTP & API → SMTP → Generate a new SMTP key**. Copy the key and the "Login" shown on that page.
4. Vercel → project **agentic-blood-bank-api** → Settings → Environment Variables (Production), add:

   | Name | Value |
   |---|---|
   | `EMAIL_HOST` | `smtp-relay.brevo.com` |
   | `EMAIL_PORT` | `587` |
   | `EMAIL_HOST_USER` | the SMTP **Login** from step 3 (looks like `xxxx@smtp-brevo.com`) |
   | `EMAIL_HOST_PASSWORD` | the SMTP **key** from step 3 |
   | `DEFAULT_FROM_EMAIL` | `Blood Bank <the Gmail address from step 2>` |

5. Redeploy the API (Deployments → ⋯ → Redeploy).
6. Log in as admin → **Settings → Email delivery → Send me a test email**.

Gmail SMTP works too (`smtp.gmail.com`, an *App password* from the Google account's 2-step settings),
but Brevo is easier to watch (it shows every sent email).

## What is sent in demo mode

`DEMO_MODE=True` on the live site: messages to the **synthetic donors** are logged, never sent
(their addresses are fake). Account emails (reset, invitations, welcome) are sent normally.
