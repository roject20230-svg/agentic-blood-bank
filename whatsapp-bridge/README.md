# WhatsApp bridge (QR code) · ربط الواتساب

Links a WhatsApp number to the site by QR code with [Baileys](https://baileys.wiki). Vercel cannot
keep a WhatsApp connection open, so this small program runs on a laptop or a server.
WhatsApp works **only while it is running**.

## Setup (once)
1. Vercel → `agentic-blood-bank-api` → Environment Variables → add `WHATSAPP_LINK_TOKEN`
   with a long random text (30+ characters), then redeploy.
2. Install Node.js 20.6 or newer (nodejs.org).
3. In this folder: copy `.env.example` to `.env` and put the same token in it.
4. `npm install`

## Every time
1. `npm start` and keep the window open.
2. Site → Admin → **WhatsApp** → **Link WhatsApp**, then scan the QR code from the phone:
   WhatsApp → Linked devices → Link a device. (Only the first time; it reconnects by itself.)

## Know before you use it
- Baileys is **not official**. It is against WhatsApp's terms and the number **may be banned**,
  especially when it writes to many people. Use a spare number, never a personal one.
  The official way is Meta's Cloud API (`docs/whatsapp.md`).
- Only donors who agreed to messages get one, at most once a week. In demo mode only the team
  gets messages: donors whose email is in `MESSAGE_TEST_EMAILS`.
- The `session/` folder gives full use of the number. Never share or commit it.
- The program asks the site every 3 to 30 seconds, which keeps the free database awake.
  Close it when you do not need it.
