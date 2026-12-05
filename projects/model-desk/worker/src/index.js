/**
 * Model Desk doorbell.
 * Accepts a comment from the desk and forwards it to MODEL_DESK_WEBHOOK_URL.
 * Secrets stay in the Worker environment. Nothing in this file is a secret.
 */

const PAGE_ORIGIN = "https://alex-shorts.github.io";
const MAKERWORLD_URL = /^https?:\/\/(?:www\.)?makerworld\.com\/[^/?#]+\/models\/\d+(?:-[^/?#]*)?(?:[/?#]\S*)?$/i;
const MAX_BODY = 1_200_000;
const MAX_IMAGE = 1_000_000;
const MAX_DESIGN = 800_000;
const RATE_WINDOW_MS = 60_000;
const RATE_MAX = 8;
const hits = new Map();

function originAllowed(origin) {
  if (!origin) return false;
  if (origin === PAGE_ORIGIN) return true;
  try {
    const url = new URL(origin);
    const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    return local && (url.protocol === "http:" || url.protocol === "https:");
  } catch {
    return false;
  }
}

function cors(origin) {
  if (!originAllowed(origin)) return { Vary: "Origin" };
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function json(status, body, origin) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...cors(origin) },
  });
}

function limited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  return false;
}

function bad(value, pattern) {
  return typeof value !== "string" || !pattern.test(value);
}

const INDEX_KEY = "comments:index";
const MAX_INDEX = 500;
const MAX_LIST = 100;

function newCommentId() {
  const stamp = Date.now().toString(36);
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  let rand = "";
  for (const byte of bytes) rand += byte.toString(36).padStart(2, "0");
  return `${stamp}-${rand}`;
}

function storedEntry({ id, project, comment, author, parts, pins, kind, modelUrl, receivedAt, image }) {
  return {
    id,
    project,
    comment,
    author: author || "",
    parts: parts || [],
    pins: pins || [],
    kind: kind === "import" ? "import" : "comment",
    url: kind === "import" ? modelUrl : "",
    createdAt: receivedAt,
    status: "received",
    hasImage: Boolean(image),
  };
}

async function storeComment(kv, entry) {
  if (!kv || typeof kv.put !== "function") return;
  await kv.put(`comment:${entry.id}`, JSON.stringify(entry));
  let index = [];
  try {
    const raw = await kv.get(INDEX_KEY);
    if (raw) index = JSON.parse(raw);
  } catch {
    index = [];
  }
  if (!Array.isArray(index)) index = [];
  index = index.filter((row) => row && row.id !== entry.id);
  index.unshift(entry);
  if (index.length > MAX_INDEX) index.length = MAX_INDEX;
  await kv.put(INDEX_KEY, JSON.stringify(index));
}

async function listComments(url, env, origin) {
  if (!originAllowed(origin)) return json(403, { error: "Origin not allowed" }, "");
  const project = (url.searchParams.get("project") || "").trim();
  if (project && bad(project, /^[\w .-]{1,80}$/)) {
    return json(400, { error: "Unknown project" }, origin);
  }
  const kv = env.MODEL_DESK_COMMENTS;
  let index = [];
  if (kv && typeof kv.get === "function") {
    try {
      const raw = await kv.get(INDEX_KEY);
      if (raw) index = JSON.parse(raw);
    } catch {
      index = [];
    }
  }
  if (!Array.isArray(index)) index = [];
  let rows = index.filter((row) => row && typeof row === "object" && !Array.isArray(row));
  if (project) rows = rows.filter((row) => row.project === project);
  return json(200, { comments: rows.slice(0, MAX_LIST) }, origin);
}

function readParts(value) {
  if (value == null) return {};
  if (!Array.isArray(value)) return { error: "Parts must be a list" };
  if (value.length > 40) return { error: "Too many parts on one note" };
  const list = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return { error: "Each part needs an id and a name" };
    const id = String(item.id ?? "").trim();
    const name = String(item.name ?? "").trim();
    if (!id || id.length > 80 || /[\u0000-\u001f]/.test(id) || !name || name.length > 120 || /[\u0000-\u001f]/.test(name)) {
      return { error: "Each part needs an id and a name" };
    }
    list.push({ id, name });
  }
  return { list };
}

function readPins(value) {
  if (value == null) return {};
  if (!Array.isArray(value)) return { error: "Pins must be a list" };
  if (value.length > 20) return { error: "Too many pins on one note" };
  const list = [];
  for (let i = 0; i < value.length; i++) {
    const item = value[i];
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return { error: "Each pin needs a position" };
    }
    const raw = item.pos || item.position;
    if (!Array.isArray(raw) || raw.length < 3) return { error: "Each pin needs x, y, z in mm" };
    const x = Number(raw[0]);
    const y = Number(raw[1]);
    const z = Number(raw[2]);
    if (![x, y, z].every(Number.isFinite)) return { error: "Pin positions must be numbers" };
    if (Math.abs(x) > 2000 || Math.abs(y) > 2000 || Math.abs(z) > 2000) {
      return { error: "Pin is too far from the model" };
    }
    const pin = {
      n: Number.isFinite(Number(item.n)) ? Math.round(Number(item.n)) : i + 1,
      pos: [Math.round(x * 10) / 10, Math.round(y * 10) / 10, Math.round(z * 10) / 10],
    };
    if (item.partId != null && String(item.partId).trim()) {
      const id = String(item.partId).trim();
      if (id.length > 80 || /[\u0000-\u001f]/.test(id)) return { error: "Pin part id is invalid" };
      pin.partId = id;
    }
    if (item.partName != null && String(item.partName).trim()) {
      const name = String(item.partName).trim();
      if (name.length > 120 || /[\u0000-\u001f]/.test(name)) return { error: "Pin part name is invalid" };
      pin.partName = name;
    }
    if (item.label != null && String(item.label).trim()) {
      const label = String(item.label).trim();
      if (label.length > 40 || /[\u0000-\u001f]/.test(label)) return { error: "Pin label is too long" };
      pin.label = label;
    }
    list.push(pin);
  }
  return { list };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const requestUrl = new URL(request.url);
    if (request.method === "OPTIONS") {
      if (!originAllowed(origin)) return json(403, { error: "Origin not allowed" }, "");
      return new Response(null, { status: 204, headers: cors(origin) });
    }
    if (request.method === "GET" && (requestUrl.pathname === "/comments" || requestUrl.pathname === "/comments/")) {
      return listComments(requestUrl, env, origin);
    }
    if (request.method !== "POST") return json(405, { error: "POST a comment" }, origin);
    if (!originAllowed(origin)) return json(403, { error: "Origin not allowed" }, "");

    const ip = request.headers.get("CF-Connecting-IP") || request.headers.get("X-Forwarded-For") || "local";
    if (limited(ip.split(",")[0].trim())) return json(429, { error: "Too many notes from this network. Wait a minute." }, origin);

    const declared = Number(request.headers.get("content-length") || 0);
    if (declared > MAX_BODY) return json(413, { error: "Comment is too large" }, origin);
    const text = await request.text();
    if (text.length > MAX_BODY) return json(413, { error: "Comment is too large" }, origin);

    let data;
    try {
      data = JSON.parse(text);
    } catch {
      return json(400, { error: "Body must be JSON" }, origin);
    }
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return json(400, { error: "Body must be a JSON object" }, origin);
    }

    const project = String(data.project || "").trim();
    let comment = String(data.comment || data.text || "").trim();
    let kind = "comment";
    if (data.kind != null && String(data.kind).trim()) {
      kind = String(data.kind).trim();
      if (kind !== "comment" && kind !== "import") {
        return json(400, { error: "kind must be comment or import" }, origin);
      }
    }
    let modelUrl = "";
    if (kind === "import" || (data.url != null && String(data.url).trim())) {
      modelUrl = String(data.url || "").trim();
      if (!MAKERWORLD_URL.test(modelUrl)) {
        return json(400, { error: "Link must be a makerworld.com model, like makerworld.com/en/models/12345" }, origin);
      }
    }
    if (kind === "import" && !comment) {
      comment = `Import this MakerWorld model: ${modelUrl}`;
    }
    if (bad(project, /^[\w .-]{1,80}$/) || bad(comment, /^[\s\S]{1,4000}$/)) {
      return json(400, { error: "Need a project name and a comment" }, origin);
    }
    let author = "";
    if (data.author != null && String(data.author).trim()) {
      author = String(data.author).trim();
      if (author.length > 80) return json(400, { error: "Name is too long" }, origin);
    }
    let image = null;
    if (data.image != null && data.image !== "") {
      image = String(data.image);
      if (!/^data:image\/(png|jpeg|jpg|webp);base64,[a-z0-9+/=\s]+$/i.test(image) || image.length > MAX_IMAGE) {
        return json(400, { error: "Picture must be a small PNG or JPEG data URL" }, origin);
      }
    }
    let design = null;
    if (data.design != null) {
      if (typeof data.design !== "object" || Array.isArray(data.design)) {
        return json(400, { error: "Design must be a JSON object" }, origin);
      }
      const encoded = JSON.stringify(data.design);
      if (encoded.length > MAX_DESIGN) return json(413, { error: "Design JSON is too large" }, origin);
      design = data.design;
    }

    const url = env.MODEL_DESK_WEBHOOK_URL;
    const secret = env.MODEL_DESK_WEBHOOK_SECRET;
    if (!url || !secret) return json(500, { error: "Webhook is not configured" }, origin);

    const parts = readParts(data.parts);
    if (parts.error) return json(400, { error: parts.error }, origin);
    const pins = readPins(data.pins);
    if (pins.error) return json(400, { error: pins.error }, origin);

    const receivedAt = new Date().toISOString();
    const commentId = newCommentId();
    const entry = storedEntry({
      id: commentId,
      project,
      comment,
      author,
      parts: parts.list || [],
      pins: pins.list || [],
      kind,
      modelUrl,
      receivedAt,
      image,
    });
    const payload = {
      project,
      comment,
      text: comment,
      author,
      image,
      design,
      receivedAt,
      commentId,
    };
    if (parts.list) payload.parts = parts.list;
    if (pins.list && pins.list.length) payload.pins = pins.list;
    if (kind === "import") {
      payload.kind = "import";
      payload.url = modelUrl;
    }
    const forward = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${secret}`,
      },
      body: JSON.stringify(payload),
    });
    if (!forward.ok) return json(502, { error: "Webhook rejected the comment" }, origin);
    try {
      await storeComment(env.MODEL_DESK_COMMENTS, entry);
    } catch { /* the note was already forwarded */ }
    return json(200, { ok: true, message: "Sent, Builder Bob is on it", commentId }, origin);
  },
};
