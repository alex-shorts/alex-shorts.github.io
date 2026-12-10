import assert from "node:assert/strict";
import test from "node:test";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import Module from "../vendor/manifold.js";
import {
  DEFAULTS,
  fmtGrams,
  layoutPartsOnBed,
  makeMoldBox,
  triangleVolume,
} from "../js/mold-box.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function parseSTL(file) {
  const data = new Uint8Array(fs.readFileSync(file));
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const n = view.getUint32(80, true);
  const tris = [];
  for (let i = 0; i < n; i++) {
    const b = 84 + 50 * i + 12;
    const tri = [];
    for (let k = 0; k < 3; k++) {
      const o = b + 12 * k;
      tri.push([view.getFloat32(o, true), view.getFloat32(o + 4, true), view.getFloat32(o + 8, true)]);
    }
    tris.push(tri);
  }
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

const wasm = await Module();
wasm.setup();
const engine = { Manifold: wasm.Manifold, CrossSection: wasm.CrossSection, Mesh: wasm.Mesh };

test("fmtGrams keeps kid-friendly precision", () => {
  assert.equal(fmtGrams(68.45), "68.5");
  assert.equal(fmtGrams(9.12), "9.12");
  assert.equal(fmtGrams(120.4), "120");
});

test("triangle volume of a unit cube", () => {
  // Two triangles per face, cube from 0..1
  const positions = new Float32Array([
    0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0,
    0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1,
  ]);
  const indices = new Uint32Array([
    0, 1, 2, 0, 2, 3,
    4, 6, 5, 4, 7, 6,
    0, 4, 5, 0, 5, 1,
    1, 5, 6, 1, 6, 2,
    2, 6, 7, 2, 7, 3,
    3, 7, 4, 3, 4, 0,
  ]);
  assert.ok(Math.abs(triangleVolume(positions, indices) - 1) < 1e-6);
});

test("makeMoldBox builds manifold bed parts for the demo box", () => {
  const mesh = parseSTL(path.join(root, "print-features-demo/stl/box v1.stl"));
  const result = makeMoldBox(engine, mesh.positions, mesh.indices, {
    siliconeGap: 5,
    wallThickness: 1.8,
    topMargin: 5,
    pieces: 2,
  });
  assert.equal(result.parts.length, 5); // base + 2 walls + 2 clips
  assert.equal(result.options.clipGap, DEFAULTS.clipGap);
  assert.ok(Math.abs(result.estimate.measuredGapX - 5) < 0.15);
  assert.ok(Math.abs(result.estimate.measuredGapY - 5) < 0.15);
  for (const part of result.parts) {
    assert.match(part.status, /NoError/);
    assert.ok(part.zMin >= -0.05, `${part.name} zMin ${part.zMin}`);
  }
  assert.ok(result.estimate.siliconeGrams > 1);
  assert.ok(result.estimate.rectangularGrams + 1e-6 >= result.estimate.siliconeGrams);
});

test("contour mold uses less silicone than a rectangular box on organic mesh", () => {
  const mesh = parseSTL(path.join(root, "basketball-earrings/stl/orange balls v1.stl"));
  const result = makeMoldBox(engine, mesh.positions, mesh.indices, { pieces: 2 });
  assert.ok(result.estimate.savedGrams > 5);
  assert.ok(result.parts.every((p) => String(p.status).includes("NoError")));
});

test("non-watertight mesh still yields a mold with a clear warning", () => {
  // Open box: only five faces of a cube (missing +Z).
  const s = 10;
  const positions = new Float32Array([
    -s, -s, 0, s, -s, 0, s, s, 0, -s, s, 0,
    -s, -s, s, s, -s, s, s, s, s, -s, s, s,
  ]);
  const indices = new Uint32Array([
    0, 1, 2, 0, 2, 3, // bottom
    0, 4, 5, 0, 5, 1, // front
    1, 5, 6, 1, 6, 2, // right
    2, 6, 7, 2, 7, 3, // back
    3, 7, 4, 3, 4, 0, // left
  ]);
  const result = makeMoldBox(engine, positions, indices, { pieces: 2, siliconeGap: 4 });
  assert.equal(result.watertight, false);
  assert.ok(result.warnings.some((w) => /watertight|solid|outline/i.test(w)));
  assert.ok(result.parts.length >= 4);
  assert.ok(result.parts.every((p) => String(p.status).includes("NoError")));
});

test("layoutPartsOnBed keeps parts on z=0 without overlap in x", () => {
  const mesh = parseSTL(path.join(root, "print-features-demo/stl/box v1.stl"));
  const result = makeMoldBox(engine, mesh.positions, mesh.indices, { pieces: 2 });
  const laid = layoutPartsOnBed(result.parts, 256, 4);
  assert.equal(laid.length, result.parts.length);
  for (const part of laid) assert.ok(part.zMin >= -1e-6);
  for (let i = 0; i < laid.length; i++) {
    for (let j = i + 1; j < laid.length; j++) {
      const a = laid[i].bounds;
      const b = laid[j].bounds;
      const sepX = a.max[0] <= b.min[0] + 1e-6 || b.max[0] <= a.min[0] + 1e-6;
      const sepY = a.max[1] <= b.min[1] + 1e-6 || b.max[1] <= a.min[1] + 1e-6;
      assert.ok(sepX || sepY, `${laid[i].name} overlaps ${laid[j].name}`);
    }
  }
});
