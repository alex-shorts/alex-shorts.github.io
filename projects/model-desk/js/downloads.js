/** Build the Files download list for a project manifest (STL / 3MF / STEP + rebuild notes). */

function escapeHtml(value) {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function fmtMatchMm(mm) {
  const n = Number(mm);
  if (!Number.isFinite(n)) return null;
  const rounded = Math.round(n * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

/** Kid-friendly rebuild chip, e.g. "Rebuilt from STL — matches within 0.32 mm". */
export function rebuildLabel(rebuild) {
  if (!rebuild || typeof rebuild !== "object") return "";
  const match = fmtMatchMm(rebuild.matchMm ?? rebuild.hausdorffMm ?? rebuild.withinMm);
  const from = String(rebuild.from || "STL").toUpperCase() === "STEP" ? "STEP" : "STL";
  if (match == null) return `Rebuilt from ${from}`;
  return `Rebuilt from ${from} — matches within ${match} mm`;
}

function link(href, label) {
  return `<a class="btn" href="${href}" download>${escapeHtml(label)}</a>`;
}

/**
 * @param {string} project project folder id
 * @param {object} man manifest.json
 * @returns {string} HTML for #downloads
 */
export function downloadsMarkup(project, man) {
  const parts = Array.isArray(man?.parts) ? man.parts : [];
  const plates = Array.isArray(man?.plates) ? man.plates : [];
  const rebuilds = Array.isArray(man?.rebuilds) ? man.rebuilds : [];
  const bits = [];

  for (const p of parts) {
    if (p?.file) bits.push(link(`${project}/${encodeURI(p.file)}`, `STL · ${p.name || p.id || "part"}`));
    if (p?.step) bits.push(link(`${project}/${encodeURI(p.step)}`, `STEP · ${p.name || p.id || "part"}`));
    if (p?.threeMf) bits.push(link(`${project}/${encodeURI(p.threeMf)}`, `3MF · ${p.name || p.id || "part"}`));
    const label = rebuildLabel(p?.rebuild);
    if (label) bits.push(`<p class="rebuild-note" role="note">${escapeHtml(label)}</p>`);
  }

  for (const plate of plates) {
    bits.push(link(`${project}/${encodeURI(plate)}`, `3MF · ${String(plate).split("/").pop()}`));
  }

  for (const r of rebuilds) {
    const name = r.name || "Rebuild";
    if (r.stl) bits.push(link(`${project}/${encodeURI(r.stl)}`, `STL · ${name}`));
    if (r.threeMf) bits.push(link(`${project}/${encodeURI(r.threeMf)}`, `3MF · ${name}`));
    if (r.step) bits.push(link(`${project}/${encodeURI(r.step)}`, `STEP · ${name}`));
    const label = rebuildLabel(r);
    if (label) bits.push(`<p class="rebuild-note" role="note">${escapeHtml(label)}</p>`);
  }

  if (man?.step) bits.push(link(`${project}/${encodeURI(man.step)}`, `STEP · ${man.name || project}`));

  return bits.join("");
}
