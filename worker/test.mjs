// Chạy với `wrangler dev` cục bộ, KV cục bộ có SECRET_KEY = TEST_KEY.
import assert from "node:assert/strict";

const BASE = "http://127.0.0.1:8787";
const ROOM = crypto.randomUUID();
const OTHER = crypto.randomUUID();
const key = "test-key"; // khoá thử, chỉ có trong KV cục bộ
const b64 = (s) => Buffer.from(s).toString("base64url");
const next = (k = key, room = ROOM) =>
  fetch(`${BASE}/_remote/next?phong=${room}`, { method: "POST", headers: { "x-api-key": k } });
const open = (k) =>
  new Promise((resolve, reject) => {
    const ws = new WebSocket(`${BASE.replace("http", "ws")}/_remote/ws?phong=${ROOM}`, ["remote", b64(k)]);
    ws.onopen = () => resolve(ws);
    ws.onerror = () => reject(new Error("ws rejected"));
  });
const message = (ws) => new Promise((r) => (ws.onmessage = (e) => r(e.data)));

assert.equal((await next("sai")).status, 401);
await assert.rejects(open("sai"));
assert.equal((await (await next()).json()).listeners, 0);

const ws = await open(key);
let got = message(ws);
ws.send("ping");
assert.equal(await got, "pong");
got = message(ws);
const start = performance.now();
assert.equal((await (await next()).json()).listeners, 1);
assert.equal(await got, "next");
console.log(`OK, lệnh tới sau ${Math.round(performance.now() - start)}ms (cục bộ)`);
assert.equal((await (await next(key, OTHER)).json()).listeners, 0); // phòng khác không nghe thấy
ws.close();

// Cách mở tab mới: lưu link rồi đọc lại.
const call = (path, init = {}) =>
  fetch(`${BASE}${path}${path.includes("?") ? "" : `?phong=${ROOM}`}`, { ...init, headers: { "x-api-key": key, ...init.headers } });
const pos = (next) => call("/_remote/pos", { method: "POST", body: JSON.stringify({ next }) });
const read = async () => (await (await call("/_remote/open")).json()).url;
assert.equal((await pos("https://vi.du/truyen/a/chuong/2")).status, 204);
assert.equal(await read(), "https://vi.du/truyen/a/chuong/2");
await pos("javascript:alert(1)"); // link lạ bị bỏ
assert.equal(await read(), null);
assert.equal((await fetch(`${BASE}/_remote/open?phong=${ROOM}`)).status, 401);
// Phòng tách nhau; thiếu mã phòng bị từ chối.
assert.equal((await (await call(`/_remote/open?phong=${OTHER}`)).json()).url, null);
assert.equal((await call("/_remote/open?phong=")).status, 400);
console.log("OK, lưu/đọc link chương tiếp");
