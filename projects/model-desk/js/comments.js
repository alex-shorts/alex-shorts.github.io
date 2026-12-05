/** Comment desk: optional name, 3D pins, red-pen markup, design JSON, applied log. */

import { beginSent, dropSent, finishSent } from "./comment-log.js";
import { pinSummary, readPins } from "./pins-data.js?v=12";

let workerUrl = "";
const HINT_KEY = "model-desk-pin-hint-v1";

export async function loadConfig() {
  if (workerUrl) return workerUrl;
  const res = await fetch("config.json", { cache: "no-store" });
  const cfg = await res.json();
  workerUrl = cfg.workerUrl || "";
  return workerUrl;
}

function shrinkCanvas(source) {
  const maxEdge = 1280;
  let w = source.width;
  let h = source.height;
  const edge = Math.max(w, h);
  if (edge > maxEdge) {
    const k = maxEdge / edge;
    w = Math.round(w * k);
    h = Math.round(h * k);
  }
  const canvas = document.createElement("canvas");
  const paint = (width, height, quality) => {
    canvas.width = width;
    canvas.height = height;
    canvas.getContext("2d").drawImage(source, 0, 0, width, height);
    return canvas.toDataURL("image/jpeg", quality);
  };
  let quality = 0.82;
  let url = paint(w, h, quality);
  while (url.length > 900000 && (quality > 0.42 || w > 480)) {
    if (quality > 0.45) quality -= 0.12;
    else {
      w = Math.max(320, Math.round(w * 0.75));
      h = Math.max(240, Math.round(h * 0.75));
      quality = 0.7;
    }
    url = paint(w, h, quality);
  }
  return url;
}

export function mountComments(parent, api) {
  parent.innerHTML = `
    <section class="comments" id="comment-desk">
      <h2>Tell Builder Bob</h2>
      <p class="hint">No password. Tap a spot on the model, write what should change, then Send.</p>
      <label>Name <input id="comment-author" maxlength="80" placeholder="Optional" autocomplete="nickname"></label>
      <label class="stack">What should change?
        <textarea id="comment-text" maxlength="4000" rows="4" placeholder="Make this edge taller"></textarea>
      </label>
      <div id="part-tags" class="part-tags"></div>
      <div class="pin-tools">
        <button type="button" id="comment-pin" class="pin-btn" aria-pressed="false">
          <span class="pin-ico" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18"><path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6a2.5 2.5 0 0 1 0 5.5z"/></svg></span>
          Tap the model
        </button>
        <button type="button" id="pin-undo" disabled>Undo pin</button>
        <button type="button" id="pin-clear" disabled>Clear pins</button>
      </div>
      <p id="pin-hint" class="pin-hint" hidden>Tap where you want the change. A red number drops on that spot.</p>
      <div id="pin-list" class="pin-list" hidden></div>
      <div class="comment-actions">
        <button type="button" id="comment-mark">Mark the picture</button>
        <label class="check" id="include-wrap"><input type="checkbox" id="comment-include-design"> Include the shapes</label>
        <button type="button" class="primary" id="comment-send">Send</button>
      </div>
      <div id="markup-panel" hidden>
        <div class="row">
          <button type="button" id="tool-pen" class="primary" aria-pressed="true">Pen</button>
          <button type="button" id="tool-circle" aria-pressed="false">Circle</button>
          <button type="button" id="tool-clear">Clear</button>
          <button type="button" id="markup-done" class="primary">Use this picture</button>
          <button type="button" id="markup-cancel">Cancel</button>
        </div>
        <canvas id="markup-canvas"></canvas>
      </div>
      <p id="comment-status" class="status" role="status"></p>
      <h3>Already done</h3>
      <div id="applied-comments"><p class="hint">Loading notes…</p></div>
    </section>`;

  const author = parent.querySelector("#comment-author");
  const text = parent.querySelector("#comment-text");
  const include = parent.querySelector("#comment-include-design");
  const includeWrap = parent.querySelector("#include-wrap");
  const status = parent.querySelector("#comment-status");
  const panel = parent.querySelector("#markup-panel");
  const canvas = parent.querySelector("#markup-canvas");
  const ctx = canvas.getContext("2d");
  const pinBtn = parent.querySelector("#comment-pin");
  const pinUndo = parent.querySelector("#pin-undo");
  const pinClear = parent.querySelector("#pin-clear");
  const pinHint = parent.querySelector("#pin-hint");
  const pinList = parent.querySelector("#pin-list");
  let marked = null;
  let imageReady = false;
  let tool = "pen";
  let drawing = null;
  let pins = [];
  let pinMode = false;

  if (!api.allowDesign) includeWrap.hidden = true;
  if (!api.pickPoint) {
    pinBtn.hidden = true;
    pinUndo.hidden = true;
    pinClear.hidden = true;
  }

  function setTool(next) {
    tool = next;
    parent.querySelector("#tool-pen").setAttribute("aria-pressed", String(next === "pen"));
    parent.querySelector("#tool-pen").classList.toggle("primary", next === "pen");
    parent.querySelector("#tool-circle").setAttribute("aria-pressed", String(next === "circle"));
    parent.querySelector("#tool-circle").classList.toggle("primary", next === "circle");
  }

  function showPinHintOnce() {
    try {
      if (localStorage.getItem(HINT_KEY)) return;
      localStorage.setItem(HINT_KEY, "1");
    } catch { /* private mode */ }
    pinHint.hidden = false;
  }

  function setPinMode(on) {
    pinMode = Boolean(on);
    pinBtn.setAttribute("aria-pressed", String(pinMode));
    pinBtn.classList.toggle("primary", pinMode);
    if (pinMode) {
      showPinHintOnce();
      pinHint.hidden = false;
      status.textContent = "Tap where you want the change";
      status.className = "status";
    } else {
      pinHint.hidden = true;
    }
    api.setPinMode?.(pinMode);
  }

  function refreshPins() {
    pinUndo.disabled = !pins.length;
    pinClear.disabled = !pins.length;
    pinList.hidden = !pins.length;
    if (!pins.length) {
      pinList.innerHTML = "";
    } else {
      pinList.innerHTML = pins.map((pin) => {
        const part = pin.partName || pin.partId || "model";
        const label = pin.label ? ` · ${escapeHtml(pin.label)}` : "";
        return `<div class="pin-row">
          <span class="pin-num">${pin.n}</span>
          <span>${escapeHtml(part)}${label}<br><span class="hint">${pin.pos.map((n) => n.toFixed(1)).join(", ")} mm</span></span>
          <label class="pin-label-edit">Name
            <input data-pin-n="${pin.n}" maxlength="40" placeholder="hinge pin" value="${escapeAttr(pin.label || "")}">
          </label>
        </div>`;
      }).join("");
      pinList.querySelectorAll("input[data-pin-n]").forEach((input) => {
        input.onchange = () => {
          const pin = pins.find((p) => p.n === Number(input.dataset.pinN));
          if (!pin) return;
          const label = input.value.trim();
          if (label) pin.label = label;
          else delete pin.label;
          api.setPins?.(pins);
        };
      });
    }
    api.setPins?.(pins);
  }

  function addPin(hit) {
    if (!hit || !Array.isArray(hit.pos)) return;
    const pin = {
      n: pins.length + 1,
      pos: hit.pos.map((n) => Math.round(Number(n) * 10) / 10),
    };
    if (hit.partId) pin.partId = String(hit.partId);
    if (hit.partName) pin.partName = String(hit.partName);
    pins = [...pins, pin];
    refreshPins();
    status.textContent = `Pin ${pin.n} placed`;
    status.className = "status good";
  }

  pinBtn.onclick = () => setPinMode(!pinMode);
  pinUndo.onclick = () => {
    pins = pins.slice(0, -1).map((pin, i) => ({ ...pin, n: i + 1 }));
    refreshPins();
    status.textContent = pins.length ? "Pin removed" : "Pins cleared";
    status.className = "status";
  };
  pinClear.onclick = () => {
    pins = [];
    refreshPins();
    status.textContent = "Pins cleared";
    status.className = "status";
  };

  if (api.pickPoint) {
    api.onPickPoint?.((hit) => {
      if (!pinMode) return;
      addPin(hit);
    });
  }

  parent.querySelector("#tool-pen").onclick = () => setTool("pen");
  parent.querySelector("#tool-circle").onclick = () => setTool("circle");
  parent.querySelector("#tool-clear").onclick = () => {
    if (marked) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(marked, 0, 0, canvas.width, canvas.height);
    }
  };

  parent.querySelector("#comment-mark").onclick = () => {
    setPinMode(false);
    const src = api.canvas();
    if (!src) {
      status.textContent = "The picture is not ready yet.";
      return;
    }
    const shot = document.createElement("canvas");
    const edge = Math.max(src.width, src.height);
    const k = edge > 1280 ? 1280 / edge : 1;
    shot.width = Math.round(src.width * k);
    shot.height = Math.round(src.height * k);
    shot.getContext("2d").drawImage(src, 0, 0, shot.width, shot.height);
    marked = shot;
    canvas.width = shot.width;
    canvas.height = shot.height;
    ctx.drawImage(shot, 0, 0);
    panel.hidden = false;
    imageReady = false;
  };

  function point(e) {
    const r = canvas.getBoundingClientRect();
    const sx = canvas.width / r.width;
    const sy = canvas.height / r.height;
    return [(e.clientX - r.left) * sx, (e.clientY - r.top) * sy];
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (!marked) return;
    canvas.setPointerCapture(e.pointerId);
    const [x, y] = point(e);
    drawing = { x, y, snapshot: ctx.getImageData(0, 0, canvas.width, canvas.height) };
    ctx.strokeStyle = "#e10600";
    ctx.lineWidth = Math.max(3, canvas.width / 240);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(x, y);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!drawing) return;
    const [x, y] = point(e);
    if (tool === "pen") {
      ctx.lineTo(x, y);
      ctx.stroke();
    } else {
      ctx.putImageData(drawing.snapshot, 0, 0);
      ctx.beginPath();
      ctx.strokeStyle = "#e10600";
      ctx.lineWidth = Math.max(3, canvas.width / 240);
      const r = Math.hypot(x - drawing.x, y - drawing.y);
      ctx.arc(drawing.x, drawing.y, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  });
  canvas.addEventListener("pointerup", () => { drawing = null; });
  canvas.addEventListener("pointercancel", () => { drawing = null; });

  parent.querySelector("#markup-cancel").onclick = () => { panel.hidden = true; imageReady = false; };
  parent.querySelector("#markup-done").onclick = () => {
    imageReady = true;
    panel.hidden = false;
    status.textContent = "Picture attached.";
    status.className = "status good";
  };

  async function refreshApplied() {
    const host = parent.querySelector("#applied-comments");
    const project = api.projectId();
    if (/^d[a-z0-9]+$/i.test(project)) {
      host.innerHTML = `<p class="hint">Notes from the shop show up here after they are built.</p>`;
      return;
    }
    try {
      const res = await fetch(`${project}/comments.json`, { cache: "no-store" });
      if (!res.ok) throw new Error("none");
      const rows = await res.json();
      if (!rows.length) {
        host.innerHTML = `<p class="hint">Nothing has been built from a note yet.</p>`;
        return;
      }
      host.innerHTML = rows.map((row) => `
        <article class="note">
          <header>
            <span class="pill">${escapeHtml(row.status || "open")}</span>
            <strong>${escapeHtml(row.author || "Someone")}</strong>
            <span class="hint">v${escapeHtml(row.version ?? "")} · ${escapeHtml(row.date || "")}</span>
          </header>
          <p>${escapeHtml(row.comment || "")}</p>
          ${row.summary ? `<p class="summary">${escapeHtml(row.summary)}</p>` : ""}
        </article>`).join("");
    } catch {
      host.innerHTML = `<p class="hint">Notes from the shop show up here after they are built.</p>`;
    }
  }

  function renderPartTags() {
    const host = parent.querySelector("#part-tags");
    const choices = api.partChoices ? api.partChoices() : [];
    const picked = new Set((api.parts ? api.parts() : []).map((part) => String(part.id)));
    if (!choices.length) {
      host.innerHTML = "";
      return;
    }
    host.innerHTML = `<p class="hint">Tag a part</p>${choices.map((part) => `
      <label class="check"><input type="checkbox" data-part-id="${escapeAttr(part.id)}" data-part-name="${escapeAttr(part.name)}" ${picked.has(String(part.id)) ? "checked" : ""}> ${escapeHtml(part.name)}</label>`).join("")}`;
  }

  parent.querySelector("#comment-send").onclick = async () => {
    const comment = text.value.trim();
    if (!comment) {
      status.textContent = "Write what should change.";
      status.className = "status bad";
      return;
    }
    setPinMode(false);
    const parts = [...parent.querySelectorAll("#part-tags input:checked")].map((input) => ({
      id: input.dataset.partId,
      name: input.dataset.partName,
    }));
    const payload = commentPayload({
      project: api.projectId(),
      comment,
      author: author.value.trim(),
      image: imageReady && marked ? shrinkCanvas(canvas) : "",
      design: include.checked && api.design ? api.design() : null,
      parts,
      pins,
    });
    const body = JSON.stringify(payload);
    if (body.length > 1100000) {
      status.textContent = "That picture is still too big to send. Clear the marks or leave the shapes out.";
      status.className = "status bad";
      return;
    }
    status.textContent = "Sending…";
    status.className = "status";
    const tempId = beginSent({
      project: payload.project,
      comment: payload.comment,
      author: payload.author || "",
      parts: payload.parts || [],
      pins: payload.pins || [],
      hasImage: Boolean(payload.image),
    });
    try {
      const url = await loadConfig();
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
      });
      if (!res.ok) throw new Error((await res.text()) || res.statusText);
      await finishSent(tempId, res);
      status.textContent = pins.length
        ? `Sent with ${pins.length} pin${pins.length === 1 ? "" : "s"} — Builder Bob is on it`
        : "Sent, Builder Bob is on it";
      status.className = "status good";
      text.value = "";
      pins = [];
      refreshPins();
      imageReady = false;
      panel.hidden = true;
    } catch (err) {
      dropSent(tempId);
      status.textContent = "The desk bell did not answer. Check the worker URL in config.json.";
      status.className = "status bad";
      console.error(err);
    }
  };

  refreshApplied();
  renderPartTags();
  refreshPins();
  return {
    refreshApplied,
    refreshParts: renderPartTags,
    destroy() {
      setPinMode(false);
      pins = [];
      api.setPins?.([]);
    },
  };
}

export function commentPayload({ project, comment, author, image, design, parts, pins }) {
  const payload = {
    project,
    comment,
    text: comment,
  };
  if (author) payload.author = author;
  if (image) payload.image = image;
  if (design) payload.design = design;
  if (parts && parts.length) {
    payload.parts = parts.map((part) => ({ id: String(part.id), name: String(part.name || "") }));
  }
  const parsed = readPins(pins);
  if (parsed.list && parsed.list.length) payload.pins = parsed.list;
  return payload;
}

export { pinSummary };

function escapeHtml(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function escapeAttr(s) {
  return escapeHtml(s);
}
