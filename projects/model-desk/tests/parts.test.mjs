import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { commentPayload } from "../js/comments.js";
import { encode3MF, exportParts, initEngine, rememberSTL, selectParts } from "../js/geom.js";
import {
  applyScale, extentsOf, millimetersOf, planeCut, scaleForMillimeters, splitShells,
} from "../js/mesh-ops.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const fixturePath = path.join(here, "fixtures", "two-filament.3mf");

function box(cx, cy, cz, w, d, h) {
  const x0 = cx - w / 2, x1 = cx + w / 2;
  const y0 = cy - d / 2, y1 = cy + d / 2;
  const z0 = cz - h / 2, z1 = cz + h / 2;
  const v = [
    [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
    [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1],
  ];
  const faces = [
    [0, 1, 2], [0, 2, 3],
    [4, 6, 5], [4, 7, 6],
    [0, 5, 1], [0, 4, 5],
    [1, 6, 2], [1, 5, 6],
    [2, 7, 3], [2, 6, 7],
    [3, 4, 0], [3, 7, 4],
  ];
  const positions = new Float32Array(v.length * 3);
  v.forEach((p, i) => { positions.set(p, i * 3); });
  return { positions, indices: new Uint32Array(faces.flat()) };
}

function merge(meshes) {
  const positions = [];
  const indices = [];
  for (const mesh of meshes) {
    const base = positions.length / 3;
    positions.push(...mesh.positions);
    for (const index of mesh.indices) indices.push(index + base);
  }
  return { positions: Float32Array.from(positions), indices: Uint32Array.from(indices) };
}

function unzip(buffer) {
  const data = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const files = {};
  let offset = 0;
  while (offset + 30 <= data.length && view.getUint32(offset, true) === 0x04034b50) {
    const method = view.getUint16(offset + 8, true);
    const size = view.getUint32(offset + 22, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extra = view.getUint16(offset + 28, true);
    const name = new TextDecoder().decode(data.subarray(offset + 30, offset + 30 + nameLen));
    const start = offset + 30 + nameLen + extra;
    if (method !== 0) throw new Error(`compressed zip entry ${name}`);
    files[name] = new TextDecoder().decode(data.subarray(start, start + size));
    offset = start + size;
  }
  return files;
}

function plateOf(parts, title) {
  return unzip(encode3MF(parts, title));
}

test("splitShells separates disconnected solids and leaves one shell alone", () => {
  const joined = merge([
    box(-20, 0, 0, 10, 8, 6),
    box(20, 0, 0, 4, 4, 4),
  ]);
  const parts = splitShells(joined.positions, joined.indices);
  assert.equal(parts.length, 2);
  const spans = parts.map((part) => extentsOf(part.positions).map((n) => Math.round(n)));
  assert.deepEqual(spans, [[10, 8, 6], [4, 4, 4]]);
  const one = splitShells(box(0, 0, 0, 10, 10, 10).positions, box(0, 0, 0, 10, 10, 10).indices);
  assert.equal(one.length, 1);
  assert.equal(one[0].indices.length / 3, 12);
});

test("planeCut splits a box into two capped solids", () => {
  const mesh = box(0, 0, 0, 10, 10, 10);
  const cut = planeCut(mesh.positions, mesh.indices, 2, 0);
  assert.ok(cut.negative && cut.positive);
  for (const side of [cut.negative, cut.positive]) {
    const size = extentsOf(side.positions);
    assert.ok(Math.abs(size[0] - 10) < 0.05, `x ${size[0]}`);
    assert.ok(Math.abs(size[1] - 10) < 0.05, `y ${size[1]}`);
    assert.ok(Math.abs(size[2] - 5) < 0.05, `z ${size[2]}`);
    assert.ok(side.volume > 490 && side.volume < 510, `volume ${side.volume}`);
  }
  assert.ok(cut.negative.center[2] < 0);
  assert.ok(cut.positive.center[2] > 0);
});

test("scaleForMillimeters locks proportions and applyScale changes the mesh", () => {
  const base = [10, 20, 30];
  const locked = scaleForMillimeters(base, [1, 1, 1], 0, 20, true);
  assert.deepEqual(locked.map((n) => Math.round(n * 100) / 100), [2, 2, 2]);
  assert.deepEqual(millimetersOf(base, locked).map((n) => Math.round(n)), [20, 40, 60]);
  const free = scaleForMillimeters(base, [1, 1, 1], 0, 20, false);
  assert.deepEqual(free.map((n) => Math.round(n * 100) / 100), [2, 1, 1]);
  const mesh = box(0, 0, 0, 10, 20, 30);
  const scaled = applyScale(mesh.positions, free);
  const size = extentsOf(scaled).map((n) => Math.round(n));
  assert.deepEqual(size, [20, 20, 30]);
});

test("a scaled imported mesh exports at the millimeter size", async () => {
  await initEngine();
  const mesh = box(0, 0, 0, 10, 10, 10);
  rememberSTL("scale-box", mesh.positions, mesh.indices);
  const doc = {
    shapes: [{
      id: "box", type: "stl", name: "box", role: "solid", stlKey: "scale-box",
      pos: [0, 0, 0], rot: [0, 0, 0], size: [2, 1, 1], mirror: [1, 1, 1],
      filament: 1, color: "#9AA6B2",
    }],
  };
  const result = exportParts(doc);
  assert.equal(result.error, undefined);
  const size = extentsOf(result.parts[0].positions).map((n) => Math.round(n));
  assert.deepEqual(size, [20, 10, 10]);
  const files = plateOf(result.parts, "scaled");
  assert.match(files["3D/3dmodel.model"], /x="10\.0000"|x="-10\.0000"/);
});

test("comment payload tags part id and name and keeps the comment text", () => {
  const payload = commentPayload({
    project: "stainless-katana-sword-print-in-place",
    comment: "Lengthen the handle",
    author: "Alex",
    parts: [{ id: "handle", name: "Handle" }],
  });
  assert.equal(payload.project, "stainless-katana-sword-print-in-place");
  assert.equal(payload.comment, "Lengthen the handle");
  assert.equal(payload.text, "Lengthen the handle");
  assert.equal(payload.kind, undefined);
  assert.deepEqual(payload.parts, [{ id: "handle", name: "Handle" }]);
  const plain = commentPayload({ project: "charging-station", comment: "The lip" });
  assert.equal(plain.parts, undefined);
  assert.equal(plain.text, "The lip");
});

test("comment payload carries numbered 3D pins in mm", () => {
  const payload = commentPayload({
    project: "print-features-demo",
    comment: "Make this taller",
    pins: [{ n: 1, pos: [10.24, 2, 3.01], partId: "box", partName: "Box", label: "lip" }],
  });
  assert.deepEqual(payload.pins, [{
    n: 1,
    pos: [10.2, 2, 3],
    partId: "box",
    partName: "Box",
    label: "lip",
  }]);
  const plain = commentPayload({ project: "print-features-demo", comment: "Hi" });
  assert.equal(plain.pins, undefined);
});

test("selection export keeps only the chosen parts as separate objects", () => {
  const blade = { id: "blade", name: "blade", ...box(0, 0, 0, 8, 2, 40), filament: 1, nozzle: "left", color: "#9AA6B2" };
  const handle = { id: "handle", name: "handle", ...box(0, 0, -30, 6, 6, 16), filament: 2, nozzle: "left", color: "#1A1A1A" };
  const pin = { id: "pin", name: "pin", ...box(0, 12, 0, 2, 2, 8), filament: 3, nozzle: "right", color: "#C9A227" };
  const chosen = selectParts([blade, handle, pin], ["handle", "blade"]);
  assert.deepEqual(chosen.map((part) => part.id), ["blade", "handle"]);
  const files = plateOf(chosen, "selected");
  const names = [...files["3D/3dmodel.model"].matchAll(/<object id="\d+" type="model" name="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(names, ["blade", "handle"]);
  assert.equal(files["3D/3dmodel.model"].includes('name="pin"'), false);
  const extruders = [...files["Metadata/model_settings.config"].matchAll(/<object id="(\d+)">[\s\S]*?<metadata key="extruder" value="(\d+)"/g)]
    .map((m) => m[2]);
  assert.deepEqual(extruders, ["1", "2"]);
});

test("two-filament fixture keeps blade and handle on different AMS slots", () => {
  const bytes = fs.readFileSync(fixturePath);
  const files = unzip(bytes);
  const model = files["3D/3dmodel.model"];
  const settings = files["Metadata/model_settings.config"];
  const project = JSON.parse(files["Metadata/project_settings.config"]);
  const names = [...model.matchAll(/<object id="(\d+)" type="model" name="([^"]+)"/g)];
  assert.deepEqual(names.map((m) => m[2]), ["blade", "handle"]);
  const byName = Object.fromEntries(names.map((m) => [m[2], m[1]]));
  const extruder = (id) => {
    const block = settings.match(new RegExp(`<object id="${id}">[\\s\\S]*?<metadata key="extruder" value="(\\d+)"`));
    return block && block[1];
  };
  assert.equal(extruder(byName.blade), "1");
  assert.equal(extruder(byName.handle), "2");
  assert.deepEqual(project.filament_colour, ["#9AA6B2", "#1A1A1A"]);
  assert.deepEqual(project.filament_map, ["1", "1"]);
  assert.equal(model.includes("<object id=\"1\""), true);
  assert.equal(model.includes("<object id=\"2\""), true);
  assert.equal((model.match(/<object /g) || []).length, 2);
});
