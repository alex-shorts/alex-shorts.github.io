import { beginSent, dropSent, finishSent, startCommentDesk } from "./comment-log.js";
import { loadConfig } from "./comments.js?v=10";
import { filesSourceMarkup } from "./files-source.js?v=11";
import { deleteDesign, listDesigns, newDesign, saveDesign } from "./store.js?v=10";

const MAKERWORLD_URL = /^https?:\/\/(?:www\.)?makerworld\.com\/[^/?#]+\/models\/\d+(?:-[^/?#]*)?(?:[/?#]\S*)?$/i;
const HANDOFF_KEY = "model-desk.catalog-handoff.v1";
let stopFeed = () => {};

function readHandoff() {
  const params = new URLSearchParams(location.search);
  let stored = null;
  try { stored = JSON.parse(localStorage.getItem(HANDOFF_KEY) || "null"); } catch { stored = null; }
  const fromQuery = params.get("from") === "3d-prints" || params.get("id") || params.get("title") || params.get("url");
  if (!fromQuery && !(stored && stored.title)) return null;
  const handoff = {
    from: "3d-prints",
    id: params.get("id") || stored?.id || "",
    title: params.get("title") || stored?.title || "Catalog print",
    url: params.get("url") || stored?.url || "",
    category: params.get("category") || stored?.category || "",
    subcategory: stored?.subcategory || "",
    description: stored?.description || "",
    image: stored?.image || "",
    license: stored?.license || "",
    printTime: stored?.printTime || "",
    commercialUse: stored?.commercialUse,
  };
  if (!handoff.title && !handoff.url) return null;
  try { localStorage.setItem(HANDOFF_KEY, JSON.stringify({ ...stored, ...handoff, at: stored?.at || new Date().toISOString() })); } catch { /* card still shows */ }
  return handoff;
}

function clearHandoff() {
  try { localStorage.removeItem(HANDOFF_KEY); } catch { /* ignore */ }
  if (location.search) history.replaceState(null, "", location.pathname + (location.hash || "#/"));
}

function handoffMarkup(handoff) {
  if (!handoff) return "";
  const photo = handoff.image
    ? `<img src="${escapeAttr(handoff.image)}" alt="" data-handoff-img>`
    : `<div class="handoff-ph">No photo</div>`;
  const bits = [handoff.category, handoff.subcategory, handoff.printTime].filter(Boolean).map(escapeHtml).join(" · ");
  const license = handoff.license ? `<p class="hint">${escapeHtml(handoff.license)}</p>` : "";
  const makerworld = MAKERWORLD_URL.test(handoff.url || "");
  return `<article class="handoff-card" id="catalog-handoff">
    ${photo}
    <div>
      <p class="hint">From the 3D Prints catalog</p>
      <h2>${escapeHtml(handoff.title)}</h2>
      ${bits ? `<p>${bits}</p>` : ""}
      ${handoff.description ? `<p>${escapeHtml(handoff.description)}</p>` : ""}
      ${license}
      <div class="row">
        ${handoff.url ? `<a class="btn" href="${escapeAttr(handoff.url)}" target="_blank" rel="noopener noreferrer">Open source</a>` : ""}
        ${makerworld ? `<button type="button" class="primary" id="handoff-import">Import from MakerWorld</button>` : ""}
        <button type="button" id="handoff-shape">Start a new shape</button>
        <button type="button" id="handoff-dismiss">Dismiss</button>
      </div>
    </div>
  </article>`;
}

export async function showGallery(app) {
  document.body.dataset.view = "gallery";
  document.title = "Model Desk";
  app.innerHTML = `<p class="page">Loading designs…</p>`;
  let catalog = { projects: [] };
  try {
    catalog = await fetch("catalog.json", { cache: "no-store" }).then((r) => r.json());
  } catch { /* empty catalog still shows local designs */ }
  const local = listDesigns().sort((a, b) => (b.updated || "").localeCompare(a.updated || ""));
  const imports = new Map();
  await Promise.all((catalog.projects || []).map(async (project) => {
    if (project.source !== "makerworld") return;
    try {
      const res = await fetch(`${encodeURIComponent(project.id)}/import.json`, { cache: "no-store" });
      if (res.ok) imports.set(project.id, await res.json());
    } catch { /* the card still opens */ }
  }));
  const handoff = readHandoff();
  app.innerHTML = `
    <div class="page">
      <h1>Model Desk</h1>
      <p class="lede">Design a print for the Bambu Lab X2D, pull the parts to see if they move, and leave a note. No logins. Each laptop keeps its own shapes until you export them or send a comment.</p>
      ${handoffMarkup(handoff)}
      <div class="row" style="margin-bottom:1rem">
        <a class="btn primary" href="#/edit" id="new-design">New shape</a>
        <a class="btn" href="#/mold">Make a mold box</a>
        <button type="button" id="import-mw">Import from MakerWorld</button>
      </div>
      <form class="import-box" id="import-box" hidden>
        <h2>Import from MakerWorld</h2>
        <p class="hint">Paste a model link. No password. Builder Bob picks it up and adds it here. Personal use only — the author and license stay on the card.</p>
        <label>MakerWorld link
          <input id="import-url" type="url" inputmode="url" placeholder="https://makerworld.com/en/models/12345" autocomplete="off">
        </label>
        <label>Name <input id="import-author" maxlength="80" placeholder="Optional" autocomplete="nickname"></label>
        <div class="row">
          <button type="submit" class="primary" id="import-send">Send</button>
          <button type="button" id="import-cancel">Cancel</button>
        </div>
        <p id="import-status" class="status" role="status"></p>
      </form>
      <div class="cards" id="project-cards"></div>
      <section class="history-wrap" id="comment-history">
        <h2>Comment history</h2>
        <div class="history-panel" data-comment-history="*"><p class="hint">Loading comments…</p></div>
      </section>
      <div class="local-block">
        <h2>On this laptop</h2>
        <div class="cards" id="local-cards"></div>
      </div>
    </div>`;
  document.getElementById("new-design").addEventListener("click", (e) => {
    e.preventDefault();
    const doc = newDesign();
    try { saveDesign(doc); } catch { /* the editor will try again */ }
    location.hash = `#/edit?design=${doc.id}`;
  });
  document.getElementById("project-cards").innerHTML = (catalog.projects || []).map((p) => `
    <article class="card">
      <img src="${escapeAttr(p.thumb)}" alt="">
      <div class="body">
        <h2>${escapeHtml(p.name)}</h2>
        <div class="activity-slot" data-project-badge="${escapeAttr(p.id)}"></div>
        <p>Version ${p.version}. ${escapeHtml(p.summary || "")}</p>
        ${attribution(p)}
        ${filesSourceMarkup(imports.get(p.id))}
        <div class="row">
          <a class="btn primary" href="#/p/${encodeURIComponent(p.id)}">Open</a>
          <a class="btn" href="#/edit?project=${encodeURIComponent(p.id)}">Open in editor</a>
        </div>
      </div>
    </article>`).join("") || `<p class="hint">No projects yet.</p>`;
  mountImport();
  mountHandoff(handoff);
  const host = document.getElementById("local-cards");
  host.innerHTML = local.map((d) => `
    <article class="card">
      <div class="body">
        <h2>${escapeHtml(d.name)}</h2>
        <p>${d.shapes?.length || 0} shapes · ${escapeHtml((d.updated || "").slice(0, 10))}</p>
        <div class="row">
          <a class="btn primary" href="#/edit?design=${encodeURIComponent(d.id)}">Edit</a>
          <button type="button" data-delete="${escapeAttr(d.id)}">Delete</button>
        </div>
      </div>
    </article>`).join("") || `<p class="hint">Shapes you save in the editor show up here.</p>`;
  host.querySelectorAll("[data-delete]").forEach((btn) => {
    btn.onclick = () => {
      deleteDesign(btn.dataset.delete);
      showGallery(app);
    };
  });
  stopFeed();
  stopFeed = startCommentDesk({ project: "*" });
  return { destroy() { stopFeed(); stopFeed = () => {}; } };
}

export async function showAllComments(app) {
  stopFeed();
  document.body.dataset.view = "gallery";
  document.title = "Comment history — Model Desk";
  app.innerHTML = `
    <div class="page">
      <p class="hint"><a href="#/">All designs</a></p>
      <h1>Comment history</h1>
      <p class="lede">Every note sent to Builder Bob, newest first. Times are Chicago time.</p>
      <section class="history-wrap" id="comment-history">
        <div class="history-panel" data-comment-history="*"><p class="hint">Loading comments…</p></div>
      </section>
    </div>`;
  stopFeed = startCommentDesk({ project: "*" });
  return { destroy() { stopFeed(); stopFeed = () => {}; } };
}

function mountHandoff(handoff) {
  if (!handoff) return;
  const img = document.querySelector("[data-handoff-img]");
  if (img) {
    img.addEventListener("error", () => {
      const ph = document.createElement("div");
      ph.className = "handoff-ph";
      ph.textContent = "No photo";
      img.replaceWith(ph);
    }, { once: true });
  }
  const importBtn = document.getElementById("handoff-import");
  if (importBtn) {
    importBtn.onclick = () => {
      const box = document.getElementById("import-box");
      const url = document.getElementById("import-url");
      box.hidden = false;
      url.value = handoff.url || "";
      url.focus();
    };
    if (MAKERWORLD_URL.test(handoff.url || "")) {
      const box = document.getElementById("import-box");
      const url = document.getElementById("import-url");
      box.hidden = false;
      url.value = handoff.url || "";
    }
  }
  const shapeBtn = document.getElementById("handoff-shape");
  if (shapeBtn) {
    shapeBtn.onclick = () => {
      const doc = newDesign(handoff.title || "Catalog print");
      try { saveDesign(doc); } catch { /* editor will retry */ }
      location.hash = `#/edit?design=${doc.id}`;
    };
  }
  const dismiss = document.getElementById("handoff-dismiss");
  if (dismiss) {
    dismiss.onclick = () => {
      clearHandoff();
      document.getElementById("catalog-handoff")?.remove();
    };
  }
}

function mountImport() {
  const box = document.getElementById("import-box");
  const url = document.getElementById("import-url");
  const author = document.getElementById("import-author");
  const status = document.getElementById("import-status");
  const send = document.getElementById("import-send");
  document.getElementById("import-mw").onclick = () => {
    box.hidden = false;
    send.disabled = false;
    status.textContent = "";
    status.className = "status";
    url.focus();
  };
  document.getElementById("import-cancel").onclick = () => {
    box.hidden = true;
    status.textContent = "";
  };
  box.addEventListener("submit", async (event) => {
    event.preventDefault();
    const link = url.value.trim();
    if (!MAKERWORLD_URL.test(link)) {
      status.textContent = "That link needs to look like makerworld.com/en/models/12345.";
      status.className = "status bad";
      return;
    }
    const payload = {
      project: "makerworld",
      comment: `Import this MakerWorld model: ${link}`,
      kind: "import",
      url: link,
    };
    const who = author.value.trim();
    if (who) payload.author = who;
    status.textContent = "Sending…";
    status.className = "status";
    send.disabled = true;
    const tempId = beginSent({
      project: "makerworld",
      comment: payload.comment,
      author: payload.author || "",
      parts: [],
      kind: "import",
      url: link,
    });
    try {
      const endpoint = await loadConfig();
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error((await res.text()) || res.statusText);
      await finishSent(tempId, res);
      status.textContent = "Sent - it will appear in the gallery once imported";
      status.className = "status good";
      url.value = "";
    } catch (err) {
      dropSent(tempId);
      status.textContent = "The desk bell did not answer. Check the worker URL in config.json.";
      status.className = "status bad";
      send.disabled = false;
      console.error(err);
    }
  });
}

function attribution(project) {
  if (project.source !== "makerworld" && !project.author && !project.license) return "";
  const who = escapeHtml(project.author || "the maker");
  const license = escapeHtml(project.license || "see the model page");
  const link = /^https:\/\/(?:www\.)?makerworld\.com\//i.test(project.url || "")
    ? ` · <a href="${escapeAttr(project.url)}" target="_blank" rel="noopener noreferrer">MakerWorld</a>`
    : "";
  return `<p class="credit"><span class="tag">MakerWorld</span> By ${who} · ${license}${link}</p>
    <p class="hint">Personal use. Keep the author and license with this model.</p>`;
}

function escapeHtml(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function escapeAttr(s) { return escapeHtml(s).replace(/"/g, "&quot;"); }
