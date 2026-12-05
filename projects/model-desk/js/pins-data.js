/** Numbered 3D comment pin helpers (no renderer). */

export function emptyPins() {
  return [];
}

/** Normalize and cap a pin list from the desk or the worker. */
export function readPins(value) {
  if (value == null) return { list: [] };
  if (!Array.isArray(value)) return { error: "Pins must be a list" };
  if (value.length > 20) return { error: "Too many pins on one note" };
  const list = [];
  for (let i = 0; i < value.length; i++) {
    const item = value[i];
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return { error: "Each pin needs a position" };
    }
    const pos = item.pos || item.position;
    if (!Array.isArray(pos) || pos.length < 3) return { error: "Each pin needs x, y, z in mm" };
    const x = Number(pos[0]);
    const y = Number(pos[1]);
    const z = Number(pos[2]);
    if (![x, y, z].every(Number.isFinite)) return { error: "Pin positions must be numbers" };
    if (Math.abs(x) > 2000 || Math.abs(y) > 2000 || Math.abs(z) > 2000) {
      return { error: "Pin is too far from the model" };
    }
    const pin = {
      n: Number.isFinite(Number(item.n)) ? Math.round(Number(item.n)) : i + 1,
      pos: [roundMm(x), roundMm(y), roundMm(z)],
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

export function pinSummary(pins) {
  if (!pins || !pins.length) return "";
  return pins.map((pin) => {
    const where = `${pin.pos[0]}, ${pin.pos[1]}, ${pin.pos[2]} mm`;
    const part = pin.partName || pin.partId || "";
    const label = pin.label ? ` “${pin.label}”` : "";
    const on = part ? ` on ${part}` : "";
    return `#${pin.n}${label}${on} at ${where}`;
  }).join("; ");
}

function roundMm(n) {
  return Math.round(n * 10) / 10;
}
