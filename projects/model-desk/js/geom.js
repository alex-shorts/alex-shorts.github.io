/** Manifold solids, STL, and a single-plate X2D 3MF. Units are millimeters. */

let Manifold;
let CrossSection;
let Mesh;
let threeFont = null;
const stlData = new Map();

export async function initEngine() {
  const Module = (await import("../vendor/manifold.js")).default;
  const wasm = await Module();
  wasm.setup();
  Manifold = wasm.Manifold;
  CrossSection = wasm.CrossSection;
  Mesh = wasm.Mesh;
}

/** Manifold / CrossSection / Mesh after initEngine(). Used by mold-box and other tools. */
export function cadEngine() {
  if (!Manifold || !CrossSection || !Mesh) throw new Error("CAD engine is not ready yet");
  return { Manifold, CrossSection, Mesh };
}

export function setFont(font) {
  threeFont = font;
}

export function rememberSTL(key, positions, indices) {
  stlData.set(key, {
    positions: positions instanceof Float32Array ? positions : new Float32Array(positions),
    indices: indices instanceof Uint32Array ? indices : new Uint32Array(indices),
  });
}

export function hasSTL(key) {
  return stlData.has(key);
}

function statusName(m) {
  const s = m.status();
  return s && s.name ? s.name : String(s);
}

function meshArrays(m) {
  const mesh = m.getMesh();
  const stride = mesh.numProp;
  const count = mesh.vertProperties.length / stride;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = mesh.vertProperties[i * stride];
    positions[i * 3 + 1] = mesh.vertProperties[i * stride + 1];
    positions[i * 3 + 2] = mesh.vertProperties[i * stride + 2];
  }
  return { positions, indices: new Uint32Array(mesh.triVerts) };
}

function scaleBy(m, size) {
  if (!size || (size[0] === 1 && size[1] === 1 && size[2] === 1)) return m;
  const n = m.scale([size[0], size[1], size[2]]);
  m.delete();
  return n;
}

function withMirror(m, shape) {
  const mir = shape.mirror || [1, 1, 1];
  let cur = m;
  const planes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  planes.forEach((plane, i) => {
    if (mir[i] < 0) {
      const n = cur.mirror(plane);
      cur.delete();
      cur = n;
    }
  });
  return cur;
}

function rotateTranslate(m, shape) {
  let cur = m;
  const rot = shape.rot || [0, 0, 0];
  if (rot[0] || rot[1] || rot[2]) {
    const n = cur.rotate(rot[0] || 0, rot[1] || 0, rot[2] || 0);
    cur.delete();
    cur = n;
  }
  const p = shape.pos || [0, 0, 0];
  if (p[0] || p[1] || p[2]) {
    const n = cur.translate(p[0] || 0, p[1] || 0, p[2] || 0);
    cur.delete();
    cur = n;
  }
  return cur;
}

function primitive(shape) {
  const s = shape.size.map((n) => Math.max(0.4, Number(n) || 0.4));
  const seg = 64;
  switch (shape.type) {
    case "box":
      return Manifold.cube([s[0], s[1], s[2]], true);
    case "cylinder":
      return Manifold.cylinder(s[1], s[0] / 2, s[0] / 2, seg, true);
    case "sphere":
      return Manifold.sphere(s[0] / 2, seg);
    case "cone":
      return Manifold.cylinder(s[1], s[0] / 2, 0, seg, true);
    case "tube": {
      const outer = Manifold.cylinder(s[2], s[0] / 2, s[0] / 2, seg, true);
      const id = Math.min(s[1], s[0] - 0.8);
      if (id < 0.4) return outer;
      const inner = Manifold.cylinder(s[2] + 0.4, id / 2, id / 2, seg, true);
      const out = outer.subtract(inner);
      outer.delete();
      inner.delete();
      return out;
    }
    case "torus": {
      const tube = Math.max(0.4, s[1] / 2);
      const major = Math.max(tube + 0.6, s[0] / 2);
      const cs = CrossSection.circle(tube, 32).translate([major, 0]);
      const tor = cs.revolve(72);
      cs.delete();
      return tor;
    }
    case "wedge":
      return wedge(s[0], s[1], s[2]);
    case "pyramid":
      return pyramid(s[0], s[1], s[2]);
    case "lid":
      return dropInLid(s[0], s[1], s[2]);
    case "hinge":
      return filamentHinge(s[0], s[1], s[2]);
    case "screw_hole":
      return teardropHole(s[0], s[1], seg);
    case "magnet":
      return Manifold.cylinder(s[1], s[0] / 2, s[0] / 2, seg, true);
    default:
      return Manifold.cube([10, 10, 10], true);
  }
}

/** Drop-in lid plate: 45° bed chamfer via stepped rim, finger scoop on one edge. */
function dropInLid(w, d, t) {
  const thick = Math.max(1.6, t);
  const chamfer = Math.min(0.6, thick * 0.4, w * 0.08, d * 0.08);
  const steps = 3;
  let acc = null;
  for (let i = 0; i < steps; i++) {
    const k = i / (steps - 1);
    const inset = chamfer * (1 - k);
    const zw = thick / steps;
    const layer = Manifold.cube(
      [Math.max(1, w - 2 * inset), Math.max(1, d - 2 * inset), zw + 0.02],
      true
    ).translate([0, 0, -thick / 2 + zw * (i + 0.5)]);
    if (!acc) acc = layer;
    else {
      const next = acc.add(layer);
      acc.delete();
      layer.delete();
      acc = next;
    }
  }
  const scoopR = Math.min(7, w * 0.16, d * 0.3);
  const scoop = Manifold.cylinder(thick + 2, scoopR, scoopR, 28, true)
    .rotate(90, 0, 0)
    .translate([0, d / 2 + scoopR * 0.25, thick * 0.2]);
  const out = acc.subtract(scoop);
  acc.delete();
  scoop.delete();
  return out;
}

/** Round hole with a 45° teardrop tip on +Z (print-friendly when the axis is horizontal). */
function teardropHole(diameter, depth, seg = 48) {
  const r = Math.max(0.4, diameter / 2);
  const h = Math.max(0.8, depth);
  const cyl = Manifold.cylinder(h, r, r, seg, true);
  // Square diamond sitting on the circle gives a printable pointed top.
  const tip = Manifold.cube([r * Math.SQRT2, r * Math.SQRT2, h], true)
    .rotate(0, 0, 45)
    .translate([0, 0, r * 0.5]);
  const out = cyl.add(tip);
  cyl.delete();
  tip.delete();
  return out;
}

/**
 * Filament-pin hinge on the bed.
 * Two leaves, interleaved knuckles, 0.3 mm knuckle gap, teardrop holes for 1.75 mm filament.
 * size = [length along pin, leaf depth, leaf thickness]
 */
function filamentHinge(length, leafDepth, thickness) {
  const L = Math.max(18, length);
  const leaf = Math.max(8, leafDepth);
  const t = Math.max(2.4, thickness);
  const knuckleOd = Math.max(5.5, t * 1.85);
  const knuckleR = knuckleOd / 2;
  const holeR = (1.75 + 0.35) / 2;
  const gap = 0.3;
  const knuckles = 5;
  const pitch = L / knuckles;
  const knuckleLen = Math.max(1.2, pitch - gap);

  function leafSolid(side) {
    const plateX = side * (leaf / 2 + 0.4);
    let acc = Manifold.cube([leaf, L, t], true).translate([plateX, 0, 0]);
    for (let i = 0; i < knuckles; i++) {
      const mine = side < 0 ? i % 2 === 0 : i % 2 === 1;
      if (!mine) continue;
      const y = -L / 2 + pitch * i + pitch / 2;
      const barrel = Manifold.cylinder(knuckleLen, knuckleR, knuckleR, 28, true)
        .rotate(90, 0, 0)
        .translate([0, y, knuckleR - t / 2]);
      const bridge = Manifold.cube([knuckleR + 1.2, knuckleLen * 0.9, t], true)
        .translate([side * (knuckleR * 0.55), y, 0]);
      const kn = barrel.add(bridge);
      barrel.delete();
      bridge.delete();
      const next = acc.add(kn);
      acc.delete();
      kn.delete();
      acc = next;
    }
    const bore = teardropHole(holeR * 2, L + 4, 28)
      .rotate(90, 0, 0)
      .translate([0, 0, knuckleR - t / 2]);
    const cut = acc.subtract(bore);
    acc.delete();
    bore.delete();
    return cut;
  }

  const left = leafSolid(-1);
  const right = leafSolid(1);
  const both = left.add(right);
  left.delete();
  right.delete();
  return both;
}

function wedge(w, d, h) {
  const tri = new CrossSection([[[0, 0], [w, 0], [w / 2, h]]]);
  let m = tri.extrude(d, 0, 0, [1, 1], true);
  tri.delete();
  const spun = m.rotate(90, 0, 0);
  m.delete();
  const placed = spun.translate(-w / 2, 0, -h / 2);
  spun.delete();
  return placed;
}

function pyramid(w, d, h) {
  return Manifold.hull([
    [-w / 2, -d / 2, -h / 2],
    [w / 2, -d / 2, -h / 2],
    [w / 2, d / 2, -h / 2],
    [-w / 2, d / 2, -h / 2],
    [0, 0, h / 2],
  ]);
}

const GLYPHS = {
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "00010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "10101", "01010"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  "!": ["00100", "00100", "00100", "00100", "00100", "00000", "00100"],
};

function blockText(text, fontSize, height) {
  const rows = 7;
  const cols = 5;
  const cell = fontSize / rows;
  const gap = cell;
  const polys = [];
  let x0 = 0;
  const upper = text.toUpperCase();
  for (const ch of upper) {
    const glyph = GLYPHS[ch] || GLYPHS[" "];
    glyph.forEach((row, y) => {
      for (let x = 0; x < cols; x++) {
        if (row[x] !== "1") continue;
        const x1 = x0 + x * cell;
        const y1 = (rows - 1 - y) * cell;
        polys.push([
          [x1, y1],
          [x1 + cell * 0.92, y1],
          [x1 + cell * 0.92, y1 + cell * 0.92],
          [x1, y1 + cell * 0.92],
        ]);
      }
    });
    x0 += cols * cell + gap;
  }
  if (!polys.length) return Manifold.cube([fontSize, fontSize * 0.2, height], true);
  let cs = new CrossSection(polys);
  const b = cs.bounds();
  const cx = (b.min[0] + b.max[0]) / 2;
  const cy = (b.min[1] + b.max[1]) / 2;
  const centered = cs.translate(-cx, -cy);
  cs.delete();
  const m = centered.extrude(Math.max(0.4, height), 0, 0, [1, 1], true);
  centered.delete();
  return m;
}

function fontText(text, fontSize, height) {
  const shapes = threeFont.generateShapes(text || "Hi", fontSize);
  const polys = [];
  for (const sh of shapes) {
    const outer = sh.getPoints(12).map((p) => [p.x, p.y]);
    if (outer.length >= 3) polys.push(outer);
    for (const hole of sh.holes || []) {
      const hp = hole.getPoints(8).map((p) => [p.x, p.y]);
      if (hp.length >= 3) polys.push(hp);
    }
  }
  if (!polys.length) return blockText(text, fontSize, height);
  let cs = new CrossSection(polys);
  const b = cs.bounds();
  const cx = (b.min[0] + b.max[0]) / 2;
  const cy = (b.min[1] + b.max[1]) / 2;
  const centered = cs.translate(-cx, -cy);
  cs.delete();
  const m = centered.extrude(Math.max(0.4, height), 0, 0, [1, 1], true);
  centered.delete();
  if (!String(statusName(m)).includes("NoError") || m.volume() < 0.01) {
    m.delete();
    return blockText(text, fontSize, height);
  }
  return m;
}

function stlManifold(shape) {
  const data = stlData.get(shape.stlKey);
  if (!data) throw new Error(`STL “${shape.name || shape.stlKey}” is not loaded yet`);
  return Manifold.ofMesh(new Mesh({
    numProp: 3,
    vertProperties: data.positions,
    triVerts: data.indices,
  }));
}

/** Solid in its own frame: centered, no position or rotation, no group/STL scale. */
export function localManifold(shape) {
  if (shape.type === "group") {
    const acc = csg(shape.children || []);
    if (!acc) return null;
    return withMirror(acc, shape);
  }
  let m;
  if (shape.type === "stl") m = stlManifold(shape);
  else if (shape.type === "text") {
    m = threeFont
      ? fontText(shape.text || "Hi", shape.size[0], shape.size[1])
      : blockText(shape.text || "Hi", shape.size[0], shape.size[1]);
  } else m = primitive(shape);
  return withMirror(m, shape);
}

function csg(children) {
  const solids = [];
  const holes = [];
  for (const child of children) {
    let m = localManifold(child);
    if (!m) continue;
    if (child.type === "stl" || child.type === "group") m = scaleBy(m, child.size);
    m = rotateTranslate(m, child);
    (child.role === "hole" ? holes : solids).push(m);
  }
  if (!solids.length) {
    holes.forEach((h) => h.delete());
    return null;
  }
  let acc = solids[0];
  for (let i = 1; i < solids.length; i++) {
    const n = acc.add(solids[i]);
    acc.delete();
    solids[i].delete();
    acc = n;
  }
  for (const h of holes) {
    const n = acc.subtract(h);
    acc.delete();
    h.delete();
    acc = n;
  }
  return acc;
}

/** Triangles for the editor. A preview mesh that is not a solid still draws. */
export function previewArrays(shape) {
  try {
    return localArrays(shape);
  } catch (err) {
    if (shape.type === "stl") {
      const data = stlData.get(shape.stlKey);
      if (data) return { positions: data.positions, indices: data.indices, volume: 0 };
    }
    throw err;
  }
}

export function localArrays(shape) {
  const m = localManifold(shape);
  if (!m) return null;
  const name = statusName(m);
  const arrays = meshArrays(m);
  const volume = m.volume();
  m.delete();
  if (!name.includes("NoError")) throw new Error(`Shape is not a solid (${name})`);
  return { ...arrays, volume };
}

function worldManifold(shape) {
  let m = localManifold(shape);
  if (!m) return null;
  if (shape.type === "stl" || shape.type === "group") m = scaleBy(m, shape.size);
  return rotateTranslate(m, shape);
}

export function printable(doc) {
  const solids = [];
  let skippedHoles = 0;
  for (const shape of doc.shapes) {
    if (shape.role === "hole") {
      skippedHoles += 1;
      continue;
    }
    const m = worldManifold(shape);
    if (m) solids.push(m);
  }
  if (!solids.length) return { error: "Nothing to export. A hole only counts after you group it with a solid." };
  let acc = solids[0];
  for (let i = 1; i < solids.length; i++) {
    const n = acc.add(solids[i]);
    acc.delete();
    solids[i].delete();
    acc = n;
  }
  const name = statusName(acc);
  const arrays = meshArrays(acc);
  const volume = acc.volume();
  acc.delete();
  if (!name.includes("NoError")) return { error: `Export is not a solid (${name})` };
  return { ...arrays, volume, status: name, skippedHoles };
}

/** One world-space solid per shape. `ids` limits the list to a selection. */
export function exportParts(doc, ids) {
  const want = ids ? new Set(ids) : null;
  const parts = [];
  let skippedHoles = 0;
  for (const shape of doc.shapes || []) {
    if (want && !want.has(shape.id)) continue;
    if (shape.role === "hole") {
      skippedHoles += 1;
      continue;
    }
    const m = worldManifold(shape);
    if (!m) continue;
    const status = statusName(m);
    const arrays = meshArrays(m);
    m.delete();
    if (!status.includes("NoError")) {
      return { error: `“${shape.name || "Part"}” is not a solid (${status})` };
    }
    parts.push({
      id: shape.id,
      name: shape.name || "Part",
      positions: arrays.positions,
      indices: arrays.indices,
      filament: filamentSlot(shape.filament),
      nozzle: shape.nozzle === "right" ? "right" : "left",
      color: shape.filamentColor || shape.color || "#2F6FBF",
    });
  }
  if (!parts.length) return { error: "Nothing to export. A hole only counts after you group it with a solid." };
  return { parts, skippedHoles };
}

export function selectParts(parts, ids) {
  const want = new Set((ids || []).map((id) => String(id)));
  return (parts || []).filter((part) => want.has(String(part.id)));
}

function filamentSlot(value) {
  const n = Math.round(Number(value) || 1);
  if (n < 1) return 1;
  if (n > 4) return 4;
  return n;
}

function filamentColor(value) {
  const hex = String(value || "").trim();
  if (/^#[0-9a-fA-F]{6}$/.test(hex)) return hex.toUpperCase();
  return "#2F6FBF";
}

export function encodeSTL(positions, indices) {
  const n = indices.length / 3;
  const buf = new ArrayBuffer(84 + n * 50);
  const view = new DataView(buf);
  const header = "Model Desk mm";
  for (let i = 0; i < header.length && i < 80; i++) view.setUint8(i, header.charCodeAt(i));
  view.setUint32(80, n, true);
  const ax = [0, 0, 0];
  const bx = [0, 0, 0];
  const cx = [0, 0, 0];
  let o = 84;
  for (let i = 0; i < n; i++) {
    const ia = indices[i * 3] * 3;
    const ib = indices[i * 3 + 1] * 3;
    const ic = indices[i * 3 + 2] * 3;
    for (let k = 0; k < 3; k++) {
      ax[k] = positions[ia + k];
      bx[k] = positions[ib + k];
      cx[k] = positions[ic + k];
    }
    const abx = bx[0] - ax[0], aby = bx[1] - ax[1], abz = bx[2] - ax[2];
    const acx = cx[0] - ax[0], acy = cx[1] - ax[1], acz = cx[2] - ax[2];
    let nx = aby * acz - abz * acy;
    let ny = abz * acx - abx * acz;
    let nz = abx * acy - aby * acx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    view.setFloat32(o, nx, true); view.setFloat32(o + 4, ny, true); view.setFloat32(o + 8, nz, true);
    view.setFloat32(o + 12, ax[0], true); view.setFloat32(o + 16, ax[1], true); view.setFloat32(o + 20, ax[2], true);
    view.setFloat32(o + 24, bx[0], true); view.setFloat32(o + 28, bx[1], true); view.setFloat32(o + 32, bx[2], true);
    view.setFloat32(o + 36, cx[0], true); view.setFloat32(o + 40, cx[1], true); view.setFloat32(o + 44, cx[2], true);
    view.setUint16(o + 48, 0, true);
    o += 50;
  }
  return buf;
}

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c ^= bytes[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (~c) >>> 0;
}

function dosTime(date) {
  const t = ((date.getHours() & 31) << 11) | ((date.getMinutes() & 63) << 5) | ((date.getSeconds() / 2) & 31);
  const d = (((date.getFullYear() - 1980) & 127) << 9) | (((date.getMonth() + 1) & 15) << 5) | (date.getDate() & 31);
  return [t, d];
}

function zipStore(files) {
  const now = new Date();
  const [time, date] = dosTime(now);
  const parts = [];
  const central = [];
  let offset = 0;
  const enc = new TextEncoder();
  for (const file of files) {
    const name = enc.encode(file.name);
    const data = file.data instanceof Uint8Array ? file.data : enc.encode(file.data);
    const crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(8, 0, true);
    local.setUint16(10, time, true);
    local.setUint16(12, date, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true);
    parts.push(new Uint8Array(local.buffer), name, data);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true);
    cen.setUint16(4, 20, true);
    cen.setUint16(6, 20, true);
    cen.setUint16(10, 0, true);
    cen.setUint16(12, time, true);
    cen.setUint16(14, date, true);
    cen.setUint32(16, crc, true);
    cen.setUint32(20, data.length, true);
    cen.setUint32(24, data.length, true);
    cen.setUint16(28, name.length, true);
    cen.setUint32(42, offset, true);
    central.push(new Uint8Array(cen.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const centralStart = offset;
  let centralSize = 0;
  central.forEach((p) => { centralSize += p.length; });
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, centralStart, true);
  const blobs = [...parts, ...central, new Uint8Array(end.buffer)];
  const total = blobs.reduce((n, b) => n + b.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const b of blobs) {
    out.set(b, at);
    at += b.length;
  }
  return out.buffer;
}

function escapeXml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

function asParts(mesh, title) {
  if (Array.isArray(mesh)) return mesh.map((part, i) => asPart(part, i, title));
  if (mesh && Array.isArray(mesh.parts)) return mesh.parts.map((part, i) => asPart(part, i, title));
  if (mesh && mesh.positions) return [asPart(mesh, 0, title)];
  return [];
}

function asPart(part, index, title) {
  return {
    id: part.id || String(index + 1),
    name: part.name || title || `Part ${index + 1}`,
    positions: part.positions,
    indices: part.indices,
    filament: filamentSlot(part.filament),
    nozzle: part.nozzle === "right" ? "right" : "left",
    color: filamentColor(part.color || part.filamentColor),
  };
}

export function encodePartSTL(parts, baseName = "parts") {
  const used = new Map();
  const files = parts.map((part) => {
    const stem = (part.name || "part").replace(/[^\w .-]+/g, "").trim() || "part";
    const n = (used.get(stem) || 0) + 1;
    used.set(stem, n);
    return {
      name: `${stem}${n > 1 ? ` ${n}` : ""}.stl`,
      data: new Uint8Array(encodeSTL(part.positions, part.indices)),
    };
  });
  if (files.length === 1) return { filename: files[0].name, data: files[0].data.buffer, type: "model/stl" };
  const safe = (baseName || "parts").replace(/[^\w .-]+/g, "").trim() || "parts";
  return { filename: `${safe}-parts.zip`, data: zipStore(files), type: "application/zip" };
}

/** One 3MF object per part, with that part's AMS slot in model_settings `extruder`. */
export function encode3MF(mesh, title = "Model Desk") {
  const parts = asParts(mesh, title);
  if (!parts.length) throw new Error("Nothing to export");
  const objects = parts.map((part, i) => {
    const verts = [];
    for (let v = 0; v < part.positions.length; v += 3) {
      verts.push(`<vertex x="${part.positions[v].toFixed(4)}" y="${part.positions[v + 1].toFixed(4)}" z="${part.positions[v + 2].toFixed(4)}"/>`);
    }
    const tris = [];
    for (let t = 0; t < part.indices.length; t += 3) {
      tris.push(`<triangle v1="${part.indices[t]}" v2="${part.indices[t + 1]}" v3="${part.indices[t + 2]}"/>`);
    }
    const id = i + 1;
    return `    <object id="${id}" type="model" name="${escapeXml(part.name)}">
      <mesh>
        <vertices>${verts.join("")}</vertices>
        <triangles>${tris.join("")}</triangles>
      </mesh>
    </object>`;
  }).join("\n");
  const items = parts.map((_, i) =>
    `    <item objectid="${i + 1}" transform="1 0 0 0 1 0 0 0 1 0 0 0" printable="1"/>`).join("\n");
  const model = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021">
  <metadata name="Application">Model Desk</metadata>
  <metadata name="Title">${escapeXml(title)}</metadata>
  <metadata name="BambuStudio:Printer">Bambu Lab X2D</metadata>
  <resources>
${objects}
  </resources>
  <build>
${items}
  </build>
</model>`;
  const slotCount = Math.max(1, ...parts.map((part) => part.filament));
  const colours = [];
  const maps = [];
  const typesFilament = [];
  for (let slot = 1; slot <= slotCount; slot++) {
    const owner = parts.find((part) => part.filament === slot);
    colours.push(owner ? owner.color : "#C8C8C8");
    maps.push(owner && owner.nozzle === "right" ? "2" : "1");
    typesFilament.push("Bambu PLA Matte");
  }
  const settings = {
    printer_settings_id: "Bambu Lab X2D 0.4 nozzle",
    print_settings_id: "0.20mm Standard @BBL X2D",
    printer_model: "Bambu Lab X2D",
    nozzle_diameter: ["0.4"],
    printable_area: ["0x0", "256x0", "256x256", "0x256"],
    printable_height: "261",
    enable_support: "0",
    brim_type: "no_brim",
    elefant_foot_compensation: "0.15",
    sparse_infill_density: "8%",
    sparse_infill_pattern: "gyroid",
    top_shell_layers: "4",
    wall_loops: "2",
    filament_colour: colours,
    filament_type: typesFilament,
    filament_map: maps,
    from: "model-desk",
  };
  const objectXml = parts.map((part, i) => {
    const id = i + 1;
    const slot = String(part.filament);
    return `  <object id="${id}">
    <metadata key="name" value="${escapeXml(part.name)}"/>
    <metadata key="extruder" value="${slot}"/>
    <part id="${id}" subtype="normal_part">
      <metadata key="name" value="${escapeXml(part.name)}"/>
      <metadata key="extruder" value="${slot}"/>
      <metadata key="matrix" value="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"/>
      <mesh_stat edges_fixed="0" degenerate_facets="0" facets_removed="0" facets_reversed="0" backwards_edges="0"/>
    </part>
  </object>`;
  }).join("\n");
  const instances = parts.map((_, i) => `    <model_instance>
      <metadata key="object_id" value="${i + 1}"/>
      <metadata key="instance_id" value="0"/>
    </model_instance>`).join("\n");
  const modelSettings = `<?xml version="1.0" encoding="UTF-8"?>
<config>
${objectXml}
  <plate>
    <metadata key="plater_id" value="1"/>
    <metadata key="plater_name" value="plate 1"/>
    <metadata key="bed_type" value="texture_plate"/>
${instances}
  </plate>
</config>`;
  const types = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>
  <Default Extension="config" ContentType="text/xml"/>
  <Override PartName="/3D/3dmodel.model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>
</Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>
</Relationships>`;
  return zipStore([
    { name: "[Content_Types].xml", data: types },
    { name: "_rels/.rels", data: rels },
    { name: "3D/3dmodel.model", data: model },
    { name: "Metadata/model_settings.config", data: modelSettings },
    { name: "Metadata/project_settings.config", data: JSON.stringify(settings, null, 2) },
  ]);
}

export function parseSTL(buffer) {
  const data = buffer instanceof ArrayBuffer ? new Uint8Array(buffer) : new Uint8Array(buffer.buffer || buffer);
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let tris = [];
  if (data.length >= 84) {
    const n = view.getUint32(80, true);
    if (n > 0 && 84 + 50 * n === data.length) {
      for (let i = 0; i < n; i++) {
        const b = 84 + 50 * i + 12;
        const tri = [];
        for (let k = 0; k < 3; k++) {
          const o = b + 12 * k;
          tri.push([view.getFloat32(o, true), view.getFloat32(o + 4, true), view.getFloat32(o + 8, true)]);
        }
        tris.push(tri);
      }
    }
  }
  if (!tris.length) {
    const text = new TextDecoder().decode(data);
    const nums = [...text.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].map((m) => [+m[1], +m[2], +m[3]]);
    for (let i = 0; i + 2 < nums.length; i += 3) tris.push([nums[i], nums[i + 1], nums[i + 2]]);
  }
  if (!tris.length) throw new Error("That file is not an STL");
  let min = [Infinity, Infinity, Infinity];
  let max = [-Infinity, -Infinity, -Infinity];
  for (const tri of tris) {
    for (const p of tri) {
      for (let k = 0; k < 3; k++) {
        min[k] = Math.min(min[k], p[k]);
        max[k] = Math.max(max[k], p[k]);
      }
    }
  }
  const center = min.map((v, i) => (v + max[i]) / 2);
  const index = new Map();
  const positions = [];
  const indices = [];
  const keyOf = (p) => `${p[0].toFixed(4)},${p[1].toFixed(4)},${p[2].toFixed(4)}`;
  for (const tri of tris) {
    const face = [];
    for (const p of tri) {
      const c = [p[0] - center[0], p[1] - center[1], p[2] - center[2]];
      const key = keyOf(c);
      let slot = index.get(key);
      if (slot === undefined) {
        slot = positions.length / 3;
        index.set(key, slot);
        positions.push(c[0], c[1], c[2]);
      }
      face.push(slot);
    }
    if (new Set(face).size === 3) indices.push(...face);
  }
  return {
    positions: new Float32Array(positions),
    indices: new Uint32Array(indices),
    size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]],
    center,
  };
}

export function nominalExtents(shape) {
  const s = shape.size || [10, 10, 10];
  switch (shape.type) {
    case "box":
    case "wedge":
    case "pyramid":
    case "lid":
      return [s[0], s[1], s[2]];
    case "hinge": {
      const knuckle = Math.max(5.5, s[2] * 1.85);
      return [s[1] * 2 + knuckle * 0.3, s[0], Math.max(s[2], knuckle)];
    }
    case "cylinder":
    case "cone":
      return [s[0], s[0], s[1]];
    case "sphere":
      return [s[0], s[0], s[0]];
    case "torus":
      return [s[0] + s[1], s[0] + s[1], s[1]];
    case "tube":
      return [s[0], s[0], s[2]];
    case "screw_hole":
    case "magnet":
      return [s[0], s[0], s[1]];
    case "text":
      return [Math.max(s[0], (shape.text || "Hi").length * s[0] * 0.55), s[0], s[1]];
    default:
      return [s[0], s[1], s[2]];
  }
}

export const BED = { x: 256, y: 256, z: 261 };
