import assert from "node:assert/strict";
import worker, { _test } from "./src/index.js";

const PAGE = "https://alex-shorts.github.io";
const env = {
  FAMILY_KITCHEN_WEBHOOK_URL: "https://hook.example.test/webhook/abc",
  FAMILY_KITCHEN_WEBHOOK_SECRET: "unit-test-secret-value",
};

const forwarded = [];
let upstream = () => new Response('{"ok":true}', { status: 200 });
globalThis.fetch = async (url, init) => {
  forwarded.push({ url, init, body: JSON.parse(init.body) });
  return upstream();
};

let ipCounter = 0;
function call({ origin = PAGE, method = "POST", path = "/import", body, raw, type = "application/json", ip, envArg = env } = {}) {
  const headers = {};
  if (origin !== null) headers.origin = origin;
  if (type) headers["content-type"] = type;
  headers["cf-connecting-ip"] = ip || `10.9.0.${++ipCounter}`;
  return worker.fetch(new Request(`https://family-kitchen-doorbell.test${path}`, {
    method,
    headers,
    body: method === "POST" || method === "PUT" ? (raw !== undefined ? raw : JSON.stringify(body ?? {})) : undefined,
  }), envArg);
}

let passed = 0;
async function t(name, fn) {
  await fn();
  passed++;
  console.log("ok  -", name);
}

await t("OPTIONS preflight from the site page", async () => {
  const res = await call({ method: "OPTIONS" });
  assert.equal(res.status, 204);
  assert.equal(res.headers.get("access-control-allow-origin"), PAGE);
  assert.match(res.headers.get("access-control-allow-methods"), /POST/);
});

await t("OPTIONS preflight from localhost", async () => {
  const res = await call({ method: "OPTIONS", origin: "http://localhost:8000" });
  assert.equal(res.status, 204);
  assert.equal(res.headers.get("access-control-allow-origin"), "http://localhost:8000");
});

await t("OPTIONS preflight from a foreign origin is refused", async () => {
  const res = await call({ method: "OPTIONS", origin: "https://evil.example" });
  assert.equal(res.status, 403);
  assert.equal(res.headers.get("access-control-allow-origin"), null);
});

await t("POST from a foreign origin is refused and not forwarded", async () => {
  const before = forwarded.length;
  const res = await call({ origin: "https://evil.example", body: { url: "https://example.com/recipe" } });
  assert.equal(res.status, 403);
  assert.equal(forwarded.length, before);
});

await t("POST with no Origin is refused", async () => {
  const res = await call({ origin: null, body: { url: "https://example.com/recipe" } });
  assert.equal(res.status, 403);
});

await t("lookalike origin is refused", async () => {
  const res = await call({ origin: "https://alex-shorts.github.io.evil.example", body: { url: "https://example.com/recipe" } });
  assert.equal(res.status, 403);
});

await t("GET is 405", async () => {
  const res = await call({ method: "GET" });
  assert.equal(res.status, 405);
});

await t("unknown path is 404", async () => {
  const res = await call({ path: "/other", body: { url: "https://example.com/recipe" } });
  assert.equal(res.status, 404);
});

await t("non-JSON content type is 415", async () => {
  const res = await call({ type: "text/plain", raw: "url=https://example.com" });
  assert.equal(res.status, 415);
});

await t("malformed JSON is 400", async () => {
  const res = await call({ raw: "{nope" });
  assert.equal(res.status, 400);
});

await t("array body is 400", async () => {
  const res = await call({ raw: "[]" });
  assert.equal(res.status, 400);
});

for (const bad of [
  undefined, "", "   ", 42,
  "ftp://example.com/recipe",
  "file:///etc/passwd",
  "javascript:alert(1)",
  "http://localhost/recipe",
  "http://localhost:3000/recipe",
  "http://foo.localhost/recipe",
  "http://127.0.0.1/recipe",
  "http://127.1/recipe",
  "http://0.0.0.0/",
  "http://10.1.2.3/recipe",
  "http://172.16.0.1/recipe",
  "http://172.31.255.1/recipe",
  "http://192.168.1.1/recipe",
  "http://169.254.169.254/latest/meta-data/",
  "http://100.64.0.1/",
  "http://2130706433/",
  "http://0x7f000001/",
  "http://[::1]/recipe",
  "http://[fd00::1]/recipe",
  "http://[fe80::1]/recipe",
  "http://[::ffff:127.0.0.1]/recipe",
  "http://[::ffff:7f00:1]/recipe",
  "http://printer.local/recipe",
  "http://intranet/recipe",
  "https://user:pass@example.com/recipe",
  "https://exa mple.com/recipe",
  "https://example.com/" + "a".repeat(2001),
]) {
  await t(`rejects bad url ${JSON.stringify(bad)?.slice(0, 60)}`, async () => {
    const before = forwarded.length;
    const res = await call({ body: bad === undefined ? {} : { url: bad } });
    assert.equal(res.status, 400, `status ${res.status}`);
    const out = await res.json();
    assert.equal(out.ok, false);
    assert.equal(forwarded.length, before);
    assert.equal(res.headers.get("access-control-allow-origin"), PAGE);
  });
}

await t("note longer than 500 chars is rejected", async () => {
  const res = await call({ body: { url: "https://example.com/recipe", note: "x".repeat(501) } });
  assert.equal(res.status, 400);
});

await t("non-string note is rejected", async () => {
  const res = await call({ body: { url: "https://example.com/recipe", note: { a: 1 } } });
  assert.equal(res.status, 400);
});

await t("oversized body is 413", async () => {
  const res = await call({ raw: JSON.stringify({ url: "https://example.com/recipe", note: "x".repeat(9000) }) });
  assert.equal(res.status, 413);
});

await t("valid payload on /import is forwarded with bearer", async () => {
  const res = await call({ origin: PAGE, body: { url: "  https://www.thereciperebel.com/crock-pot-chicken-thighs/  ", note: "  Try with rice  " } });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("access-control-allow-origin"), PAGE);
  assert.deepEqual(await res.json(), { ok: true, message: "Sent to Homemaker\u2014check back in 2\u20133 minutes." });
  const f = forwarded.at(-1);
  assert.equal(f.url, env.FAMILY_KITCHEN_WEBHOOK_URL);
  assert.equal(f.init.method, "POST");
  assert.equal(f.init.headers["Content-Type"], "application/json");
  assert.equal(f.init.headers.Authorization, "Bearer " + env.FAMILY_KITCHEN_WEBHOOK_SECRET);
  assert.equal(f.body.source, "family-kitchen-favorites");
  assert.equal(f.body.action, "import_recipe");
  assert.equal(f.body.url, "https://www.thereciperebel.com/crock-pot-chicken-thighs/");
  assert.equal(f.body.note, "Try with rice");
  assert.ok(!Number.isNaN(Date.parse(f.body.submitted_at)));
  assert.deepEqual(Object.keys(f.body).sort(), ["action", "note", "source", "submitted_at", "url"]);
});

await t("valid payload on / works from localhost; note defaults to empty", async () => {
  const res = await call({ origin: "http://127.0.0.1:5500", path: "/", body: { url: "http://example.org/soup" } });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("access-control-allow-origin"), "http://127.0.0.1:5500");
  assert.equal(forwarded.at(-1).body.note, "");
});

await t("public IP-literal recipe host is allowed", async () => {
  const res = await call({ body: { url: "https://8.8.8.8/recipe" } });
  assert.equal(res.status, 200);
});

await t("json with charset is accepted", async () => {
  const res = await call({ type: "application/json; charset=utf-8", body: { url: "https://example.com/recipe" } });
  assert.equal(res.status, 200);
});

await t("extra fields from the page are not forwarded", async () => {
  await call({ body: { url: "https://example.com/recipe", source: "spoof", action: "delete_all" } });
  assert.equal(forwarded.at(-1).body.source, "family-kitchen-favorites");
  assert.equal(forwarded.at(-1).body.action, "import_recipe");
});

await t("upstream rejection gives clean 502 without leaking", async () => {
  upstream = () => new Response("secret upstream detail hook.example.test", { status: 500 });
  const res = await call({ body: { url: "https://example.com/recipe" } });
  assert.equal(res.status, 502);
  const text = await res.text();
  assert.ok(!text.includes("hook.example.test"));
  assert.ok(!text.includes(env.FAMILY_KITCHEN_WEBHOOK_SECRET));
  assert.ok(!text.includes("upstream detail"));
  upstream = () => new Response('{"ok":true}', { status: 200 });
});

await t("upstream network error gives clean 502", async () => {
  upstream = () => { throw new Error("connect failed to hook.example.test"); };
  const res = await call({ body: { url: "https://example.com/recipe" } });
  assert.equal(res.status, 502);
  assert.ok(!(await res.text()).includes("hook.example.test"));
  upstream = () => new Response('{"ok":true}', { status: 200 });
});

await t("missing secrets gives 500 without leaking", async () => {
  const res = await call({ body: { url: "https://example.com/recipe" }, envArg: {} });
  assert.equal(res.status, 500);
});

await t("rate limit: 11th request from one IP in the window is 429", async () => {
  const ip = "203.0.113.77";
  for (let i = 0; i < 10; i++) {
    const res = await call({ ip, body: { url: "https://example.com/recipe" } });
    assert.equal(res.status, 200, `request ${i + 1}`);
  }
  const res = await call({ ip, body: { url: "https://example.com/recipe" } });
  assert.equal(res.status, 429);
  const other = await call({ ip: "203.0.113.78", body: { url: "https://example.com/recipe" } });
  assert.equal(other.status, 200);
});

console.log(`\n${passed} checks passed`);
