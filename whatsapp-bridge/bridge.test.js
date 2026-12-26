import assert from "node:assert/strict";
import test from "node:test";
import { createBridge } from "./bridge.js";

function setup({ session = false, answers = [] } = {}) {
  const seen = { posts: [], sent: [], forgot: 0, sockets: [] };
  const api = createBridge({
    connect: async () => {
      const socket = { onUpdate: (l) => (socket.update = l), phone: () => "201012345678", logout: async () => {}, send: async (to, text) => (to === "bad" ? "not_on_whatsapp" : (seen.sent.push([to, text]), "")) };
      seen.sockets.push(socket);
      return socket;
    },
    forgetSession: async () => void (seen.forgot += 1),
    hasSession: async () => session,
    post: async (body) => { seen.posts.push(body); const a = answers.shift() ?? {}; if (a instanceof Error) throw a; return a; },
    toQrImage: async (qr) => `data:image/png;base64,${qr}`,
    log: () => {}, sleep: async () => {}, gapMs: 0,
  });
  return { ...api, seen };
}
const tick = () => new Promise((r) => setTimeout(r, 5));

test("nothing connects until the admin presses link, then the QR is reported", async () => {
  const b = setup({ answers: [{}, { command: "link" }] });
  await b.start(); await b.sync();
  assert.equal(b.seen.sockets.length, 0);
  await b.sync();
  await b.seen.sockets[0].update({ qr: "abc" });
  await b.sync();
  assert.deepEqual([b.seen.posts[2].state, b.seen.posts[2].qr], ["qr", "data:image/png;base64,abc"]);
});

test("after the scan WhatsApp asks for a restart, then it is connected and the QR is gone", async () => {
  const b = setup({ answers: [{ command: "link" }] });
  await b.sync(); await b.seen.sockets[0].update({ qr: "abc" });
  await b.seen.sockets[0].update({ connection: "close", restart: true });
  assert.equal(b.seen.sockets.length, 2);
  await b.seen.sockets[1].update({ connection: "open" });
  assert.deepEqual([b.bridge.state, b.bridge.qr, b.bridge.phone], ["connected", "", "201012345678"]);
});

test("an unscanned QR stops; a saved session reconnects by itself; unlinking on the phone forgets it", async () => {
  const a = setup({ answers: [{ command: "link" }] });
  await a.sync(); await a.seen.sockets[0].update({ qr: "abc" }); await a.seen.sockets[0].update({ connection: "close" });
  assert.deepEqual([a.bridge.state, a.seen.sockets.length], ["ready", 1]);
  const b = setup({ session: true });
  await b.start(); await b.seen.sockets[0].update({ connection: "open" }); await b.seen.sockets[0].update({ connection: "close" });
  assert.equal(b.seen.sockets.length, 2);
  await b.seen.sockets[1].update({ connection: "close", loggedOut: true });
  assert.deepEqual([b.bridge.state, b.seen.forgot], ["ready", 1]);
});

test("messages are sent once and every result is reported, even after a network error", async () => {
  const messages = [{ id: 1, to: "2010", text: "hi" }, { id: 2, to: "bad", text: "hi" }, { id: 3, to: "", text: "me" }];
  const b = setup({ session: true, answers: [{ messages }, new Error("offline")] });
  await b.start(); await b.seen.sockets[0].update({ connection: "open" });
  await b.sync(); await tick();
  await assert.rejects(b.sync());
  await b.sync();
  assert.deepEqual(b.seen.sent, [["2010", "hi"], ["201012345678", "me"]]);
  assert.deepEqual(b.seen.posts.at(-1).results, [{ id: 1, error: "" }, { id: 2, error: "not_on_whatsapp" }, { id: 3, error: "" }]);
});

test("the admin can unlink", async () => {
  const b = setup({ session: true, answers: [{ command: "logout" }] });
  await b.start(); await b.seen.sockets[0].update({ connection: "open" }); await b.sync();
  assert.deepEqual([b.bridge.state, b.bridge.socket, b.seen.forgot], ["ready", null, 1]);
});
