const KEY = "model-desk.designs.v1";

export function uid(prefix = "s") {
  return prefix + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);
}

function cleanShape(shape) {
  const out = {};
  for (const [k, v] of Object.entries(shape)) {
    if (k.startsWith("_")) continue;
    out[k] = k === "children" && Array.isArray(v) ? v.map(cleanShape) : v;
  }
  return out;
}

export function stripDoc(doc) {
  return {
    id: doc.id,
    name: doc.name,
    snap: doc.snap,
    updated: doc.updated,
    shapes: (doc.shapes || []).map(cleanShape),
  };
}

export function listDesigns() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function getDesign(id) {
  return listDesigns().find((d) => d.id === id) || null;
}

export function saveDesign(doc) {
  const all = listDesigns();
  const copy = stripDoc(doc);
  copy.updated = new Date().toISOString();
  const i = all.findIndex((d) => d.id === copy.id);
  if (i >= 0) all[i] = copy;
  else all.push(copy);
  localStorage.setItem(KEY, JSON.stringify(all));
  return copy;
}

export function deleteDesign(id) {
  localStorage.setItem(KEY, JSON.stringify(listDesigns().filter((d) => d.id !== id)));
}

export function newDesign(name = "New shape") {
  return { id: uid("d"), name, snap: 1, updated: new Date().toISOString(), shapes: [] };
}

export function downloadBlob(data, filename, type) {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}

export function safeName(name) {
  return (name || "design").replace(/[^\w .-]+/g, "").trim() || "design";
}
