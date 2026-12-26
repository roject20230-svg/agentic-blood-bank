# WhatsApp on the free test number

> There is a second way: link any number by QR code from **Admin → WhatsApp**
> (`whatsapp-bridge/README.md`). It is easier but not official, and the number may be banned.

**What is free.** Meta (WhatsApp Cloud API) gives every developer a *test number*. It can send
to at most **5 phones** that you verify in the dashboard, with no payment card. That is enough
to show a real WhatsApp message in the discussion.

**What is not free.** Messages a blood bank starts to real donors are charged per message
(official price list: https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing).
So the code sends WhatsApp **only to the team's own phones** and never to donors.

## Setup (once, by a team member with a Facebook account)

1. https://developers.facebook.com → **My Apps → Create app** → add the **WhatsApp** product.
2. **WhatsApp → API Setup**: note the *Phone number ID* of the test number, and add the team's
   phones under **To → Manage phone number list** (each phone confirms a code).
3. Token: the one on that page expires in about a day. For the discussion, create a permanent one:
   Business settings → **System users** → generate a token with `whatsapp_business_messaging`.
4. Vercel → project **agentic-blood-bank-api** → Settings → Environment Variables (Production):

   | Name | Value |
   |---|---|
   | `WHATSAPP_TOKEN` | the token |
   | `WHATSAPP_PHONE_NUMBER_ID` | the Phone number ID (not the phone number itself) |
   | `WHATSAPP_TEST_NUMBERS` | the team's phones, e.g. `201012345678,201112345678` |

5. Redeploy the API, then log in as admin → **Settings → WhatsApp → Send a test**.

**Our own text** (the donor alert in *Live demo*) is only delivered within 24 hours after that
phone wrote to the test number. On the day of the discussion, send "hi" to the test number first.

Without any setup, *Live demo* still has **Open in WhatsApp**: it opens WhatsApp with the alert
already written, and you choose who to send it to.
