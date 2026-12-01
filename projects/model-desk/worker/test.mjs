import http from "node:http";
import worker from "./src/index.js";

const received = [];
const server = http.createServer((req, res) => {
  let body = "";
  req.on("data", (chunk) => { body += chunk; });
  req.on("end", () => {
    received.push({ auth: req.headers.authorization, body: JSON.parse(body) });
    res.writeHead(200, { "content-type": "application/json" });
    res.end('{"ok":true}');
  });
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const port = server.address().port;
const env = {
  MODEL_DESK_WEBHOOK_URL: `http://127.0.0.1:${port}/hook`,
  MODEL_DESK_WEBHOOK_SECRET: "test-secret",
};

function call(origin, payload, method = "POST", ip) {
  const headers = { "content-type": "application/json", origin };
  if (ip) headers["x-forwarded-for"] = ip;
  return worker.fetch(new Request("https://model-desk-doorbell.test/", {
    method,
    headers,
    body: method === "POST" ? JSON.stringify(payload) : undefined,
  }), env);
}

function assert(cond, message) {
  if (!cond) {
    console.error("FAIL", message);
    process.exitCode = 1;
  }
}

const page = "https://alex-shorts.github.io";
let res = await call(page, {
  project: "charging-station",
  comment: "Make the lip taller",
  author: "Alex",
  design: { name: "note", shapes: [] },
});
assert(res.status === 200, `page status ${res.status}`);
assert(res.headers.get("access-control-allow-origin") === page, "cors origin");
const ok = await res.json();
assert(ok.message === "Sent, Builder Bob is on it", "message");
assert(received.length === 1, "one forward");
assert(received[0].auth === "Bearer test-secret", `auth ${received[0].auth}`);
assert(received[0].body.project === "charging-station", "project");
assert(received[0].body.comment === "Make the lip taller", "comment");
assert(received[0].body.author === "Alex", "author");
assert(received[0].body.design.shapes.length === 0, "design");
assert(typeof received[0].body.receivedAt === "string", "receivedAt");

res = await call("http://127.0.0.1:8765", { project: "charging-station", comment: "from dev" });
assert(res.status === 200, `localhost ${res.status}`);
assert(res.headers.get("access-control-allow-origin") === "http://127.0.0.1:8765", "localhost cors");

res = await call("https://evil.example", { project: "charging-station", comment: "no" });
assert(res.status === 403, `evil ${res.status}`);
assert(!res.headers.get("access-control-allow-origin"), "no cors for evil");

res = await worker.fetch(new Request("https://model-desk-doorbell.test/", {
  method: "OPTIONS",
  headers: { origin: page },
}), env);
assert(res.status === 204, `options ${res.status}`);
assert(res.headers.get("access-control-allow-origin") === page, "options cors");

res = await call(page, { project: "charging-station" });
assert(res.status === 400, `missing comment ${res.status}`);

res = await worker.fetch(new Request("https://model-desk-doorbell.test/", {
  method: "POST",
  headers: { "content-type": "application/json", origin: page },
  body: JSON.stringify({ project: "charging-station", comment: "hi" }),
}), {});
assert(res.status === 500, `no secret ${res.status}`);

res = await call(page, { project: "charging-station", comment: "again" });
assert(received.at(-1).body.image === null, "image omitted");
assert(received.at(-1).body.kind === undefined, "comment has no kind");
assert(received.at(-1).body.text === "again", "text mirrors comment");

res = await call(page, {
  project: "charging-station",
  comment: "Lengthen the handle",
  parts: [{ id: "handle", name: "Handle" }],
}, "POST", "parts-test");
assert(res.status === 200, `parts status ${res.status}`);
assert(received.at(-1).body.comment === "Lengthen the handle", "parts comment");
assert(received.at(-1).body.text === "Lengthen the handle", "parts text");
assert(received.at(-1).body.kind === undefined, "part note is not an import");
assert(received.at(-1).body.parts[0].id === "handle", "part id");
assert(received.at(-1).body.parts[0].name === "Handle", "part name");

res = await call(page, { project: "charging-station", text: "from text only" }, "POST", "parts-test");
assert(res.status === 200, `text alias ${res.status}`);
assert(received.at(-1).body.comment === "from text only", "text fills comment");
assert(received.at(-1).body.kind === undefined, "text alias is a comment");

res = await call(page, {
  project: "makerworld",
  comment: "Import this MakerWorld model: https://makerworld.com/en/models/13849",
  kind: "import",
  url: "https://makerworld.com/en/models/13849-portable-cable-organizer-winder",
  author: "Alex",
});
assert(res.status === 200, `import status ${res.status}`);
assert(received.at(-1).body.kind === "import", "import kind");
assert(received.at(-1).body.url.endsWith("/models/13849-portable-cable-organizer-winder"), "import url");
assert(received.at(-1).body.project === "makerworld", "import project");

res = await call(page, {
  project: "makerworld",
  kind: "import",
  url: "https://makerworld.com/en/models/42",
});
assert(res.status === 200, `import without comment ${res.status}`);
assert(received.at(-1).body.comment.includes("makerworld.com/en/models/42"), "filled comment");

res = await call(page, {
  project: "makerworld",
  comment: "Import this",
  kind: "import",
  url: "https://printables.com/model/1",
});
assert(res.status === 400, `bad import url ${res.status}`);

for (let i = 0; i < 8; i++) await call(page, { project: "charging-station", comment: `n${i}` });
res = await call(page, { project: "charging-station", comment: "too many" });
assert(res.status === 429, `rate limit ${res.status}`);

server.close();
if (process.exitCode) {
  console.error("worker test failed");
} else {
  console.log("worker test ok");
}
