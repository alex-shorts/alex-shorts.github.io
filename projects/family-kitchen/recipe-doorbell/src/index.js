/**
 * Family Kitchen recipe doorbell.
 * Accepts a recipe link pasted in the picker's Favorites tab and forwards it
 * to FAMILY_KITCHEN_WEBHOOK_URL (a Grok Bot webhook routine).
 * Secrets stay in the Worker environment. Nothing in this file is a secret.
 */

const PAGE_ORIGIN = "https://alex-shorts.github.io";
const ALLOWED_PATHS = new Set(["/", "/import", "/import/"]);
const MAX_BODY = 8_000;
const MAX_URL = 2_000;
const MAX_NOTE = 500;
const RATE_WINDOW_MS = 10 * 60_000;
const RATE_MAX = 10;
const hits = new Map();

function originAllowed(origin) {
  if (!origin) return false;
  if (origin === PAGE_ORIGIN) return true;
  try {
    const url = new URL(origin);
    const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    return local && url.protocol === "http:";
  } catch {
    return false;
  }
}

function cors(origin) {
  if (!originAllowed(origin)) return { Vary: "Origin" };
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function json(status, body, origin, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", ...cors(origin), ...extra },
  });
}

function limited(ip) {
  const now = Date.now();
  if (hits.size > 5_000) {
    for (const [key, times] of hits) {
      if (!times.some((t) => now - t < RATE_WINDOW_MS)) hits.delete(key);
    }
  }
  const recent = (hits.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  return false;
}

function ipv4Parts(host) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return null;
  const parts = m.slice(1).map(Number);
  return parts.every((p) => p <= 255) ? parts : null;
}

function privateIpv4(parts) {
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // carrier-grade NAT
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 192 && b === 0) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a >= 224) return true; // multicast / reserved
  return false;
}

function privateHost(hostname) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.+$/, "");
  if (!host) return true;
  if (host === "localhost" || host.endsWith(".localhost")) return true;
  if (host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".lan") || host.endsWith(".home") || host.endsWith(".arpa")) return true;
  if (host.includes(":")) {
    // IPv6 literal
    if (host === "::" || host === "::1") return true;
    if (/^f[cd]/.test(host) || /^fe[89ab]/.test(host)) return true;
    const mapped = /^(?:::ffff:|0:0:0:0:0:ffff:)(.+)$/.exec(host);
    if (mapped) {
      const v4 = ipv4Parts(mapped[1]);
      if (v4) return privateIpv4(v4);
      const hex = /^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(mapped[1]);
      if (hex) {
        const hi = parseInt(hex[1], 16);
        const lo = parseInt(hex[2], 16);
        return privateIpv4([hi >> 8, hi & 255, lo >> 8, lo & 255]);
      }
      return true;
    }
    return false;
  }
  const v4 = ipv4Parts(host);
  if (v4) return privateIpv4(v4);
  // Numeric / hex hosts (e.g. 2130706433, 0x7f000001) are ambiguous; reject them.
  if (/^(?:0x[0-9a-f]+|\d+)$/.test(host)) return true;
  // Single-label hosts are intranet names, not public sites.
  if (!host.includes(".")) return true;
  // Dotted forms with a numeric last label that are not a valid IPv4 (e.g. 127.1).
  if (/\.\d+$/.test(host) || /\.0x[0-9a-f]+$/.test(host)) return true;
  return false;
}

/** Returns { url } or { error }. */
function checkRecipeUrl(value) {
  if (typeof value !== "string") return { error: "Paste a recipe link" };
  const raw = value.trim();
  if (!raw) return { error: "Paste a recipe link" };
  if (raw.length > MAX_URL) return { error: "That link is too long" };
  if (/[\u0000-\u001f\u007f\s]/.test(raw)) return { error: "That link is not valid" };
  if (!/^https?:\/\//i.test(raw)) return { error: "Link must start with http:// or https://" };
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return { error: "That link is not valid" };
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { error: "Link must start with http:// or https://" };
  }
  if (parsed.username || parsed.password) return { error: "That link is not allowed" };
  if (privateHost(parsed.hostname)) return { error: "That link is not a public recipe page" };
  return { url: raw };
}

function checkNote(value) {
  if (value == null) return { note: "" };
  if (typeof value !== "string") return { error: "Note must be text" };
  const note = value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim();
  if (note.length > MAX_NOTE) return { error: `Note must be ${MAX_NOTE} characters or fewer` };
  return { note };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const path = new URL(request.url).pathname;

    if (request.method === "OPTIONS") {
      if (!originAllowed(origin)) return json(403, { ok: false, error: "Origin not allowed" }, "");
      return new Response(null, { status: 204, headers: cors(origin) });
    }
    if (!ALLOWED_PATHS.has(path)) return json(404, { ok: false, error: "Not found" }, origin);
    if (request.method !== "POST") {
      return json(405, { ok: false, error: "POST a recipe link" }, origin, { Allow: "POST, OPTIONS" });
    }
    if (!originAllowed(origin)) return json(403, { ok: false, error: "Origin not allowed" }, "");

    const type = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (type !== "application/json") {
      return json(415, { ok: false, error: "Send JSON (Content-Type: application/json)" }, origin);
    }

    const ip = (request.headers.get("CF-Connecting-IP") || "local").trim();
    if (limited(ip)) {
      return json(429, { ok: false, error: "Too many recipe links from this network. Try again in a few minutes." }, origin, { "Retry-After": "600" });
    }

    const declared = Number(request.headers.get("content-length") || 0);
    if (declared > MAX_BODY) return json(413, { ok: false, error: "Request is too large" }, origin);
    let text;
    try {
      text = await request.text();
    } catch {
      return json(400, { ok: false, error: "Could not read the request" }, origin);
    }
    if (text.length > MAX_BODY) return json(413, { ok: false, error: "Request is too large" }, origin);

    let data;
    try {
      data = JSON.parse(text);
    } catch {
      return json(400, { ok: false, error: "Body must be JSON" }, origin);
    }
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return json(400, { ok: false, error: "Body must be a JSON object" }, origin);
    }

    const checkedUrl = checkRecipeUrl(data.url);
    if (checkedUrl.error) return json(400, { ok: false, error: checkedUrl.error }, origin);
    const checkedNote = checkNote(data.note);
    if (checkedNote.error) return json(400, { ok: false, error: checkedNote.error }, origin);

    const hookUrl = env && env.FAMILY_KITCHEN_WEBHOOK_URL;
    const hookSecret = env && env.FAMILY_KITCHEN_WEBHOOK_SECRET;
    if (!hookUrl || !hookSecret) return json(500, { ok: false, error: "Recipe import is not set up yet" }, origin);

    const payload = {
      source: "family-kitchen-favorites",
      action: "import_recipe",
      url: checkedUrl.url,
      note: checkedNote.note,
      submitted_at: new Date().toISOString(),
    };

    let forward;
    try {
      forward = await fetch(hookUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + hookSecret,
        },
        body: JSON.stringify(payload),
      });
    } catch {
      return json(502, { ok: false, error: "Could not send the recipe link. Try again in a minute." }, origin);
    }
    if (!forward.ok) {
      return json(502, { ok: false, error: "Could not send the recipe link. Try again in a minute." }, origin);
    }
    return json(200, { ok: true, message: "Sent to Homemaker\u2014check back in 2\u20133 minutes." }, origin);
  },
};

export const _test = { hits, privateHost, checkRecipeUrl };
