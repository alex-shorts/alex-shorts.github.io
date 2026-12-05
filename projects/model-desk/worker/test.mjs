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

function memoryKv() {
  const data = new Map();
  return {
    async get(key) { return data.has(key) ? data.get(key) : null; },
    async put(key, value) { data.set(key, String(value)); },
  };
}

function call(origin, payload, method = "POST", ip, envArg = env) {
  const headers = { "content-type": "application/json", origin };
  if (ip) headers["x-forwarded-for"] = ip;
  return worker.fetch(new Request("https://model-desk-doorbell.test/", {
    method,
    headers,
    body: method === "POST" ? JSON.stringify(payload) : undefined,
  }), envArg);
}

function getComments(origin, query = "", envArg = env) {
  return worker.fetch(new Request(`https://model-desk-doorbell.test/comments${query}`, {
    method: "GET",
    headers: { origin },
  }), envArg);
}

function assert(cond, message) {
  if (!cond) {
    console.error("FAIL", message);
    process.exitCode = 1;
  }
}
assert.equal = (actual, expected, message) => {
  if (actual !== expected) {
    console.error("FAIL", message, JSON.stringify(actual), "!==", JSON.stringify(expected));
    process.exitCode = 1;
  }
};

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
assert(/^[0-9a-z]+-[0-9a-z]+$/.test(received[0].body.commentId), `commentId ${received[0].body.commentId}`);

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
assert(res.headers.get("access-control-allow-methods").includes("GET"), "options allows GET");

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

res = await call(page, {
  project: "charging-station",
  comment: "Raise this corner",
  pins: [{ n: 1, pos: [10.25, 20.5, 3], partId: "base", partName: "Base", label: "corner" }],
}, "POST", "pins-test");
assert(res.status === 200, `pins status ${res.status}`);
assert(received.at(-1).body.pins[0].n === 1, "pin n");
assert(received.at(-1).body.pins[0].pos[0] === 10.3, "pin x rounded");
assert(received.at(-1).body.pins[0].label === "corner", "pin label");
assert(received.at(-1).body.kind === undefined, "pin note is not an import");

res = await call(page, {
  project: "charging-station",
  comment: "plain note",
}, "POST", "no-pins");
assert(res.status === 200, `no pins ${res.status}`);
assert(received.at(-1).body.pins === undefined, "pins omitted when absent");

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

const kv = memoryKv();
const envKv = { ...env, MODEL_DESK_COMMENTS: kv };
res = await getComments(page, "", envKv);
assert(res.status === 200, `empty list ${res.status}`);
assert(res.headers.get("access-control-allow-origin") === page, "list cors");
let listed = await res.json();
assert(Array.isArray(listed.comments) && listed.comments.length === 0, "empty comments");

const picture = `data:image/png;base64,${"a".repeat(24)}`;
res = await call(page, {
  project: "charging-station",
  comment: "Mark the lip",
  author: "Alex",
  image: picture,
  parts: [{ id: "lid", name: "Lid" }],
}, "POST", "kv-image", envKv);
assert(res.status === 200, `stored status ${res.status}`);
const storedReply = await res.json();
assert(storedReply.commentId === received.at(-1).body.commentId, "response commentId");
assert(received.at(-1).body.image === picture, "webhook still gets the picture");
assert(!JSON.stringify(received.at(-1).body).includes("hasImage"), "webhook has no hasImage");

res = await getComments(page, "", envKv);
listed = await res.json();
assert.equal(listed.comments.length, 1, "one stored");
assert.equal(listed.comments[0].id, storedReply.commentId, "stored id");
assert.equal(listed.comments[0].status, "received", "stored status");
assert.equal(listed.comments[0].comment, "Mark the lip", "stored text");
assert.equal(listed.comments[0].author, "Alex", "stored author");
assert.equal(listed.comments[0].parts[0].name, "Lid", "stored part");
assert.equal(listed.comments[0].hasImage, true, "hasImage");
assert.equal(listed.comments[0].kind, "comment", "stored kind");
assert.equal(listed.comments[0].createdAt, received.at(-1).body.receivedAt, "createdAt");
assert(!JSON.stringify(listed.comments[0]).includes("base64"), "picture is not stored");
assert(!("image" in listed.comments[0]), "no image field");

res = await call(page, {
  project: "makerworld",
  kind: "import",
  url: "https://makerworld.com/en/models/13849-portable-cable-organizer-winder",
  author: "Alex",
}, "POST", "kv-import", envKv);
assert(res.status === 200, `stored import ${res.status}`);
assert(received.at(-1).body.kind === "import", "import still forwarded");
assert(received.at(-1).body.commentId, "import commentId");

res = await getComments(page, "?project=makerworld", envKv);
listed = await res.json();
assert.equal(listed.comments.length, 1, "import filter");
assert.equal(listed.comments[0].kind, "import", "import kind stored");
assert(listed.comments[0].url.endsWith("/models/13849-portable-cable-organizer-winder"), "import url stored");
assert.equal(listed.comments[0].hasImage, false, "import has no picture");
assert.equal(listed.comments[0].project, "makerworld", "import project stored");

res = await getComments(page, "?project=charging-station", envKv);
listed = await res.json();
assert.equal(listed.comments.length, 1, "project filter leaves the other note out");
assert.equal(listed.comments[0].project, "charging-station", "filtered project");

res = await getComments(page, "", envKv);
listed = await res.json();
assert.equal(listed.comments.length, 2, "both notes");
assert.equal(listed.comments[0].project, "makerworld", "newest first");
assert.equal(listed.comments[1].project, "charging-station", "older second");

for (let i = 0; i < 105; i++) {
  res = await call(page, { project: "bulk", comment: `bulk-${i}` }, "POST", `kv-bulk-${i}`, envKv);
  assert(res.status === 200, `bulk ${i} ${res.status}`);
}
res = await getComments(page, "", envKv);
listed = await res.json();
assert.equal(listed.comments.length, 100, "latest 100");
assert.equal(listed.comments[0].comment, "bulk-104", "newest of the hundred");
assert.equal(listed.comments[99].comment, "bulk-5", "oldest of the hundred");
res = await getComments(page, "?project=charging-station", envKv);
listed = await res.json();
assert.equal(listed.comments.length, 1, "older project still listed by slug");
assert.equal(listed.comments[0].comment, "Mark the lip", "slug still finds the lip note");

res = await getComments(page, "?project=../secret", envKv);
assert(res.status === 400, `bad project ${res.status}`);
res = await getComments("https://evil.example", "", envKv);
assert(res.status === 403, `evil get ${res.status}`);
assert(!res.headers.get("access-control-allow-origin"), "no list cors for evil");
res = await getComments("http://127.0.0.1:8765", "", envKv);
assert(res.status === 200, `local get ${res.status}`);
assert(res.headers.get("access-control-allow-origin") === "http://127.0.0.1:8765", "local list cors");

server.close();
if (process.exitCode) {
  console.error("worker test failed");
} else {
  console.log("worker test ok");
}
