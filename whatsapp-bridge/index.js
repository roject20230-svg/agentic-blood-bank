/** Start: `npm start`. Keep this window open while WhatsApp should work. See README.md. */
import { existsSync } from "node:fs";
import QRCode from "qrcode";
import { createBridge } from "./bridge.js";
import { connect, forgetSession, hasSession } from "./whatsapp.js";

if (existsSync(".env")) process.loadEnvFile(".env");
const { API_URL, WHATSAPP_LINK_TOKEN } = process.env;
if (!API_URL || !WHATSAPP_LINK_TOKEN) {
  console.error("Fill in API_URL and WHATSAPP_LINK_TOKEN in the .env file first (see README.md).");
  process.exit(1);
}

async function post(body) {
  const response = await fetch(`${API_URL.replace(/\/$/, "")}/whatsapp-link/sync/`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Link-Token": WHATSAPP_LINK_TOKEN },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  if (response.status === 401 || response.status === 403) throw new Error("The token is not the same as WHATSAPP_LINK_TOKEN on Vercel.");
  if (!response.ok) throw new Error(`The website answered ${response.status}.`);
  return response.json();
}

const { start, sync } = createBridge({ connect, forgetSession, hasSession, post, toQrImage: (qr) => QRCode.toDataURL(qr, { margin: 2, width: 320 }) });
console.log("Started. Open the website: Admin > WhatsApp. Keep this window open.");
await start();
for (;;) {
  let seconds = 10;
  try {
    seconds = await sync();
  } catch (failure) {
    console.error(failure.message);
  }
  await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
}
