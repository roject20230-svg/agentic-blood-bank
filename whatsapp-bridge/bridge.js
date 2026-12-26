/**
 * The bridge between the blood bank API and WhatsApp. It only makes OUTGOING calls:
 * every few seconds it tells the API its state (and the QR code), and receives what to do
 * (link, log out, messages to send). So it runs on any laptop, with no public address.
 *
 * `connect` opens a WhatsApp socket and `post` calls the API; both are passed in, so the
 * tests run without WhatsApp.
 */
export const SEND_GAP_MS = 5000; // one message every 5 seconds: WhatsApp limits fast senders
const RECONNECT_MS = 4000;

export function createBridge({ connect, forgetSession, hasSession, post, toQrImage, log = console.log, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), gapMs = SEND_GAP_MS }) {
  const bridge = { state: "ready", qr: "", phone: "", results: [], socket: null, sending: false };

  async function open() {
    if (bridge.socket) return;
    bridge.state = "connecting";
    const socket = await connect();
    bridge.socket = socket;
    socket.onUpdate(async ({ connection, qr, loggedOut, restart }) => {
      if (bridge.socket !== socket) return; // an old socket
      if (qr) {
        bridge.qr = await toQrImage(qr);
        bridge.state = "qr";
        log("QR code ready: scan it on the admin page (Admin > WhatsApp).");
      }
      if (connection === "open") {
        Object.assign(bridge, { state: "connected", qr: "", phone: socket.phone() });
        log("WhatsApp is linked.");
      }
      if (connection === "close") {
        const wasWaitingForScan = bridge.state === "qr" && !restart;
        Object.assign(bridge, { socket: null, qr: "", phone: "", state: "ready" });
        if (loggedOut) {
          await forgetSession();
          log("WhatsApp was unlinked.");
        } else if (wasWaitingForScan) {
          log("Nobody scanned the QR code. Press the link button again.");
        } else {
          bridge.state = "connecting";
          await sleep(restart ? 0 : RECONNECT_MS);
          await open();
        }
      }
    });
  }

  async function logout() {
    const socket = bridge.socket;
    Object.assign(bridge, { socket: null, qr: "", phone: "", state: "ready" });
    if (socket) await socket.logout().catch(() => undefined);
    await forgetSession();
    log("WhatsApp was unlinked.");
  }

  async function send(messages) {
    bridge.sending = true;
    try {
      for (const [index, message] of messages.entries()) {
        if (index) await sleep(gapMs);
        let error = "";
        try {
          if (!bridge.socket || bridge.state !== "connected") error = "not_connected";
          else error = await bridge.socket.send(message.to || bridge.phone, message.text);
        } catch (failure) {
          error = failure?.name || "send_failed";
        }
        log(error ? `Message ${message.id} failed: ${error}` : `Message ${message.id} sent.`);
        bridge.results.push({ id: message.id, error });
      }
    } finally {
      bridge.sending = false;
    }
  }

  /** One round with the API. Returns how many seconds to wait before the next one. */
  async function sync() {
    const results = bridge.results.splice(0);
    let answer;
    try {
      answer = await post({ state: bridge.state, qr: bridge.qr, phone: bridge.phone, busy: bridge.sending, results });
    } catch (failure) {
      bridge.results.unshift(...results); // report them next time
      throw failure;
    }
    if (answer.command === "link") await open();
    if (answer.command === "logout") await logout();
    if (answer.messages?.length) void send(answer.messages);
    return answer.poll_seconds ?? 30;
  }

  async function start() {
    if (await hasSession()) await open(); // linked before: reconnect without a new QR code
  }

  return { bridge, start, sync, send };
}
