/** The real WhatsApp socket (Baileys, https://baileys.wiki): the same as "Linked devices" on the phone. */
import { access, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import makeWASocket, { DisconnectReason, jidNormalizedUser, useMultiFileAuthState } from "baileys";

const SESSION = fileURLToPath(new URL("./session", import.meta.url)); // secret: whoever has it can use the number
const silent = { level: "silent", trace() {}, debug() {}, info() {}, warn() {}, error() {}, fatal() {}, child: () => silent };

export const hasSession = () => access(`${SESSION}/creds.json`).then(() => true, () => false);
export const forgetSession = () => rm(SESSION, { recursive: true, force: true });

export async function connect() {
  const { state, saveCreds } = await useMultiFileAuthState(SESSION);
  const sock = makeWASocket({ auth: state, logger: silent, markOnlineOnConnect: false, syncFullHistory: false });
  sock.ev.on("creds.update", saveCreds);
  return {
    phone: () => jidNormalizedUser(sock.user?.id).split("@")[0],
    logout: () => sock.logout(),
    onUpdate: (listener) =>
      sock.ev.on("connection.update", ({ connection, qr, lastDisconnect }) => {
        const code = lastDisconnect?.error?.output?.statusCode;
        void listener({ connection, qr, loggedOut: code === DisconnectReason.loggedOut, restart: code === DisconnectReason.restartRequired });
      }),
    /** Returns "" when WhatsApp took the message, else a short error code. */
    async send(phone, text) {
      const [found] = (await sock.onWhatsApp(phone)) ?? [];
      if (!found?.exists) return "not_on_whatsapp";
      await sock.sendMessage(found.jid, { text });
      return "";
    },
  };
}
