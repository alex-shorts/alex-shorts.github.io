const FAV_KEY = "3d-prints.favorites.v1";
const HANDOFF_KEY = "model-desk.catalog-handoff.v1";
const PAGE = 36;

const state = {
  items: [],
  categories: [],
  query: "",
  category: "all",
  commercial: false,
  hasTime: false,
  hasPhoto: false,
  sort: "featured",
  shown: PAGE,
  favs: loadFavs(),
};

const els = {
  pills: document.getElementById("pills"),
  grid: document.getElementById("grid"),
  empty: document.getElementById("empty"),
  more: document.getElementById("show-more"),
  search: document.getElementById("search"),
  sort: document.getElementById("sort"),
  commercial: document.getElementById("filter-commercial"),
  time: document.getElementById("filter-time"),
  photo: document.getElementById("filter-photo"),
  count: document.getElementById("result-count"),
  favCount: document.getElementById("fav-count"),
  favList: document.getElementById("fav-list"),
  toast: document.getElementById("toast"),
};

function loadFavs() {
  try {
    const raw = JSON.parse(localStorage.getItem(FAV_KEY) || "null");
    if (raw && typeof raw === "object" && raw.items && typeof raw.items === "object") return raw;
  } catch { /* start empty */ }
  return { version: 1, items: {} };
}

function saveFavs() {
  localStorage.setItem(FAV_KEY, JSON.stringify(state.favs));
}

function toast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => els.toast.classList.remove("show"), 1800);
}

function escapeHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function sourceText(item) {
  return (item.sourceList || []).join(" ");
}

function haystack(item) {
  return [
    item.title,
    item.description,
    item.subcategory,
    item.category,
    sourceText(item),
    (item.tags || []).join(" "),
    item.license || "",
  ].join(" ").toLowerCase();
}

function imageSrc(item) {
  return item.image || item.localImage || item.imageUrl || "";
}

function absUrl(path) {
  if (!path) return "";
  try { return new URL(path, location.href).href; } catch { return path; }
}

function isFav(id) {
  return Boolean(state.favs.items[id]);
}

function favCount() {
  return Object.keys(state.favs.items).length;
}

function filtered() {
  const q = state.query.trim().toLowerCase();
  let list = state.items.filter((item) => {
    if (state.category === "favorites" && !isFav(item.id)) return false;
    if (state.category !== "all" && state.category !== "favorites" && item.category !== state.category) return false;
    if (state.commercial && item.commercialUse !== true) return false;
    if (state.hasTime && !item.printTime) return false;
    if (state.hasPhoto && !imageSrc(item)) return false;
    if (q && !haystack(item).includes(q)) return false;
    return true;
  });
  list = list.slice().sort((a, b) => {
    if (state.sort === "az") return a.title.localeCompare(b.title);
    if (state.sort === "category") {
      return a.category.localeCompare(b.category) || a.title.localeCompare(b.title);
    }
    const feat = Number(Boolean(b.featured)) - Number(Boolean(a.featured));
    if (feat) return feat;
    const date = String(b.addedDate || "").localeCompare(String(a.addedDate || ""));
    if (date) return date;
    return (a.rank ?? 0) - (b.rank ?? 0);
  });
  return list;
}

function counts() {
  const map = { all: state.items.length, favorites: favCount() };
  for (const cat of state.categories) map[cat] = 0;
  for (const item of state.items) map[item.category] = (map[item.category] || 0) + 1;
  return map;
}

function renderPills() {
  const map = counts();
  const pills = [
    { id: "all", label: "All" },
    { id: "favorites", label: "Favorites" },
    ...state.categories.map((c) => ({ id: c, label: c })),
  ];
  els.pills.innerHTML = pills.map((p) => `
    <button type="button" class="pill${state.category === p.id ? " on" : ""}" data-cat="${escapeHtml(p.id)}" role="tab" aria-selected="${state.category === p.id}">
      ${escapeHtml(p.label)} <span class="n">${map[p.id] || 0}</span>
    </button>`).join("");
}

function photoHtml(item) {
  const src = imageSrc(item);
  if (!src) {
    return `<div class="placeholder">No photo yet</div>`;
  }
  return `<img src="${escapeHtml(src)}" alt="" loading="lazy" decoding="async" data-fallback="1" />`;
}

function cardHtml(item) {
  const fav = isFav(item.id);
  const commercial = item.commercialUse === true ? `<span class="badge ok">Commercial OK</span>` : "";
  const time = item.printTime ? `<span class="badge time">${escapeHtml(item.printTime)}</span>` : "";
  const sub = item.subcategory ? `<span class="badge sub">${escapeHtml(item.subcategory)}</span>` : "";
  return `<article class="card${fav ? " fav" : ""}" data-id="${escapeHtml(item.id)}">
    <div class="photo">
      ${photoHtml(item)}
      <button type="button" class="star" data-star="${escapeHtml(item.id)}" aria-pressed="${fav}" aria-label="${fav ? "Remove from favorites" : "Add to favorites"}">${fav ? "★" : "☆"}</button>
    </div>
    <div class="body">
      <h3><a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.title)}</a></h3>
      <div class="badges">
        <span class="badge">${escapeHtml(item.category)}</span>
        ${sub}${commercial}${time}
      </div>
      <p class="desc">${escapeHtml(item.description || "")}</p>
      <div class="actions">
        <button type="button" class="btn" data-star="${escapeHtml(item.id)}">${fav ? "Starred" : "Favorite"}</button>
        <button type="button" class="btn primary" data-desk="${escapeHtml(item.id)}">Load in Model Desk</button>
      </div>
    </div>
  </article>`;
}

function bindImages(root) {
  root.querySelectorAll("img[data-fallback]").forEach((img) => {
    img.addEventListener("error", () => {
      const hold = document.createElement("div");
      hold.className = "placeholder";
      hold.textContent = "No photo yet";
      img.replaceWith(hold);
    }, { once: true });
  });
}

function renderGrid() {
  const list = filtered();
  const slice = list.slice(0, state.shown);
  els.grid.innerHTML = slice.map(cardHtml).join("");
  bindImages(els.grid);
  els.empty.hidden = list.length > 0;
  els.more.hidden = slice.length >= list.length;
  els.more.textContent = `Show more (${list.length - slice.length} left)`;
  els.count.textContent = `${list.length} print${list.length === 1 ? "" : "s"}`;
  els.favCount.textContent = String(favCount());
}

function favRecord(id) {
  return state.favs.items[id] || { note: "", status: "saved", savedAt: "" };
}

function renderFavs() {
  const ids = Object.keys(state.favs.items);
  const byId = new Map(state.items.map((i) => [i.id, i]));
  if (!ids.length) {
    els.favList.innerHTML = `<p class="empty">No favorites yet. Star a print to keep it here.</p>`;
    return;
  }
  els.favList.innerHTML = ids.map((id) => {
    const item = byId.get(id);
    const rec = favRecord(id);
    if (!item) {
      return `<article class="fav-item"><h3>${escapeHtml(id)}</h3><p class="hint">This print is no longer in the catalog.</p>
        <button type="button" class="btn" data-remove="${escapeHtml(id)}">Remove</button></article>`;
    }
    return `<article class="fav-item" data-id="${escapeHtml(id)}">
      <h3><a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.title)}</a></h3>
      <div class="fav-meta">
        <span class="badge">${escapeHtml(item.category)}</span>
        ${item.subcategory ? `<span class="badge sub">${escapeHtml(item.subcategory)}</span>` : ""}
      </div>
      <div class="status-row">
        <button type="button" data-status="${escapeHtml(id)}" data-value="saved" class="${rec.status === "saved" ? "on" : ""}">Saved</button>
        <button type="button" data-status="${escapeHtml(id)}" data-value="to-print" class="${rec.status === "to-print" ? "on" : ""}">To Print</button>
        <button type="button" data-status="${escapeHtml(id)}" data-value="printed" class="${rec.status === "printed" ? "on" : ""}">Printed</button>
      </div>
      <label>Note
        <textarea class="fav-note" data-note="${escapeHtml(id)}" maxlength="280" placeholder="Optional short note">${escapeHtml(rec.note || "")}</textarea>
      </label>
      <div class="actions">
        <button type="button" class="btn primary" data-desk="${escapeHtml(id)}">Load in Model Desk</button>
        <button type="button" class="btn" data-remove="${escapeHtml(id)}">Remove</button>
      </div>
    </article>`;
  }).join("");
}

function renderAll() {
  renderPills();
  renderGrid();
  renderFavs();
}

function toggleFav(id) {
  if (state.favs.items[id]) delete state.favs.items[id];
  else state.favs.items[id] = { note: "", status: "saved", savedAt: new Date().toISOString() };
  saveFavs();
  renderAll();
}

function itemById(id) {
  return state.items.find((i) => i.id === id);
}

function loadInDesk(id) {
  const item = itemById(id);
  if (!item) return;
  const payload = {
    from: "3d-prints",
    id: item.id,
    title: item.title,
    url: item.url,
    category: item.category,
    subcategory: item.subcategory || "",
    description: item.description || "",
    image: absUrl(imageSrc(item)),
    license: item.license || "",
    printTime: item.printTime || "",
    commercialUse: item.commercialUse,
    at: new Date().toISOString(),
  };
  try { localStorage.setItem(HANDOFF_KEY, JSON.stringify(payload)); } catch { /* query still works */ }
  const params = new URLSearchParams({
    from: "3d-prints",
    id: item.id,
    title: item.title,
    url: item.url || "",
    category: item.category || "",
  });
  location.href = `../model-desk/?${params.toString()}#/`;
}

function favoritesExport() {
  const byId = new Map(state.items.map((i) => [i.id, i]));
  return Object.entries(state.favs.items).map(([id, rec]) => {
    const item = byId.get(id) || { id, title: id };
    return {
      id,
      title: item.title,
      url: item.url || "",
      category: item.category || "",
      subcategory: item.subcategory || "",
      note: rec.note || "",
      status: rec.status || "saved",
      savedAt: rec.savedAt || "",
    };
  });
}

function markdownExport() {
  const rows = favoritesExport();
  if (!rows.length) return "# 3D print favorites\n\nNone yet.\n";
  return ["# 3D print favorites", "", ...rows.map((r) => {
    const bits = [`- [${r.title}](${r.url})`, r.category, r.status.replace("-", " ")];
    if (r.note) bits.push(r.note);
    return bits.join(" · ");
  }), ""].join("\n");
}

async function copyText(text, ok) {
  try {
    await navigator.clipboard.writeText(text);
    toast(ok);
  } catch {
    toast("Could not copy. Download JSON instead.");
  }
}

function importFavs(data) {
  const next = { version: 1, items: { ...state.favs.items } };
  const list = Array.isArray(data) ? data : Array.isArray(data?.favorites) ? data.favorites : Array.isArray(data?.items) ? data.items : null;
  if (list) {
    for (const row of list) {
      const id = typeof row === "string" ? row : row?.id;
      if (!id) continue;
      next.items[id] = {
        note: (row && row.note) || next.items[id]?.note || "",
        status: (row && row.status) || next.items[id]?.status || "saved",
        savedAt: (row && row.savedAt) || next.items[id]?.savedAt || new Date().toISOString(),
      };
    }
  } else if (data?.items && typeof data.items === "object" && !Array.isArray(data.items)) {
    for (const [id, rec] of Object.entries(data.items)) {
      next.items[id] = {
        note: rec?.note || "",
        status: rec?.status || "saved",
        savedAt: rec?.savedAt || new Date().toISOString(),
      };
    }
  } else {
    throw new Error("Unrecognized favorites file");
  }
  state.favs = next;
  saveFavs();
  renderAll();
}

function bind() {
  els.search.addEventListener("input", () => {
    state.query = els.search.value;
    state.shown = PAGE;
    renderGrid();
  });
  els.sort.addEventListener("change", () => {
    state.sort = els.sort.value;
    state.shown = PAGE;
    renderGrid();
  });
  els.pills.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-cat]");
    if (!btn) return;
    state.category = btn.dataset.cat;
    state.shown = PAGE;
    renderAll();
  });
  const toggle = (key, el) => {
    el.addEventListener("click", () => {
      state[key] = !state[key];
      el.setAttribute("aria-pressed", String(state[key]));
      state.shown = PAGE;
      renderGrid();
    });
  };
  toggle("commercial", els.commercial);
  toggle("hasTime", els.time);
  toggle("hasPhoto", els.photo);
  els.more.addEventListener("click", () => {
    state.shown += PAGE;
    renderGrid();
  });
  document.body.addEventListener("click", (e) => {
    const star = e.target.closest("[data-star]");
    if (star) { toggleFav(star.dataset.star); return; }
    const desk = e.target.closest("[data-desk]");
    if (desk) { loadInDesk(desk.dataset.desk); return; }
    const remove = e.target.closest("[data-remove]");
    if (remove) {
      delete state.favs.items[remove.dataset.remove];
      saveFavs();
      renderAll();
      return;
    }
    const status = e.target.closest("[data-status]");
    if (status) {
      const rec = favRecord(status.dataset.status);
      rec.status = status.dataset.value;
      state.favs.items[status.dataset.status] = rec;
      saveFavs();
      renderFavs();
    }
  });
  els.favList.addEventListener("input", (e) => {
    const note = e.target.closest("[data-note]");
    if (!note) return;
    const rec = favRecord(note.dataset.note);
    rec.note = note.value;
    state.favs.items[note.dataset.note] = rec;
    saveFavs();
  });
  document.getElementById("open-favs").onclick = () => document.body.classList.add("favs-open");
  document.getElementById("close-favs").onclick = () => document.body.classList.remove("favs-open");
  document.getElementById("export-md").onclick = () => copyText(markdownExport(), "Favorites Markdown copied");
  document.getElementById("export-json").onclick = () => copyText(JSON.stringify({ version: 1, favorites: favoritesExport() }, null, 2), "Favorites JSON copied");
  document.getElementById("download-json").onclick = () => {
    const blob = new Blob([JSON.stringify({ version: 1, favorites: favoritesExport() }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "3d-print-favorites.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  document.getElementById("import-json").onchange = async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    try {
      importFavs(JSON.parse(await file.text()));
      toast("Favorites restored");
    } catch (err) {
      toast("Could not import that file");
      console.error(err);
    }
  };
}

async function init() {
  bind();
  try {
    const res = await fetch("data/prints.json", { cache: "no-store" });
    if (!res.ok) throw new Error(res.statusText);
    const data = await res.json();
    state.categories = data.categories || [];
    state.items = data.items || [];
    renderAll();
  } catch (err) {
    els.grid.innerHTML = "";
    els.empty.hidden = false;
    els.empty.textContent = "Could not load data/prints.json.";
    console.error(err);
  }
}

init();
