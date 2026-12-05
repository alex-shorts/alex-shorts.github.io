import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import {
  JUST_NOW_MS, POLL_MS, badgeMarkup, commentsEndpoint, formatChicago, historyMarkup,
  loadCommentFeeds, mergeCommentFeeds, nextPollDelay, projectBadge,
} from "../js/comment-log.js";

const NOW = Date.parse("2026-12-01T18:30:00.000Z");

test("the katana lid note is applied", () => {
  const log = JSON.parse(fs.readFileSync(new URL("../comments/log.json", import.meta.url), "utf8"));
  const row = log["20261201t2337z-katana-lid"];
  assert.equal(row.project, "stainless-katana-sword-print-in-place");
  assert.equal(row.status, "applied");
  assert.equal(row.version, 3);
  assert.equal(row.summary, "Pommel cap screws onto a 45° thread on the handle, replacing the four snap bumps.");
  assert.equal(row.comment, "a screw on lid or some design that is much stronger connection into the handle");
  assert.equal(row.author, "Alex");
  assert.equal(row.agentUrl, "https://cursor.com/agents/bc-fab4090b-f934-51e2-afdd-b64f0175d00f");
  const rows = mergeCommentFeeds([], log, []);
  assert.equal(rows[0].status, "applied");
  assert.equal(projectBadge(rows, Date.parse(row.updatedAt)).label, "Updated just now");
});

test("chicago time is America/Chicago", () => {
  assert.equal(formatChicago("2026-12-01T18:00:00.000Z"), "Dec 1, 2026, 12:00 PM");
});

test("log status wins and a log-only note still shows", () => {
  const kv = [{
    id: "note-1",
    project: "charging-station",
    comment: "Raise the front lip",
    author: "Alex",
    parts: [{ id: "base", name: "Base" }],
    createdAt: "2026-12-01T18:00:00.000Z",
    status: "received",
    hasImage: true,
  }];
  const log = {
    "note-1": {
      commentId: "note-1",
      project: "charging-station",
      status: "working",
      summary: "Raising the front lip.",
      version: null,
      agentUrl: "https://cursor.com/agents/bc-1",
      updatedAt: "2026-12-01T18:04:00.000Z",
    },
    "20261201t2337z-katana-lid": {
      commentId: "20261201t2337z-katana-lid",
      project: "stainless-katana-sword-print-in-place",
      status: "working",
      comment: "a screw on lid or some design that is much stronger connection into the handle",
      author: "Alex",
      agentUrl: "https://cursor.com/agents/bc-fab4090b-f934-51e2-afdd-b64f0175d00f",
      updatedAt: "2026-12-01T23:37:00.000Z",
      createdAt: "2026-12-01T23:37:00.000Z",
    },
  };
  const rows = mergeCommentFeeds(kv, log, []);
  assert.equal(rows[0].id, "20261201t2337z-katana-lid");
  assert.equal(rows[1].status, "working");
  assert.equal(rows[1].comment, "Raise the front lip");
  assert.equal(rows[1].summary, "Raising the front lip.");
  assert.equal(rows[1].parts[0].name, "Base");
  assert.equal(rows[1].hasImage, true);
  assert.equal(rows[1].agentUrl, "https://cursor.com/agents/bc-1");
});

test("optimistic Sent stays until the server copy appears", () => {
  const pending = [{
    id: "local-1",
    project: "charging-station",
    comment: "Hi",
    author: "Alex",
    createdAt: "2026-12-01T18:00:00.000Z",
  }];
  const old = [{
    id: "old",
    project: "charging-station",
    comment: "Hi",
    author: "Alex",
    createdAt: "2026-12-01T12:00:00.000Z",
    status: "applied",
  }];
  const stillThere = mergeCommentFeeds(old, {}, pending);
  assert.equal(stillThere.length, 2);
  assert.equal(stillThere[0].status, "sent");
  const arrived = mergeCommentFeeds([{
    id: "server-9",
    project: "charging-station",
    comment: "Hi",
    author: "Alex",
    createdAt: "2026-12-01T18:00:05.000Z",
    status: "received",
  }], {}, pending);
  assert.equal(arrived.length, 1);
  assert.equal(arrived[0].id, "server-9");
  assert.equal(arrived[0].status, "received");
});

test("badges: in progress beats a recent apply, old applies stay quiet", () => {
  const working = [{ status: "working", project: "katana" }];
  assert.equal(projectBadge(working, NOW).label, "Comment in progress");
  assert.equal(projectBadge([{ status: "received" }], NOW).kind, "progress");
  assert.equal(projectBadge([{ status: "sent" }], NOW).kind, "progress");
  const recent = [{ status: "applied", updatedAt: new Date(NOW - 60 * 1000).toISOString() }];
  assert.equal(projectBadge(recent, NOW).label, "Updated just now");
  const old = [{ status: "applied", updatedAt: new Date(NOW - JUST_NOW_MS - 1000).toISOString() }];
  assert.equal(projectBadge(old, NOW), null);
  assert.equal(projectBadge([{ status: "failed", updatedAt: new Date(NOW).toISOString() }], NOW), null);
  assert.equal(projectBadge([{ status: "ignored" }], NOW), null);
  const both = [...working, ...recent];
  assert.equal(projectBadge(both, NOW).kind, "progress");
});

test("history markup lists chicago time, parts, pins, status, summary, and links", () => {
  const html = historyMarkup({
    status: "applied",
    author: "Alex",
    comment: "Raise the <lip>",
    createdAt: "2026-12-01T18:00:00.000Z",
    parts: [{ id: "base", name: "Base" }, { id: "lid", name: "Lid" }],
    pins: [{ n: 1, pos: [10, 20, 3], partName: "Base", label: "lip" }],
    summary: "Front lip is taller.",
    version: 16,
    agentUrl: "https://cursor.com/agents/bc-1",
    pr: "https://github.com/alex-shorts/alex-shorts.github.io/pull/1",
    commit: "https://github.com/alex-shorts/alex-shorts.github.io/commit/abc",
    hasImage: true,
    project: "charging-station",
  }, { showProject: true });
  assert.match(html, /Dec 1, 2026, 12:00 PM/);
  assert.match(html, /Alex/);
  assert.match(html, /Raise the &lt;lip&gt;/);
  assert.doesNotMatch(html, /<lip>/);
  assert.match(html, /Tagged parts: Base, Lid/);
  assert.match(html, /Pins: #1 “lip” on Base @ 10\.0, 20\.0, 3\.0 mm/);
  assert.match(html, /chip-applied/);
  assert.match(html, /Applied/);
  assert.match(html, /Front lip is taller/);
  assert.match(html, /v16/);
  assert.match(html, /href="https:\/\/cursor.com\/agents\/bc-1"/);
  assert.match(html, />Agent</);
  assert.match(html, />Pull request</);
  assert.match(html, />Commit</);
  assert.match(html, /Picture attached/);
  assert.match(html, /charging-station/);
  assert.match(badgeMarkup({ kind: "progress", label: "Comment in progress" }), /class="spinner"/);
  assert.match(badgeMarkup({ kind: "progress", label: "Comment in progress" }), /Comment in progress/);
  assert.match(badgeMarkup({ kind: "updated", label: "Updated just now" }), /Updated just now/);
  assert.equal(badgeMarkup(null), "");
});

test("polls only while a note is in progress", () => {
  assert.equal(POLL_MS, 30000);
  assert.equal(nextPollDelay([{ status: "working" }]), 30000);
  assert.equal(nextPollDelay([{ status: "received" }]), 30000);
  assert.equal(nextPollDelay([{ status: "sent" }]), 30000);
  assert.equal(nextPollDelay([{ status: "applied" }]), 0);
});

test("worker GET 404 falls back to log.json", async () => {
  const log = {
    "20261201t2337z-katana-lid": {
      commentId: "20261201t2337z-katana-lid",
      project: "stainless-katana-sword-print-in-place",
      status: "working",
      comment: "a screw on lid or some design that is much stronger connection into the handle",
      author: "Alex",
      summary: "Working on a stronger connection from the lid into the handle.",
      agentUrl: "https://cursor.com/agents/bc-fab4090b-f934-51e2-afdd-b64f0175d00f",
      updatedAt: "2026-12-01T23:37:00.000Z",
      createdAt: "2026-12-01T23:37:00.000Z",
    },
  };
  const asked = [];
  const fetchImpl = async (url) => {
    const key = String(url).replace(/[?&]t=\d+/, "").replace(/\?$/, "");
    asked.push(key);
    if (key === "comments/log.json") return { ok: true, json: async () => log };
    return { ok: false, status: 404, json: async () => ({ error: "missing" }) };
  };
  const loaded = await loadCommentFeeds(["stainless-katana-sword-print-in-place"], {
    fetchImpl,
    workerUrl: "https://model-desk-doorbell.example.workers.dev",
  });
  assert.deepEqual(asked, [
    "comments/log.json",
    "https://model-desk-doorbell.example.workers.dev/comments?project=stainless-katana-sword-print-in-place",
  ]);
  const rows = mergeCommentFeeds(loaded.kv, loaded.log, []);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, "working");
  assert.equal(projectBadge(rows).label, "Comment in progress");
  assert.equal(commentsEndpoint("https://example.workers.dev/", "*"), "https://example.workers.dev/comments");
  assert.equal(
    commentsEndpoint("https://example.workers.dev", "charging-station"),
    "https://example.workers.dev/comments?project=charging-station",
  );
});
