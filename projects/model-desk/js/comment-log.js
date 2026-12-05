/** Merge the doorbell's comment list with comments/log.json and paint the desk. */

export const POLL_MS = 30000;
export const JUST_NOW_MS = 45 * 60 * 1000;

const ACTIVE = new Set(["received", "working", "sent"]);
const STATUS_LABEL = {
  sent: "Sent",
  received: "Received",
  working: "Working",
  applied: "Applied",
  ignored: "Ignored",
  failed: "Failed",
};

let kvRows = [];
let logBody = {};
let optimistic = [];
let cache = [];
let ready = false;
const subs = new Set();
let timer = 0;
let flight = null;

export function commentsEndpoint(workerUrl, project) {
  const root = String(workerUrl || "").replace(/\/$/, "");
  if (!root) return "";
  if (!project || project === "*") return `${root}/comments`;
  return `${root}/comments?project=${encodeURIComponent(project)}`;
}

export function logEntries(log) {
  if (!log || typeof log !== "object") return [];
  const list = Array.isArray(log) ? log : Object.entries(log).map(([key, value]) => ({ ...(value || {}), commentId: value?.commentId || key }));
  return list.filter((entry) => entry && (entry.commentId || entry.id));
}

export function mergeCommentFeeds(kvList, logObject, pending = []) {
  const merged = new Map();
  for (const row of kvList || []) {
    const item = normalizeKv(row);
    if (item.id) merged.set(item.id, item);
  }
  for (const entry of logEntries(logObject)) {
    const item = normalizeLog(entry);
    if (!item.id) continue;
    const prev = merged.get(item.id) || {};
    merged.set(item.id, {
      id: item.id,
      project: item.project || prev.project || "",
      comment: prev.comment || item.comment || "",
      author: prev.author || item.author || "",
      parts: prev.parts && prev.parts.length ? prev.parts : (item.parts || []),
      pins: prev.pins && prev.pins.length ? prev.pins : (item.pins || []),
      kind: prev.kind || item.kind || "",
      url: prev.url || item.url || "",
      createdAt: prev.createdAt || item.createdAt || item.updatedAt || "",
      status: item.status || prev.status || "received",
      summary: item.summary || "",
      version: item.version ?? null,
      pr: item.pr || "",
      commit: item.commit || "",
      agentUrl: item.agentUrl || "",
      updatedAt: item.updatedAt || "",
      hasImage: Boolean(prev.hasImage || item.hasImage),
    });
  }
  const rows = [...merged.values()];
  for (const entry of pending || []) {
    const opt = normalizeKv({ ...entry, status: "sent" });
    if (!opt.id || rows.some((row) => sameNote(opt, row))) continue;
    opt.status = "sent";
    rows.push(opt);
  }
  rows.sort(byNewest);
  return rows;
}

export function shouldPoll(comments) {
  return (comments || []).some((row) => ACTIVE.has(row.status));
}

export function nextPollDelay(comments) {
  return shouldPoll(comments) ? POLL_MS : 0;
}

export function projectBadge(comments, now = Date.now()) {
  if ((comments || []).some((row) => ACTIVE.has(row.status))) {
    return { kind: "progress", label: "Comment in progress" };
  }
  const applied = (comments || []).some((row) => row.status === "applied" && isRecent(row, now));
  if (applied) return { kind: "updated", label: "Updated just now" };
  return null;
}

export function badgeMarkup(badge) {
  if (!badge) return "";
  const spinner = badge.kind === "progress" ? `<span class="spinner" aria-hidden="true"></span>` : "";
  return `<p class="activity-badge ${escapeAttr(badge.kind)}" role="status">${spinner}${escapeHtml(badge.label)}</p>`;
}

export function historyMarkup(row, options = {}) {
  const when = formatChicago(row.createdAt || row.updatedAt);
  const iso = escapeAttr(row.createdAt || row.updatedAt || "");
  const names = (row.parts || []).map((part) => part && (part.name || part.id)).filter(Boolean);
  const pinLines = (row.pins || []).map((pin) => {
    if (!pin || !Array.isArray(pin.pos)) return "";
    const label = pin.label ? ` “${pin.label}”` : "";
    const part = pin.partName || pin.partId || "";
    const on = part ? ` on ${part}` : "";
    return `#${pin.n || "?"}${label}${on} @ ${pin.pos.map((n) => Number(n).toFixed(1)).join(", ")} mm`;
  }).filter(Boolean);
  const links = [
    link(row.agentUrl, "Agent"),
    link(row.pr, "Pull request"),
    link(row.commit, "Commit"),
  ].filter(Boolean);
  const version = row.version === null || row.version === undefined || row.version === "" ? "" : `v${row.version}`;
  const project = options.showProject && row.project
    ? `<span class="comment-project">${escapeHtml(row.project)}</span>`
    : "";
  return `<article class="note comment-row">
    <header>
      <span class="${statusClass(row.status)}">${escapeHtml(statusLabel(row.status))}</span>
      <strong>${escapeHtml(row.author || "Someone")}</strong>
      ${when ? `<time datetime="${iso}">${escapeHtml(when)}</time>` : ""}
      ${version ? `<span class="hint">${escapeHtml(version)}</span>` : ""}
      ${project}
    </header>
    <p>${escapeHtml(row.comment || "")}</p>
    ${names.length ? `<p class="hint">Tagged parts: ${escapeHtml(names.join(", "))}</p>` : ""}
    ${pinLines.length ? `<p class="hint">Pins: ${escapeHtml(pinLines.join("; "))}</p>` : ""}
    ${row.hasImage ? `<p class="hint">Picture attached</p>` : ""}
    ${row.summary ? `<p class="summary">${escapeHtml(row.summary)}</p>` : ""}
    ${links.length ? `<p class="comment-links">${links.join("")}</p>` : ""}
  </article>`;
}

export function formatChicago(iso) {
  const date = new Date(iso || "");
  if (!iso || Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export async function loadCommentFeeds(projects, deps) {
  const fetchImpl = deps.fetchImpl;
  let log = null;
  try {
    const res = await fetchImpl(stamp(deps.logUrl || "comments/log.json"), { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      if (data && typeof data === "object") log = data;
    }
  } catch { /* keep the previous log */ }
  const targets = !projects || !projects.length || projects.includes("*") ? ["*"] : projects;
  const lists = [];
  for (const project of targets) {
    const endpoint = commentsEndpoint(deps.workerUrl, project);
    if (!endpoint) continue;
    try {
      const res = await fetchImpl(stamp(endpoint), { cache: "no-store" });
      if (!res.ok) continue;
      const data = await res.json();
      if (data && Array.isArray(data.comments)) lists.push(...data.comments);
    } catch { /* worker GET is not deployed yet */ }
  }
  const kv = [];
  const seen = new Set();
  for (const row of lists) {
    const id = row && row.id;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    kv.push(row);
  }
  return { log, kv };
}

export function beginSent(entry) {
  const id = String(entry.id || `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);
  noteSent({ ...entry, id });
  return id;
}

export async function finishSent(id, response) {
  try {
    const parsed = await response.json();
    if (parsed && parsed.commentId) retargetSent(id, String(parsed.commentId));
  } catch { /* an older worker has no commentId */ }
}

export function dropSent(id) {
  optimistic = optimistic.filter((row) => row.id !== id);
  publish();
}

export function startCommentDesk(options = {}) {
  const sub = { project: options.project || "*" };
  subs.add(sub);
  if (ready) paintCommentDesk(cache);
  void refresh();
  return () => {
    subs.delete(sub);
    if (subs.size === 0) {
      clearTimeout(timer);
      timer = 0;
    }
  };
}

function noteSent(entry) {
  const id = String(entry.id || "");
  if (!id) return;
  optimistic = optimistic.filter((row) => row.id !== id);
  optimistic.unshift({
    id,
    project: String(entry.project || ""),
    comment: String(entry.comment || ""),
    author: String(entry.author || ""),
    parts: Array.isArray(entry.parts) ? entry.parts : [],
    pins: Array.isArray(entry.pins) ? entry.pins : [],
    createdAt: entry.createdAt || new Date().toISOString(),
    hasImage: Boolean(entry.hasImage),
    kind: entry.kind || "",
    url: entry.url || "",
    status: "sent",
  });
  publish();
}

function retargetSent(oldId, commentId) {
  const next = String(commentId || "").trim();
  const row = optimistic.find((item) => item.id === oldId);
  if (!row || !next) return;
  row.id = next;
  publish();
}

function publish() {
  cache = mergeCommentFeeds(kvRows, logBody, optimistic);
  ready = true;
  paintCommentDesk(cache);
  schedule();
}

function schedule() {
  clearTimeout(timer);
  timer = 0;
  if (subs.size === 0 || !shouldPoll(cache)) return;
  timer = setTimeout(() => { void refresh(); }, POLL_MS);
  if (typeof timer.unref === "function") timer.unref();
}

function wantedProjects() {
  const names = new Set();
  for (const sub of subs) names.add(sub.project || "*");
  if (names.size === 0 || names.has("*")) return ["*"];
  return [...names];
}

async function refresh() {
  if (flight) return flight;
  flight = (async () => {
    let previous = "";
    for (let pass = 0; pass < 3; pass += 1) {
      const projects = wantedProjects();
      const key = projects.slice().sort().join("|");
      if (pass > 0 && key === previous) break;
      previous = key;
      const workerUrl = await readWorkerUrl();
      const loaded = await loadCommentFeeds(projects, { fetchImpl: fetch, workerUrl });
      if (loaded.log) logBody = loaded.log;
      kvRows = loaded.kv;
      if (wantedProjects().slice().sort().join("|") === key) break;
    }
    publish();
  })().finally(() => { flight = null; });
  return flight;
}

async function readWorkerUrl() {
  try {
    const res = await fetch("config.json", { cache: "no-store" });
    if (!res.ok) return "";
    const cfg = await res.json();
    return cfg.workerUrl || "";
  } catch {
    return "";
  }
}

function paintCommentDesk(comments) {
  if (typeof document === "undefined") return;
  document.querySelectorAll("[data-project-badge]").forEach((el) => {
    const rows = comments.filter((row) => row.project === el.dataset.projectBadge);
    el.innerHTML = badgeMarkup(projectBadge(rows));
  });
  document.querySelectorAll("[data-comment-history]").forEach((el) => {
    const which = el.dataset.commentHistory || "*";
    const showProject = which === "*";
    const rows = showProject ? comments : comments.filter((row) => row.project === which);
    el.innerHTML = rows.length
      ? rows.map((row) => historyMarkup(row, { showProject })).join("")
      : `<p class="hint">No comments yet.</p>`;
  });
}

function normalizeKv(row) {
  if (!row || typeof row !== "object") return { id: "" };
  return {
    id: String(row.id || row.commentId || ""),
    project: String(row.project || ""),
    comment: String(row.comment || row.text || ""),
    author: String(row.author || ""),
    parts: Array.isArray(row.parts) ? row.parts : [],
    pins: Array.isArray(row.pins) ? row.pins : [],
    kind: row.kind || "",
    url: row.url || "",
    createdAt: row.createdAt || "",
    status: row.status || "received",
    summary: row.summary || "",
    version: row.version ?? null,
    pr: row.pr || "",
    commit: row.commit || "",
    agentUrl: row.agentUrl || "",
    updatedAt: row.updatedAt || "",
    hasImage: Boolean(row.hasImage),
  };
}

function normalizeLog(entry) {
  const item = normalizeKv({ ...entry, id: entry.commentId || entry.id });
  item.status = entry.status || item.status;
  item.summary = entry.summary || "";
  item.version = entry.version ?? null;
  item.pr = entry.pr || "";
  item.commit = entry.commit || "";
  item.agentUrl = entry.agentUrl || "";
  item.updatedAt = entry.updatedAt || "";
  item.createdAt = entry.createdAt || entry.updatedAt || "";
  return item;
}

function sameNote(opt, row) {
  if (opt.id && row.id === opt.id) return true;
  if (row.project !== opt.project || row.comment !== opt.comment) return false;
  if ((row.author || "") !== (opt.author || "")) return false;
  const rowTime = Date.parse(row.createdAt || row.updatedAt || "") || 0;
  const optTime = Date.parse(opt.createdAt || "") || 0;
  return rowTime >= optTime - 15000;
}

function byNewest(a, b) {
  const at = Date.parse(a.createdAt || a.updatedAt || "") || 0;
  const bt = Date.parse(b.createdAt || b.updatedAt || "") || 0;
  return bt - at || String(b.id).localeCompare(String(a.id));
}

function isRecent(row, now) {
  const t = Date.parse(row.updatedAt || row.createdAt || "");
  if (!Number.isFinite(t)) return false;
  const age = now - t;
  return age >= 0 && age <= JUST_NOW_MS;
}

function statusLabel(status) {
  return STATUS_LABEL[status] || status || "Open";
}

function statusClass(status) {
  const clean = String(status || "").toLowerCase().replace(/[^a-z]/g, "");
  return clean ? `chip chip-${clean}` : "chip";
}

function link(url, label) {
  const href = safeUrl(url);
  if (!href) return "";
  return `<a href="${escapeAttr(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`;
}

function safeUrl(url) {
  try {
    const parsed = new URL(String(url || ""));
    if (parsed.protocol === "https:" || parsed.protocol === "http:") return parsed.href;
  } catch { /* not a link */ }
  return "";
}

function stamp(url) {
  return `${url}${url.includes("?") ? "&" : "?"}t=${Date.now()}`;
}

function escapeHtml(value) {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function escapeAttr(value) {
  return escapeHtml(value);
}
