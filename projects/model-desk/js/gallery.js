import { deleteDesign, listDesigns, newDesign, saveDesign } from "./store.js";

export async function showGallery(app) {
  document.body.dataset.view = "gallery";
  document.title = "Model Desk";
  app.innerHTML = `<p class="page">Loading designs…</p>`;
  let catalog = { projects: [] };
  try {
    catalog = await fetch("catalog.json", { cache: "no-store" }).then((r) => r.json());
  } catch { /* empty catalog still shows local designs */ }
  const local = listDesigns().sort((a, b) => (b.updated || "").localeCompare(a.updated || ""));
  app.innerHTML = `
    <div class="page">
      <h1>Model Desk</h1>
      <p class="lede">Design a print for the Bambu Lab X2D, pull the parts to see if they move, and leave a note. No logins. Each laptop keeps its own shapes until you export them or send a comment.</p>
      <div class="row" style="margin-bottom:1rem">
        <a class="btn primary" href="#/edit" id="new-design">New shape</a>
      </div>
      <div class="cards" id="project-cards"></div>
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
        <p>Version ${p.version}. ${escapeHtml(p.summary || "")}</p>
        <div class="row">
          <a class="btn primary" href="#/p/${encodeURIComponent(p.id)}">Open</a>
          <a class="btn" href="#/edit?project=${encodeURIComponent(p.id)}">Open in editor</a>
        </div>
      </div>
    </article>`).join("") || `<p class="hint">No projects yet.</p>`;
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
  return { destroy() {} };
}

function escapeHtml(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function escapeAttr(s) { return escapeHtml(s).replace(/"/g, "&quot;"); }
