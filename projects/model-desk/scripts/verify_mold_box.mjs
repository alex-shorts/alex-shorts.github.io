#!/usr/bin/env node
/** Generate mold boxes for sample STLs and write verification numbers + meshes. */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import Module from "../vendor/manifold.js";
import { makeMoldBox, layoutPartsOnBed, fmtGrams } from "../js/mold-box.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

function parseSTL(buffer) {
  const data = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const tris = [];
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
  if (!tris.length) throw new Error("not an STL");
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
  return { positions: new Float32Array(positions), indices: new Uint32Array(indices) };
}

function encodeSTL(positions, indices) {
  const n = indices.length / 3;
  const buf = new ArrayBuffer(84 + n * 50);
  const view = new DataView(buf);
  const header = "Model Desk mold verify";
  for (let i = 0; i < header.length && i < 80; i++) view.setUint8(i, header.charCodeAt(i));
  view.setUint32(80, n, true);
  let o = 84;
  for (let i = 0; i < n; i++) {
    const ia = indices[i * 3] * 3;
    const ib = indices[i * 3 + 1] * 3;
    const ic = indices[i * 3 + 2] * 3;
    const ax = [positions[ia], positions[ia + 1], positions[ia + 2]];
    const bx = [positions[ib], positions[ib + 1], positions[ib + 2]];
    const cx = [positions[ic], positions[ic + 1], positions[ic + 2]];
    const abx = bx[0] - ax[0];
    const aby = bx[1] - ax[1];
    const abz = bx[2] - ax[2];
    const acx = cx[0] - ax[0];
    const acy = cx[1] - ax[1];
    const acz = cx[2] - ax[2];
    let nx = aby * acz - abz * acy;
    let ny = abz * acx - abx * acz;
    let nz = abx * acy - aby * acx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;
    view.setFloat32(o, nx, true);
    view.setFloat32(o + 4, ny, true);
    view.setFloat32(o + 8, nz, true);
    view.setFloat32(o + 12, ax[0], true);
    view.setFloat32(o + 16, ax[1], true);
    view.setFloat32(o + 20, ax[2], true);
    view.setFloat32(o + 24, bx[0], true);
    view.setFloat32(o + 28, bx[1], true);
    view.setFloat32(o + 32, bx[2], true);
    view.setFloat32(o + 36, cx[0], true);
    view.setFloat32(o + 40, cx[1], true);
    view.setFloat32(o + 44, cx[2], true);
    view.setUint16(o + 48, 0, true);
    o += 50;
  }
  return buf;
}

const cases = [
  { id: "print-features-box", file: "print-features-demo/stl/box v1.stl", pieces: 2 },
  { id: "basketball-balls", file: "basketball-earrings/stl/orange balls v1.stl", pieces: 2 },
];

const wasm = await Module();
wasm.setup();
const engine = { Manifold: wasm.Manifold, CrossSection: wasm.CrossSection, Mesh: wasm.Mesh };

const report = { generatedAt: new Date().toISOString(), cases: [] };
const outRoot = path.join(root, "mold-box", "verify");
fs.mkdirSync(outRoot, { recursive: true });

for (const c of cases) {
  const abs = path.join(root, c.file);
  const buf = fs.readFileSync(abs);
  const parsed = parseSTL(buf);
  const t0 = performance.now();
  const result = makeMoldBox(engine, parsed.positions, parsed.indices, {
    siliconeGap: 5,
    wallThickness: 1.8,
    topMargin: 5,
    pieces: c.pieces,
    density: 1.1,
  });
  const ms = performance.now() - t0;
  const dir = path.join(outRoot, c.id);
  fs.mkdirSync(dir, { recursive: true });
  for (const part of result.parts) {
    const safe = part.name.replace(/[^\w .-]+/g, "").trim() || "part";
    fs.writeFileSync(path.join(dir, `${safe}.stl`), Buffer.from(encodeSTL(part.positions, part.indices)));
  }
  layoutPartsOnBed(result.parts); // smoke the plate packer

  const entry = {
    id: c.id,
    source: c.file,
    ms: Math.round(ms),
    watertight: result.watertight,
    warnings: result.warnings,
    options: result.options,
    modelSizeMm: result.model.size.map((n) => Math.round(n * 100) / 100),
    modelVolumeMm3: Math.round(result.model.volumeMm3),
    siliconeGrams: Number(fmtGrams(result.estimate.siliconeGrams)),
    rectangularGrams: Number(fmtGrams(result.estimate.rectangularGrams)),
    savedGrams: Number(fmtGrams(result.estimate.savedGrams)),
    measuredGapX: Math.round(result.estimate.measuredGapX * 100) / 100,
    measuredGapY: Math.round(result.estimate.measuredGapY * 100) / 100,
    clipGapMm: result.options.clipGap,
    parts: result.parts.map((p) => ({
      name: p.name,
      status: p.status,
      zMin: Math.round(p.zMin * 1000) / 1000,
      volumeMm3: Math.round(p.volume),
      sizeMm: [
        Math.round((p.bounds.max[0] - p.bounds.min[0]) * 100) / 100,
        Math.round((p.bounds.max[1] - p.bounds.min[1]) * 100) / 100,
        Math.round((p.bounds.max[2] - p.bounds.min[2]) * 100) / 100,
      ],
    })),
  };
  report.cases.push(entry);
  console.log(c.id, "ok", entry.siliconeGrams, "g vs rect", entry.rectangularGrams, "g", `(${ms.toFixed(0)} ms)`);
}

fs.writeFileSync(path.join(outRoot, "report.json"), JSON.stringify(report, null, 2) + "\n");
console.log("wrote", path.join(outRoot, "report.json"));
