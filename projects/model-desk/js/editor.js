import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { FontLoader } from "three/addons/loaders/FontLoader.js";
import {
  BED, encode3MF, encodePartSTL, encodeSTL, exportParts, hasSTL, initEngine, localArrays, nominalExtents, previewArrays,
  parseSTL, printable, rememberSTL, setFont,
} from "./geom.js?v=12";
import { startCommentDesk } from "./comment-log.js?v=12";
import { mountComments } from "./comments.js?v=12";
import { createPinLayer } from "./pins.js?v=12";
import { startTest } from "./physics.js?v=10";
import { downloadBlob, getDesign, listDesigns, newDesign, safeName, saveDesign, stripDoc, uid } from "./store.js?v=10";
import { millimetersOf, planeCut, scaleForMillimeters, splitShells } from "./mesh-ops.js?v=10";

const COLORS = ["#2f6fbf", "#e07a3d", "#3aa36b", "#d05a5a", "#8a6fd0", "#c9a227", "#3aa0b8", "#d06aa0"];
const LIBRARY = [
  ["box", "Box", [40, 30, 16]],
  ["cylinder", "Cylinder", [18, 20]],
  ["sphere", "Sphere", [22]],
  ["cone", "Cone", [22, 26]],
  ["torus", "Torus", [28, 8]],
  ["wedge", "Wedge", [32, 22, 16]],
  ["pyramid", "Pyramid", [28, 28, 22]],
  ["tube", "Tube", [24, 12, 18]],
  ["text", "Text", [16, 4]],
  ["lid", "Lid", [39.4, 29.4, 3]],
  ["hinge", "Hinge", [40, 14, 3]],
  ["screw_hole", "Screw hole", [3.4, 10]],
  ["magnet", "Magnet", [6.2, 2.2]],
];
const ICONS = {
  box: `<svg viewBox="0 0 32 32"><path fill="currentColor" d="M6 12 16 7l10 5v10L16 27 6 22Z"/><path fill="none" stroke="#fff" stroke-width="1.4" d="M6 12 16 17 26 12M16 17v10"/></svg>`,
  cylinder: `<svg viewBox="0 0 32 32"><ellipse cx="16" cy="9" rx="8" ry="3" fill="currentColor"/><path fill="currentColor" d="M8 9v12c0 1.7 3.6 3 8 3s8-1.3 8-3V9"/></svg>`,
  sphere: `<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="9" fill="currentColor"/></svg>`,
  cone: `<svg viewBox="0 0 32 32"><path fill="currentColor" d="M16 6 26 24H6Z"/></svg>`,
  torus: `<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="9" fill="none" stroke="currentColor" stroke-width="4"/></svg>`,
  wedge: `<svg viewBox="0 0 32 32"><path fill="currentColor" d="M5 24 16 8l11 16Z"/></svg>`,
  pyramid: `<svg viewBox="0 0 32 32"><path fill="currentColor" d="M16 5 28 25H4Z"/></svg>`,
  tube: `<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="9" fill="none" stroke="currentColor" stroke-width="5"/><circle cx="16" cy="16" r="3" fill="var(--paper)"/></svg>`,
  text: `<svg viewBox="0 0 32 32"><text x="6" y="23" font-size="16" font-family="Georgia" fill="currentColor">T</text></svg>`,
  lid: `<svg viewBox="0 0 32 32"><path fill="currentColor" d="M5 12h22v10H5z"/><path fill="none" stroke="#fff" stroke-width="1.6" d="M9 17h14"/></svg>`,
  hinge: `<svg viewBox="0 0 32 32"><path fill="currentColor" d="M4 18h10v8H4zm14 0h10v8H18z"/><circle cx="16" cy="14" r="4" fill="currentColor"/><circle cx="16" cy="14" r="1.6" fill="var(--paper)"/></svg>`,
  screw_hole: `<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="9" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="16" cy="16" r="3.5" fill="currentColor"/></svg>`,
  magnet: `<svg viewBox="0 0 32 32"><path fill="currentColor" d="M8 6h6v20H8a6 6 0 0 1 0-12h2V10H8a10 10 0 0 0 0 16h6V6zm10 0h6v20h-6a6 6 0 0 0 0-12h-2V10h2a10 10 0 0 1 0 16h-6V6z"/></svg>`,
};

const rad = (d) => d * Math.PI / 180;
const deg = (r) => r * 180 / Math.PI;

export async function showEditor(app, hash) {
  document.body.dataset.view = "editor";
  document.title = "Editor — Model Desk";
  const query = new URLSearchParams(hash.includes("?") ? hash.slice(hash.indexOf("?") + 1) : "");
  app.innerHTML = `<p class="page">Warming up the workshop…</p>`;

  const projectId = query.get("project");
  let doc;
  if (projectId) doc = await docFromProject(projectId);
  else if (query.get("design")) doc = getDesign(query.get("design")) || newDesign();
  else {
    const recent = listDesigns().sort((a, b) => (b.updated || "").localeCompare(a.updated || ""))[0];
    doc = recent || newDesign();
  }
  if (!doc.snap) doc.snap = 1;
  doc.shapes ||= [];

  await initEngine();
  await hydrate(doc);
  new FontLoader().load("vendor/helvetiker_regular.typeface.json", (font) => {
    setFont(font);
    if (doc.shapes.some((s) => s.type === "text" || (s.children || []).some((c) => c.type === "text"))) rebuildAll();
  });

  let selection = [];
  let commentDesk = null;
  const undoStack = [];
  const redoStack = [];
  const meshMap = new Map();
  let measureOn = false;
  const measurePts = [];
  let testSession = null;
  const clock = new THREE.Clock();
  let pinMode = false;
  let pinPick = null;
  let pinLayer = null;

  app.innerHTML = `
    <div class="desk">
      <aside class="panel">
        <h2>Shapes</h2>
        <div class="library" id="library"></div>
        <div class="row" style="margin-top:0.5rem">
          <button type="button" id="import-stl">Import STL</button>
          <input id="import-stl-file" type="file" accept=".stl" hidden>
        </div>
        <p class="hint">Tap a shape. It lands on the bed. Print parts (lid, hinge, screw hole) already use printer-friendly gaps.</p>
        <h2>On the bed</h2>
        <ul class="shape-list" id="shape-list"></ul>
      </aside>
      <div class="stage" id="stage">
        <div class="top-tools">
          <button type="button" id="undo">Undo</button>
          <button type="button" id="redo">Redo</button>
          <label class="snap-label">Snap
            <select id="snap">${[0.1, 0.5, 1, 5].map((n) => `<option value="${n}" ${n === doc.snap ? "selected" : ""}>${n}</option>`).join("")}</select>
            mm
          </label>
          <button type="button" id="btn-measure">Measure</button>
          <button type="button" id="btn-fit">Fit</button>
          <button type="button" id="btn-test">Test</button>
          <button type="button" id="btn-test-reset" hidden>Reset</button>
          <button type="button" id="view-top">Top</button>
          <button type="button" id="view-front">Front</button>
          <button type="button" id="view-side">Side</button>
          <button type="button" id="btn-comment">Comment</button>
        </div>
        <div class="facepad" id="cube" aria-label="View cube">
          <button type="button" data-view="top">Top</button>
          <button type="button" data-view="left">Left</button>
          <button type="button" data-view="front">Front</button>
          <button type="button" data-view="side">Right</button>
          <button type="button" data-view="back">Back</button>
          <button type="button" data-view="bottom">Under</button>
        </div>
        <div class="banner" id="bed-warning" hidden>This sticks off the X2D bed (256 × 256 × 261 mm).</div>
        <div class="banner" id="hole-hint" hidden style="top:96px">Holes cut the solid when you group them together.</div>
        <div class="floater" id="live-size">Nothing selected</div>
        <div class="banner" id="test-hint" hidden>Test is on. Drag a part to pull it. Let go and it keeps moving.</div>
        <div class="bed-tag">X2D bed · 256 × 256 mm</div>
        <div class="activity-slot stage-badge" data-project-badge="${escapeAttr(doc.projectId || doc.id)}"></div>
        <div id="measure-label" class="measure-label" hidden></div>
        <div id="comment-drawer" class="panel" hidden style="position:absolute;top:58px;right:8px;width:min(380px,calc(100% - 16px));max-height:calc(100% - 70px);z-index:6;border-radius:14px;box-shadow:var(--shadow)"></div>
      </div>
      <aside class="panel right">
        <h2 class="panel-label">Comment history</h2>
        <div class="history-panel" data-comment-history="${escapeAttr(doc.projectId || doc.id)}"><p class="hint">Loading comments…</p></div>
        <label class="name-row">Design <input id="design-name" value="${escapeAttr(doc.name)}"></label>
        ${meshNote(doc)}
        <div id="inspector" style="margin-top:0.6rem"></div>
        <div class="actions" id="actions"></div>
        <h2 style="margin-top:0.8rem">Files</h2>
        <div class="actions">
          <button type="button" id="btn-save" class="primary">Save here</button>
          <button type="button" id="export-json">Export JSON</button>
          <button type="button" id="import-json">Import JSON</button>
          <button type="button" id="export-stl" class="primary">Export STL</button>
          <button type="button" id="export-3mf" class="primary">Export 3MF</button>
          <button type="button" id="export-sel-stl">Export selected STL</button>
          <button type="button" id="export-sel-3mf" class="primary">Export selected 3MF</button>
          <input id="import-json-file" type="file" accept="application/json,.json" hidden>
        </div>
        <p class="hint" id="save-note"></p>
      </aside>
    </div>`;

  const stopComments = startCommentDesk({ project: doc.projectId || doc.id });

  document.getElementById("library").innerHTML = LIBRARY.map(([type, label]) =>
    `<button type="button" data-add="${type}">${ICONS[type]}<span>${label}</span></button>`).join("");

  const stage = document.getElementById("stage");
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0xf4efe6);
  stage.insertBefore(renderer.domElement, stage.firstChild);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.5, 5000);
  camera.up.set(0, 0, 1);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(128, 128, 16);
  camera.position.set(340, -180, 280);
  controls.update();
  controls.mouseButtons.RIGHT = THREE.MOUSE.PAN;

  scene.add(new THREE.HemisphereLight(0xfff8ef, 0xcbb892, 1.2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.45);
  sun.position.set(90, -180, 260);
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xd5e6ff, 0.4);
  fill.position.set(-180, 40, 90);
  scene.add(fill);

  const bed = new THREE.Mesh(
    new THREE.PlaneGeometry(BED.x, BED.y),
    new THREE.MeshStandardMaterial({ color: 0xe4cfaa, roughness: 1 })
  );
  bed.position.set(BED.x / 2, BED.y / 2, -0.2);
  bed.receiveShadow = true;
  scene.add(bed);
  scene.add(gridLines(10, 0xd9c7a6, 0.04));
  scene.add(gridLines(50, 0x8d734c, 0.08));
  const measureLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
    new THREE.LineBasicMaterial({ color: 0xc73838 })
  );
  measureLine.visible = false;
  scene.add(measureLine);
  pinLayer = createPinLayer(scene);

  const raycaster = new THREE.Raycaster();
  const bedPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  let gesture = null;
  let frame = 0;

  function shapeById(id) { return doc.shapes.find((s) => s.id === id); }
  function single() { return selection.length === 1 ? shapeById(selection[0]) : null; }
  function snap(v) {
    const s = Number(doc.snap) || 1;
    return Math.round(v / s) * s;
  }
  function snapAngle(v) { return Math.round(v); }
  function quatOf(shape) {
    return new THREE.Quaternion().setFromEuler(new THREE.Euler(rad(shape.rot[0] || 0), rad(shape.rot[1] || 0), rad(shape.rot[2] || 0), "ZYX"));
  }
  function fullSize(shape) {
    if (shape.type === "stl" || shape.type === "group") {
      const b = shape._base || [1, 1, 1];
      return [Math.abs(b[0] * shape.size[0]), Math.abs(b[1] * shape.size[1]), Math.abs(b[2] * shape.size[2])];
    }
    return nominalExtents(shape);
  }
  function fmt(n) { return (Number(n) || 0).toFixed(doc.snap < 1 ? 2 : 1); }

  function toast(message) {
    let el = document.getElementById("toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "toast";
      el.className = "toast";
      document.body.appendChild(el);
    }
    el.textContent = message;
    clearTimeout(el._t);
    el._t = setTimeout(() => el.remove(), 4200);
  }

  function persist() {
    try {
      saveDesign(doc);
      const note = document.getElementById("save-note");
      if (note) note.textContent = "Saved in this browser.";
    } catch {
      const note = document.getElementById("save-note");
      if (note) note.textContent = "Too big to save in this browser. Export the JSON file.";
    }
  }

  function commit(fn) {
    if (testSession) stopTest();
    undoStack.push(JSON.stringify(stripDoc(doc)));
    if (undoStack.length > 60) undoStack.shift();
    redoStack.length = 0;
    fn();
    afterChange();
  }

  function afterChange() {
    rebuildAll();
    refreshList();
    refreshInspector();
    refreshActions();
    updateWarning();
    pokeReadout();
    persist();
  }

  function resize() {
    const w = stage.clientWidth || 800;
    const h = stage.clientHeight || 600;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  }

  function materialFor(shape) {
    if (shape.role === "hole") {
      return new THREE.MeshStandardMaterial({
        color: 0xd64545, transparent: true, opacity: 0.45, roughness: 0.35,
        side: THREE.DoubleSide, depthWrite: false,
      });
    }
    return new THREE.MeshStandardMaterial({
      color: new THREE.Color(shape.color || "#2f6fbf"), roughness: 0.48, metalness: 0.04, side: THREE.DoubleSide,
    });
  }

  function addHelpers(mesh) {
    const wire = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
      new THREE.LineBasicMaterial({ color: 0x1f6f68 })
    );
    wire.name = "select-box";
    wire.visible = false;
    wire.raycast = () => {};
    mesh.add(wire);

    const g = new THREE.Group();
    g.name = "gizmo";
    const colors = [0xd64545, 0x2f9e4f, 0x2f6fbf];
    for (const axis of [0, 1, 2]) {
      for (const sign of [-1, 1]) {
        const s = new THREE.Mesh(
          new THREE.SphereGeometry(1, 18, 12),
          new THREE.MeshStandardMaterial({ color: colors[axis], roughness: 0.35 })
        );
        s.userData = { kind: "size", axis, sign };
        g.add(s);
      }
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(20, 0.8, 8, 48),
        new THREE.MeshBasicMaterial({ color: colors[axis], transparent: true, opacity: 0.9, depthTest: false })
      );
      if (axis === 2) ring.rotation.x = Math.PI / 2;
      if (axis === 0) ring.rotation.z = Math.PI / 2;
      ring.userData = { kind: "rot", axis };
      ring.renderOrder = 3;
      g.add(ring);
    }
    const lift = new THREE.Mesh(
      new THREE.ConeGeometry(1.1, 3.4, 16),
      new THREE.MeshStandardMaterial({ color: 0x1f6f68 })
    );
    lift.rotation.x = Math.PI / 2;
    lift.userData = { kind: "lift" };
    g.add(lift);
    mesh.add(g);
  }

  function layoutGizmo(mesh, shape) {
    const g = mesh.getObjectByName("gizmo");
    const b = shape._base || nominalExtents(shape);
    const hx = b[0] / 2, hy = b[1] / 2, hz = b[2] / 2;
    const ringR = Math.max(hx, hy, hz) * 1.28 + 4;
    g.children.forEach((child) => {
      const { kind, axis, sign } = child.userData;
      if (kind === "size") {
        child.position.set(axis === 0 ? sign * hx : 0, axis === 1 ? sign * hy : 0, axis === 2 ? sign * hz : 0);
      } else if (kind === "lift") {
        child.position.set(hx * 0.62, -hy * 0.62, hz + Math.max(8, hz * 0.45));
      } else if (kind === "rot") {
        const rot = child.rotation.clone();
        child.geometry.dispose();
        child.geometry = new THREE.TorusGeometry(ringR, Math.max(0.7, ringR * 0.025), 8, 64);
        child.rotation.copy(rot);
      }
    });
  }

  function syncShape(shape, geo = true) {
    let mesh = meshMap.get(shape.id);
    if (!mesh) {
      mesh = new THREE.Mesh(new THREE.BufferGeometry(), materialFor(shape));
      mesh.userData.shapeId = shape.id;
      addHelpers(mesh);
      scene.add(mesh);
      meshMap.set(shape.id, mesh);
    }
    if (geo) {
      const key = JSON.stringify({
        t: shape.type, m: shape.mirror, text: shape.text, stl: shape.stlKey,
        c: shape.type === "group" ? shape.children : undefined,
      });
      if (mesh.userData.key !== key) {
        try {
          const arrays = previewArrays(shape);
          if (arrays) {
            const geometry = new THREE.BufferGeometry();
            geometry.setAttribute("position", new THREE.BufferAttribute(arrays.positions, 3));
            geometry.setIndex(new THREE.BufferAttribute(arrays.indices, 1));
            geometry.computeVertexNormals();
            geometry.computeBoundingBox();
            const size = new THREE.Vector3();
            geometry.boundingBox.getSize(size);
            shape._base = [size.x, size.y, size.z];
            if (shape.type === "stl" && !shape.mm) shape.mm = millimetersOf(shape._base, shape.size);
            mesh.geometry.dispose();
            mesh.geometry = geometry;
            mesh.userData.key = key;
            const oldEdge = mesh.getObjectByName("edges");
            if (oldEdge) {
              mesh.remove(oldEdge);
              oldEdge.geometry.dispose();
            }
            const edges = new THREE.LineSegments(
              new THREE.EdgesGeometry(geometry, 32),
              new THREE.LineBasicMaterial({ color: 0x2c241c, transparent: true, opacity: 0.35 })
            );
            edges.name = "edges";
            edges.raycast = () => {};
            mesh.add(edges);
            layoutGizmo(mesh, shape);
          }
        } catch (err) {
          toast(err.message);
        }
      }
    }
    if (mesh.userData.role !== shape.role || mesh.userData.color !== shape.color) {
      mesh.material.dispose();
      mesh.material = materialFor(shape);
      mesh.userData.role = shape.role;
      mesh.userData.color = shape.color;
    }
    mesh.position.set(shape.pos[0], shape.pos[1], shape.pos[2]);
    mesh.rotation.order = "ZYX";
    mesh.rotation.set(rad(shape.rot[0] || 0), rad(shape.rot[1] || 0), rad(shape.rot[2] || 0));
    if (shape.type === "stl" || shape.type === "group") mesh.scale.set(shape.size[0], shape.size[1], shape.size[2]);
    else mesh.scale.set(1, 1, 1);
    const base = shape._base || nominalExtents(shape);
    const wire = mesh.getObjectByName("select-box");
    wire.scale.set(base[0], base[1], base[2]);
    wire.visible = selection.includes(shape.id);
    mesh.getObjectByName("gizmo").visible = selection.length === 1 && selection[0] === shape.id;
  }

  function rebuildAll() {
    const ids = new Set(doc.shapes.map((s) => s.id));
    for (const [id, mesh] of meshMap) {
      if (!ids.has(id)) {
        scene.remove(mesh);
        mesh.geometry.dispose();
        mesh.material.dispose();
        meshMap.delete(id);
      }
    }
    doc.shapes.forEach((shape) => syncShape(shape, true));
  }

  function refreshSelectionPaint() {
    for (const shape of doc.shapes) {
      const mesh = meshMap.get(shape.id);
      if (!mesh) continue;
      const wire = mesh.getObjectByName("select-box");
      wire.visible = selection.includes(shape.id);
      mesh.getObjectByName("gizmo").visible = selection.length === 1 && selection[0] === shape.id;
    }
  }

  function worldBox(shape) {
    const mesh = meshMap.get(shape.id);
    if (!mesh || !mesh.geometry.boundingBox) return new THREE.Box3();
    mesh.updateWorldMatrix(true, false);
    return mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
  }

  function updateWarning() {
    const box = new THREE.Box3();
    let any = false;
    for (const shape of doc.shapes) {
      const b = worldBox(shape);
      if (b.isEmpty()) continue;
      box.union(b);
      any = true;
    }
    const bad = any && (box.min.x < -0.05 || box.min.y < -0.05 || box.min.z < -0.05
      || box.max.x > BED.x + 0.05 || box.max.y > BED.y + 0.05 || box.max.z > BED.z + 0.05);
    document.getElementById("bed-warning").hidden = !bad;
    document.getElementById("hole-hint").hidden = !doc.shapes.some((s) => s.role === "hole");
  }

  function pokeReadout() {
    const el = document.getElementById("live-size");
    const shape = single();
    if (!shape) {
      el.textContent = selection.length > 1 ? `${selection.length} shapes` : "Nothing selected";
      return;
    }
    const f = fullSize(shape);
    el.textContent = `${fmt(f[0])} × ${fmt(f[1])} × ${fmt(f[2])} mm`;
    ["pos", "rot"].forEach((group, gi) => {
      ["x", "y", "z"].forEach((axis, i) => {
        const input = document.getElementById(`${gi === 0 ? "pos" : "rot"}-${axis}`);
        if (input && document.activeElement !== input) input.value = fmt(shape[group][i]);
      });
    });
  }

  function sizeLabels(type) {
    switch (type) {
      case "cylinder":
      case "cone": return ["Diameter", "Height"];
      case "sphere": return ["Diameter"];
      case "torus": return ["Ring diameter", "Tube"];
      case "tube": return ["Outer diameter", "Inner diameter", "Height"];
      case "text": return ["Letter size", "Thickness"];
      case "lid": return ["Width", "Depth", "Thickness"];
      case "hinge": return ["Length", "Leaf depth", "Thickness"];
      case "screw_hole":
      case "magnet": return ["Diameter", "Depth"];
      case "stl":
      case "group": return ["Scale X", "Scale Y", "Scale Z"];
      default: return ["Width", "Depth", "Height"];
    }
  }

  function refreshList() {
    const ul = document.getElementById("shape-list");
    ul.innerHTML = doc.shapes.map((s) => `
      <li><button type="button" data-id="${s.id}" aria-pressed="${selection.includes(s.id)}">
        <i class="swatch" style="background:${s.role === "hole" ? "#d64545" : s.color}"></i>
        <span>${escapeHtml(s.name)}</span>
        ${s.role === "hole" ? `<span class="badge">Hole</span>` : ""}
        ${s.type === "stl" ? `<span class="badge">AMS ${s.filament || 1}${s.nozzle === "right" ? " R" : ""}</span>` : ""}
      </button></li>`).join("") || `<li class="hint">The bed is empty.</li>`;
    ul.querySelectorAll("button").forEach((btn) => {
      btn.onclick = (e) => {
        const id = btn.dataset.id;
        if (e.shiftKey) {
          selection = selection.includes(id) ? selection.filter((x) => x !== id) : [...selection, id];
        } else selection = [id];
        refreshList();
        refreshInspector();
        refreshActions();
        refreshSelectionPaint();
        pokeReadout();
        commentDesk?.refreshParts();
      };
    });
  }

  function refreshActions() {
    const host = document.getElementById("actions");
    const one = single();
    host.innerHTML = `
      <button type="button" id="btn-group" ${selection.length < 2 ? "disabled" : ""}>Group</button>
      <button type="button" id="btn-ungroup" ${!one || one.type !== "group" ? "disabled" : ""}>Ungroup</button>
      <button type="button" id="btn-duplicate" ${!selection.length ? "disabled" : ""}>Duplicate</button>
      <button type="button" id="btn-delete" ${!selection.length ? "disabled" : ""}>Delete</button>
      <button type="button" id="btn-flip-x" ${!selection.length ? "disabled" : ""}>Flip X</button>
      <button type="button" id="btn-flip-y" ${!selection.length ? "disabled" : ""}>Flip Y</button>
      <button type="button" id="btn-mirror-copy" ${!selection.length ? "disabled" : ""}>Mirror copy</button>
      <button type="button" id="btn-drop" ${!selection.length ? "disabled" : ""}>Drop to bed</button>
      <button type="button" data-align="0,min" ${selection.length < 2 ? "disabled" : ""}>X left</button>
      <button type="button" data-align="0,center" ${selection.length < 2 ? "disabled" : ""}>X mid</button>
      <button type="button" data-align="0,max" ${selection.length < 2 ? "disabled" : ""}>X right</button>
      <button type="button" data-align="1,min" ${selection.length < 2 ? "disabled" : ""}>Y front</button>
      <button type="button" data-align="1,center" ${selection.length < 2 ? "disabled" : ""}>Y mid</button>
      <button type="button" data-align="1,max" ${selection.length < 2 ? "disabled" : ""}>Y back</button>
      <button type="button" data-align="2,min" ${selection.length < 2 ? "disabled" : ""}>Z bed</button>
      <button type="button" data-align="2,center" ${selection.length < 2 ? "disabled" : ""}>Z mid</button>
      <button type="button" data-align="2,max" ${selection.length < 2 ? "disabled" : ""}>Z top</button>`;
    host.querySelector("#btn-group").onclick = groupSelected;
    host.querySelector("#btn-ungroup").onclick = ungroupSelected;
    host.querySelector("#btn-duplicate").onclick = duplicateSelected;
    host.querySelector("#btn-delete").onclick = () => deleteSelected();
    host.querySelector("#btn-flip-x").onclick = () => flip(0);
    host.querySelector("#btn-flip-y").onclick = () => flip(1);
    host.querySelector("#btn-mirror-copy").onclick = mirrorCopy;
    host.querySelector("#btn-drop").onclick = dropToBed;
    host.querySelectorAll("[data-align]").forEach((btn) => {
      btn.onclick = () => {
        const [axis, mode] = btn.dataset.align.split(",");
        align(Number(axis), mode);
      };
    });
  }

  function sourceMesh(shape) {
    try {
      return { arrays: localArrays(shape), bakedMirror: true };
    } catch (err) {
      const arrays = previewArrays(shape);
      if (!arrays) throw err;
      return { arrays, bakedMirror: false };
    }
  }

  function placeFrom(shape, center) {
    const v = new THREE.Vector3(
      center[0] * (shape.size[0] || 1),
      center[1] * (shape.size[1] || 1),
      center[2] * (shape.size[2] || 1),
    ).applyQuaternion(quatOf(shape));
    return [shape.pos[0] + v.x, shape.pos[1] + v.y, shape.pos[2] + v.z];
  }

  function replaceWithPieces(shape, pieces, bakedMirror) {
    const list = pieces.filter(Boolean);
    if (list.length < 2) {
      toast("That did not make two parts.");
      return;
    }
    commit(() => {
      const idx = doc.shapes.findIndex((s) => s.id === shape.id);
      const created = list.map((piece, i) => {
        const key = uid("stl");
        rememberSTL(key, piece.positions, piece.indices);
        return {
          id: uid(),
          type: "stl",
          name: `${shape.name} ${i + 1}`,
          role: shape.role || "solid",
          color: COLORS[(Math.max(0, COLORS.indexOf((shape.color || "").toLowerCase())) + i) % COLORS.length],
          filament: shape.filament || 1,
          nozzle: shape.nozzle === "right" ? "right" : "left",
          filamentColor: shape.filamentColor || shape.color,
          lockScale: shape.lockScale !== false,
          stlKey: key,
          pos: placeFrom(shape, piece.center),
          rot: [...(shape.rot || [0, 0, 0])],
          size: [...shape.size],
          mirror: bakedMirror ? [1, 1, 1] : [...(shape.mirror || [1, 1, 1])],
        };
      });
      doc.shapes.splice(Math.max(0, idx), 1, ...created);
      selection = created.map((s) => s.id);
    });
  }

  function splitSelectedShells() {
    const shape = single();
    if (!shape || shape.type !== "stl") return;
    let source;
    try { source = sourceMesh(shape); }
    catch (err) { toast(err.message || "That mesh is not loaded"); return; }
    const pieces = splitShells(source.arrays.positions, source.arrays.indices);
    if (pieces.length < 2) {
      toast("This mesh is one connected shell.");
      return;
    }
    replaceWithPieces(shape, pieces, source.bakedMirror);
  }

  function cutSelected() {
    const shape = single();
    if (!shape || shape.type !== "stl") return;
    const axis = Number(document.getElementById("cut-axis")?.value || 2);
    const mm = Number(document.getElementById("cut-at")?.value || 0);
    const local = mm / (shape.size[axis] || 1);
    let source;
    try { source = sourceMesh(shape); }
    catch (err) { toast(err.message || "That mesh is not loaded"); return; }
    const cut = planeCut(source.arrays.positions, source.arrays.indices, axis, local);
    const pieces = [cut.negative, cut.positive].filter(Boolean);
    if (pieces.length < 2) {
      toast("The plane misses this part.");
      return;
    }
    replaceWithPieces(shape, pieces, source.bakedMirror);
  }

  function applyMillimeters(axis, mm) {
    const shape = single();
    if (!shape || shape.type !== "stl") return;
    const lock = document.getElementById("lock-scale");
    shape.lockScale = lock ? lock.checked : shape.lockScale !== false;
    const base = shape._base || [1, 1, 1];
    shape.size = scaleForMillimeters(base, shape.size, axis, mm, shape.lockScale);
    shape.mm = millimetersOf(base, shape.size);
    syncShape(shape, false);
    for (let i = 0; i < 3; i++) {
      document.querySelectorAll(`[data-mm="${i}"]`).forEach((el) => {
        if (document.activeElement === el) return;
        el.value = shape.mm[i].toFixed(1);
      });
    }
    updateWarning();
    pokeReadout();
  }

  function stlSizeFields(shape) {
    const base = shape._base || [1, 1, 1];
    const mm = shape.mm || millimetersOf(base, shape.size);
    const locked = shape.lockScale !== false;
    return `<label class="check"><input type="checkbox" id="lock-scale" ${locked ? "checked" : ""}> Lock proportions</label>
      <p class="hint">Size (mm)</p>
      ${["X", "Y", "Z"].map((label, i) => {
        const max = Math.max(40, Number(mm[i]) * 3).toFixed(1);
        const value = Number(mm[i] || 0).toFixed(1);
        return `<label class="dim-row">${label}
          <input data-mm="${i}" type="range" min="0.4" max="${max}" step="0.1" value="${value}">
          <input data-mm="${i}" type="number" min="0.4" step="0.1" value="${value}">
        </label>`;
      }).join("")}`;
  }

  function stlCutFields(shape) {
    const full = fullSize(shape);
    const half = Math.max(0.4, (full[2] || 1) / 2).toFixed(1);
    return `<p class="hint">Split</p>
      <button type="button" id="btn-shells">Split into shells</button>
      <label>Cut axis
        <select id="cut-axis">
          <option value="0">X</option>
          <option value="1">Y</option>
          <option value="2" selected>Z</option>
        </select>
      </label>
      <label class="dim-row">At
        <input id="cut-at" type="range" min="-${half}" max="${half}" step="0.1" value="0">
        <span id="cut-readout">0.0</span>
      </label>
      <button type="button" id="btn-cut">Cut on plane</button>`;
  }

  function refreshInspector() {
    const host = document.getElementById("inspector");
    const shape = single();
    if (!shape) {
      host.innerHTML = `<p class="hint">${selection.length > 1 ? "Several shapes. Align them, or group a solid with a hole." : "Select a shape to type exact millimeters."}</p>`;
      return;
    }
    const labels = sizeLabels(shape.type);
    const ids = ["size-a", "size-b", "size-c"];
    host.innerHTML = `
      <label>Name <input id="shape-name" value="${escapeAttr(shape.name)}"></label>
      <div class="role" style="margin:0.45rem 0">
        <button type="button" id="role-solid" data-role="solid" aria-pressed="${shape.role !== "hole"}">Solid</button>
        <button type="button" id="role-hole" data-role="hole" aria-pressed="${shape.role === "hole"}">Hole</button>
      </div>
      <div class="colors" id="swatches">${COLORS.map((c) => `<button type="button" data-color="${c}" style="background:${c}" aria-pressed="${shape.color === c}" aria-label="${c}"></button>`).join("")}</div>
      <label style="margin-top:0.4rem">Color <input id="shape-color" type="color" value="${toHex(shape.color)}"></label>
      ${shape.type === "text" ? `<label>Words <input id="shape-text" value="${escapeAttr(shape.text || "Hi")}"></label>` : ""}
      <p class="hint" style="margin-top:0.55rem">Position (mm)</p>
      <div class="grid3">
        ${["x", "y", "z"].map((a, i) => `<label>${a.toUpperCase()} <input id="pos-${a}" type="number" step="${doc.snap}" value="${fmt(shape.pos[i])}"></label>`).join("")}
      </div>
      <p class="hint">Rotation (degrees)</p>
      <div class="grid3">
        ${["x", "y", "z"].map((a, i) => `<label>${a.toUpperCase()} <input id="rot-${a}" type="number" step="1" value="${fmt(shape.rot[i] || 0)}"></label>`).join("")}
      </div>
      <p class="hint">Filament</p>
      <div class="grid3">
        <label>AMS slot
          <select id="filament-slot">${[1, 2, 3, 4].map((n) => `<option value="${n}" ${(shape.filament || 1) === n ? "selected" : ""}>${n}</option>`).join("")}</select>
        </label>
        <label>Nozzle
          <select id="filament-nozzle">
            <option value="left" ${shape.nozzle === "right" ? "" : "selected"}>Left</option>
            <option value="right" ${shape.nozzle === "right" ? "selected" : ""}>Right</option>
          </select>
        </label>
      </div>
      ${shape.type === "stl" ? stlSizeFields(shape) : `<p class="hint">Size</p>
      <div class="grid3">
        ${labels.map((label, i) => `<label>${label} <input id="${ids[i]}" type="number" step="${shape.type === "group" ? "0.01" : doc.snap}" value="${fmt(shape.size[i])}"></label>`).join("")}
      </div>`}
      ${shape.type === "stl" ? stlCutFields(shape) : ""}
      ${shape.type === "group" ? `<p class="hint">Inside: ${shape.children.map((c) => `${escapeHtml(c.name)}${c.role === "hole" ? " (hole)" : ""}`).join(", ")}</p>` : ""}`;
    host.querySelectorAll("[data-role]").forEach((btn) => {
      btn.onclick = () => commit(() => { shape.role = btn.dataset.role; });
    });
    host.querySelectorAll("[data-color]").forEach((btn) => {
      btn.onclick = () => commit(() => {
        shape.color = btn.dataset.color;
        shape.filamentColor = btn.dataset.color;
      });
    });
    const slot = host.querySelector("#filament-slot");
    const nozzle = host.querySelector("#filament-nozzle");
    if (slot) slot.onchange = () => commit(() => { shape.filament = Number(slot.value); });
    if (nozzle) nozzle.onchange = () => commit(() => { shape.nozzle = nozzle.value === "right" ? "right" : "left"; });
    const lock = host.querySelector("#lock-scale");
    if (lock) lock.onchange = () => commit(() => { shape.lockScale = lock.checked; });
    host.querySelectorAll("[data-mm]").forEach((input) => {
      const axis = Number(input.dataset.mm);
      let before = null;
      const armDim = () => { if (!before) before = JSON.stringify(stripDoc(doc)); };
      input.addEventListener("pointerdown", armDim);
      input.addEventListener("focus", armDim);
      input.addEventListener("input", () => applyMillimeters(axis, Number(input.value)));
      input.addEventListener("change", () => {
        applyMillimeters(axis, Number(input.value));
        const now = JSON.stringify(stripDoc(doc));
        if (before && before !== now) {
          undoStack.push(before);
          redoStack.length = 0;
        }
        before = null;
        refreshList();
        refreshInspector();
        persist();
      });
    });
    const shells = host.querySelector("#btn-shells");
    if (shells) shells.onclick = splitSelectedShells;
    const cutBtn = host.querySelector("#btn-cut");
    if (cutBtn) cutBtn.onclick = cutSelected;
    const axisSel = host.querySelector("#cut-axis");
    if (axisSel) axisSel.onchange = () => {
      const full = fullSize(shape);
      const half = Math.max(0.4, (full[Number(axisSel.value)] || 1) / 2);
      const slider = host.querySelector("#cut-at");
      slider.min = String(-half);
      slider.max = String(half);
      slider.value = "0";
      const readout = host.querySelector("#cut-readout");
      if (readout) readout.textContent = "0.0";
    };
    const cutAt = host.querySelector("#cut-at");
    if (cutAt) cutAt.oninput = () => {
      const readout = host.querySelector("#cut-readout");
      if (readout) readout.textContent = Number(cutAt.value).toFixed(1);
    };
    let snapShot = null;
    const arm = () => { if (!snapShot) snapShot = JSON.stringify(stripDoc(doc)); };
    host.querySelectorAll("input").forEach((input) => {
      if (input.dataset.mm != null || input.dataset.mmNum != null || input.id === "lock-scale" || input.id === "cut-at") return;
      input.addEventListener("focus", arm);
      input.addEventListener("input", () => applyInspector());
      input.addEventListener("change", () => {
        applyInspector();
        const now = JSON.stringify(stripDoc(doc));
        if (snapShot && snapShot !== now) {
          undoStack.push(snapShot);
          redoStack.length = 0;
        }
        snapShot = null;
        refreshList();
        persist();
      });
    });
  }

  function num(id) {
    const el = document.getElementById(id);
    const v = el ? Number(el.value) : NaN;
    return Number.isFinite(v) ? v : 0;
  }

  function applyInspector() {
    const shape = single();
    if (!shape) return;
    const name = document.getElementById("shape-name");
    if (name) shape.name = name.value || shape.name;
    shape.pos = [num("pos-x"), num("pos-y"), num("pos-z")];
    shape.rot = [num("rot-x"), num("rot-y"), num("rot-z")];
    if (shape.type !== "stl") {
      const count = sizeLabels(shape.type).length;
      const ids = ["size-a", "size-b", "size-c"];
      const min = shape.type === "group" ? 0.05 : 0.4;
      const next = [];
      for (let i = 0; i < count; i++) next.push(Math.max(min, num(ids[i]) || min));
      if (shape.type === "tube" && next[1] >= next[0]) next[1] = Math.max(0.4, next[0] - 0.8);
      if (shape.type === "torus" && next[1] >= next[0]) next[1] = Math.max(0.8, next[0] - 1);
      shape.size = next;
    }
    const text = document.getElementById("shape-text");
    if (text) shape.text = text.value || "Hi";
    const color = document.getElementById("shape-color");
    if (color) {
      shape.color = color.value;
      shape.filamentColor = color.value;
    }
    syncShape(shape, true);
    updateWarning();
    pokeReadout();
  }

  function addShape(type) {
    const spec = LIBRARY.find((row) => row[0] === type);
    const holeType = type === "screw_hole" || type === "magnet";
    const shape = {
      id: uid(), type, name: spec[1], role: holeType ? "hole" : "solid",
      color: COLORS[doc.shapes.length % COLORS.length],
      filament: 1, nozzle: "left",
      pos: [0, 0, 0], rot: [0, 0, 0], size: [...spec[2]], mirror: [1, 1, 1],
      text: type === "text" ? "Hi" : undefined,
    };
    const ext = nominalExtents(shape);
    const n = doc.shapes.length;
    shape.pos = [snap(128 + ((n % 3) - 1) * 36), snap(128), snap(ext[2] / 2)];
    commit(() => {
      doc.shapes.push(shape);
      selection = [shape.id];
    });
  }

  function cloneShape(shape) {
    const copy = structuredClone(stripDoc({ shapes: [shape] }).shapes[0]);
    const walk = (s) => { s.id = uid(); (s.children || []).forEach(walk); };
    walk(copy);
    return copy;
  }

  function duplicateSelected() {
    if (!selection.length) return;
    commit(() => {
      const copies = selection.map((id) => cloneShape(shapeById(id)));
      copies.forEach((s) => { s.pos[0] = snap(s.pos[0] + 12); doc.shapes.push(s); });
      selection = copies.map((s) => s.id);
    });
  }

  function deleteSelected() {
    if (!selection.length) return;
    commit(() => {
      const drop = new Set(selection);
      doc.shapes = doc.shapes.filter((s) => !drop.has(s.id));
      selection = [];
    });
  }

  function flip(axis) {
    commit(() => {
      selection.forEach((id) => {
        const s = shapeById(id);
        s.mirror = s.mirror || [1, 1, 1];
        s.mirror[axis] *= -1;
      });
    });
  }

  function mirrorCopy() {
    if (!selection.length) return;
    const xs = selection.map((id) => shapeById(id).pos[0]);
    const mid = (Math.min(...xs) + Math.max(...xs)) / 2;
    commit(() => {
      const copies = selection.map((id) => {
        const copy = cloneShape(shapeById(id));
        copy.pos[0] = snap(2 * mid - copy.pos[0]);
        copy.mirror = copy.mirror || [1, 1, 1];
        copy.mirror[0] *= -1;
        doc.shapes.push(copy);
        return copy.id;
      });
      selection = copies;
    });
  }

  function dropToBed() {
    commit(() => {
      selection.forEach((id) => {
        const shape = shapeById(id);
        const box = worldBox(shape);
        if (!box.isEmpty()) shape.pos[2] = snap(shape.pos[2] - box.min.z);
      });
    });
  }

  function align(axis, mode) {
    const boxes = selection.map((id) => ({ id, box: worldBox(shapeById(id)) })).filter((b) => !b.box.isEmpty());
    if (boxes.length < 2) return;
    const min = Math.min(...boxes.map((b) => b.box.min.getComponent(axis)));
    const max = Math.max(...boxes.map((b) => b.box.max.getComponent(axis)));
    const mid = (min + max) / 2;
    commit(() => {
      for (const item of boxes) {
        const shape = shapeById(item.id);
        const cur = mode === "min" ? item.box.min.getComponent(axis)
          : mode === "max" ? item.box.max.getComponent(axis)
            : (item.box.min.getComponent(axis) + item.box.max.getComponent(axis)) / 2;
        const target = mode === "min" ? min : mode === "max" ? max : mid;
        shape.pos[axis] = snap(shape.pos[axis] + target - cur);
      }
    });
  }

  function groupSelected() {
    if (selection.length < 2) return;
    const items = selection.map(shapeById).filter(Boolean);
    const box = new THREE.Box3();
    items.forEach((s) => box.union(worldBox(s)));
    const c = box.getCenter(new THREE.Vector3());
    commit(() => {
      const children = items.map((s) => {
        const child = stripDoc({ shapes: [s] }).shapes[0];
        child.pos = [s.pos[0] - c.x, s.pos[1] - c.y, s.pos[2] - c.z];
        return child;
      });
      const group = {
        id: uid(), type: "group", name: "Group", role: "solid",
        color: (items.find((s) => s.role !== "hole") || items[0]).color,
        pos: [c.x, c.y, c.z], rot: [0, 0, 0], size: [1, 1, 1], mirror: [1, 1, 1],
        children,
      };
      const drop = new Set(selection);
      doc.shapes = doc.shapes.filter((s) => !drop.has(s.id));
      doc.shapes.push(group);
      selection = [group.id];
    });
  }

  function ungroupSelected() {
    const group = single();
    if (!group || group.type !== "group") return;
    const q = quatOf(group);
    commit(() => {
      const ids = [];
      for (const child of group.children) {
        const p = new THREE.Vector3(child.pos[0] * group.size[0], child.pos[1] * group.size[1], child.pos[2] * group.size[2]).applyQuaternion(q);
        child.pos = [group.pos[0] + p.x, group.pos[1] + p.y, group.pos[2] + p.z];
        const cq = new THREE.Quaternion().setFromEuler(new THREE.Euler(rad(child.rot[0] || 0), rad(child.rot[1] || 0), rad(child.rot[2] || 0), "ZYX"));
        const e = new THREE.Euler().setFromQuaternion(q.clone().multiply(cq), "ZYX");
        child.rot = [deg(e.x), deg(e.y), deg(e.z)];
        if (child.type === "stl" || child.type === "group") {
          child.size = child.size.map((v, i) => v * group.size[i]);
        } else if (child.size.length === 3) {
          child.size = child.size.map((v, i) => v * Math.abs(group.size[i]));
        }
        doc.shapes.push(child);
        ids.push(child.id);
      }
      doc.shapes = doc.shapes.filter((s) => s.id !== group.id);
      selection = ids;
    });
  }

  function setExtent(shape, axis, full) {
    const min = 0.4;
    full = Math.max(min, full);
    if (shape.type === "box" || shape.type === "wedge" || shape.type === "pyramid" || shape.type === "lid" || shape.type === "hinge") {
      shape.size[axis] = full;
    } else if (shape.type === "cylinder" || shape.type === "cone") {
      if (axis === 2) shape.size[1] = full;
      else shape.size[0] = full;
    } else if (shape.type === "sphere") shape.size[0] = full;
    else if (shape.type === "torus") {
      if (axis === 2) shape.size[1] = Math.min(full, shape.size[0] - 1);
      else shape.size[0] = Math.max(shape.size[1] + 1, full - shape.size[1]);
    } else if (shape.type === "tube") {
      if (axis === 2) shape.size[2] = full;
      else shape.size[0] = Math.max(shape.size[1] + 0.8, full);
    } else if (shape.type === "screw_hole" || shape.type === "magnet") {
      if (axis === 2) shape.size[1] = full;
      else shape.size[0] = full;
    } else if (shape.type === "text") {
      if (axis === 2) shape.size[1] = full;
      else shape.size[0] = full;
    } else if (shape.type === "stl" && shape.lockScale !== false) {
      const base = shape._base || [1, 1, 1];
      shape.size = scaleForMillimeters(base, shape.size, axis, full, true);
      shape.mm = millimetersOf(base, shape.size);
    } else {
      const base = (shape._base || [1, 1, 1])[axis] || 1;
      shape.size[axis] = Math.max(0.05, full / base);
      if (shape.type === "stl") shape.mm = millimetersOf(shape._base || [1, 1, 1], shape.size);
    }
  }

  function fitBox(box) {
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const radius = 0.5 * Math.max(size.x, size.y, size.z, 50);
    const dist = (radius / Math.sin((camera.fov * Math.PI / 180) / 2)) * 1.25;
    lookFrom(center, new THREE.Vector3(0.7, -1, 0.82), dist);
  }

  function lookFrom(center, dir, dist) {
    camera.up.set(0, 0, 1);
    if (Math.abs(dir.z) > 0.98) camera.up.set(0, 1, 0);
    camera.position.copy(center).addScaledVector(dir.clone().normalize(), dist || 380);
    controls.target.copy(center);
    controls.update();
  }

  function viewFrom(name) {
    const box = new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(BED.x, BED.y, 40));
    if (selection.length) {
      const sel = new THREE.Box3();
      selection.forEach((id) => sel.union(worldBox(shapeById(id))));
      if (!sel.isEmpty()) {
        box.copy(sel);
        box.expandByScalar(24);
      }
    }
    const center = box.getCenter(new THREE.Vector3());
    const dist = Math.max(box.getSize(new THREE.Vector3()).length(), 180);
    const dirs = {
      top: new THREE.Vector3(0, -0.02, 1),
      front: new THREE.Vector3(0, -1, 0.08),
      back: new THREE.Vector3(0, 1, 0.08),
      side: new THREE.Vector3(1, -0.08, 0.12),
      left: new THREE.Vector3(-1, -0.08, 0.12),
      bottom: new THREE.Vector3(0, -0.02, -1),
      fit: null,
    };
    if (name === "fit") fitBox(box);
    else lookFrom(center, dirs[name] || dirs.front, dist);
  }

  function undo() {
    if (testSession) stopTest();
    if (!undoStack.length) return;
    redoStack.push(JSON.stringify(stripDoc(doc)));
    const prev = JSON.parse(undoStack.pop());
    doc.shapes = prev.shapes;
    doc.name = prev.name;
    doc.snap = prev.snap;
    selection = selection.filter((id) => shapeById(id));
    afterChange();
  }
  function redo() {
    if (testSession) stopTest();
    if (!redoStack.length) return;
    undoStack.push(JSON.stringify(stripDoc(doc)));
    const next = JSON.parse(redoStack.pop());
    doc.shapes = next.shapes;
    doc.name = next.name;
    doc.snap = next.snap;
    afterChange();
  }

  function exportSolid(kind, selectedOnly = false) {
    if (selectedOnly && !selection.length) {
      toast("Select a part first.");
      return;
    }
    const base = safeName(doc.name);
    if (kind === "stl" && !selectedOnly) {
      const mesh = printable(doc);
      if (mesh.error) {
        toast(mesh.error);
        return;
      }
      if (mesh.skippedHoles) toast("Ungrouped holes were left out. Group a hole with a solid to cut it.");
      downloadBlob(encodeSTL(mesh.positions, mesh.indices), `${base}.stl`, "model/stl");
      return;
    }
    const result = exportParts(doc, selectedOnly ? selection : null);
    if (result.error) {
      toast(result.error);
      return;
    }
    if (result.skippedHoles) toast("Ungrouped holes were left out. Group a hole with a solid to cut it.");
    if (kind === "stl") {
      const file = encodePartSTL(result.parts, base);
      downloadBlob(file.data, file.filename, file.type);
    } else {
      const suffix = selectedOnly ? "-selected" : "";
      downloadBlob(encode3MF(result.parts, doc.name || "Model Desk"), `${base}${suffix}.3mf`, "model/3mf");
    }
  }

  document.getElementById("library").onclick = (e) => {
    const btn = e.target.closest("[data-add]");
    if (btn) addShape(btn.dataset.add);
  };
  document.getElementById("undo").onclick = undo;
  document.getElementById("redo").onclick = redo;
  document.getElementById("snap").onchange = (e) => { doc.snap = Number(e.target.value); persist(); };
  document.getElementById("btn-fit").onclick = () => viewFrom("fit");
  document.getElementById("btn-test").onclick = () => { if (testSession) stopTest(); else beginTest(); };
  document.getElementById("btn-test-reset").onclick = () => testSession?.restore();
  document.getElementById("view-top").onclick = () => viewFrom("top");
  document.getElementById("view-front").onclick = () => viewFrom("front");
  document.getElementById("view-side").onclick = () => viewFrom("side");
  document.getElementById("cube").onclick = (e) => {
    const btn = e.target.closest("[data-view]");
    if (btn) viewFrom(btn.dataset.view);
  };
  document.getElementById("btn-measure").onclick = () => {
    measureOn = !measureOn;
    document.getElementById("btn-measure").classList.toggle("primary", measureOn);
    document.getElementById("btn-measure").setAttribute("aria-pressed", String(measureOn));
  };
  document.getElementById("design-name").onchange = (e) => { doc.name = e.target.value || "New shape"; persist(); };
  document.getElementById("btn-save").onclick = persist;
  document.getElementById("export-stl").onclick = () => exportSolid("stl");
  document.getElementById("export-3mf").onclick = () => exportSolid("3mf");
  document.getElementById("export-sel-stl").onclick = () => exportSolid("stl", true);
  document.getElementById("export-sel-3mf").onclick = () => exportSolid("3mf", true);
  document.getElementById("export-json").onclick = () => {
    downloadBlob(JSON.stringify(stripDoc(doc), null, 2), `${safeName(doc.name)}.json`, "application/json");
  };
  document.getElementById("import-json").onclick = () => document.getElementById("import-json-file").click();
  document.getElementById("import-json-file").onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const data = JSON.parse(await file.text());
    if (!data.shapes) { toast("That JSON is not a Model Desk design."); return; }
    doc.id = data.id || doc.id;
    doc.name = data.name || doc.name;
    doc.snap = data.snap || 1;
    doc.shapes = data.shapes;
    doc.projectId = data.projectId;
    document.getElementById("design-name").value = doc.name;
    document.getElementById("snap").value = String(doc.snap);
    selection = [];
    await hydrate(doc);
    afterChange();
  };
  document.getElementById("import-stl").onclick = () => document.getElementById("import-stl-file").click();
  document.getElementById("import-stl-file").onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const parsed = parseSTL(await file.arrayBuffer());
    const key = uid("stl");
    rememberSTL(key, parsed.positions, parsed.indices);
    const shape = {
      id: uid(), type: "stl", name: file.name.replace(/\.stl$/i, ""), role: "solid",
      color: COLORS[doc.shapes.length % COLORS.length], stlKey: key,
      filament: 1, nozzle: "left", lockScale: true,
      pos: [128, 128, parsed.size[2] / 2], rot: [0, 0, 0], size: [1, 1, 1], mirror: [1, 1, 1],
    };
    commit(() => { doc.shapes.push(shape); selection = [shape.id]; });
  };

  const commentHost = document.getElementById("comment-drawer");
  commentDesk = mountComments(commentHost, {
    projectId: () => doc.projectId || doc.id,
    allowDesign: true,
    design: () => stripDoc(doc),
    canvas: () => renderer.domElement,
    partChoices: () => doc.shapes.map((s) => ({ id: s.id, name: s.name })),
    parts: () => selection.map((id) => shapeById(id)).filter(Boolean).map((s) => ({ id: s.id, name: s.name })),
    pickPoint: true,
    setPinMode: (on) => {
      pinMode = Boolean(on);
      stage.classList.toggle("pin-mode", pinMode);
      if (pinMode) {
        commentHost.hidden = false;
        stopTest();
        measureOn = false;
        document.getElementById("btn-measure").classList.remove("primary");
      }
    },
    setPins: (pins) => pinLayer.set(pins || []),
    onPickPoint: (cb) => { pinPick = cb; },
  });
  document.getElementById("btn-comment").onclick = () => {
    commentHost.hidden = !commentHost.hidden;
    if (!commentHost.hidden) commentDesk.refreshParts();
  };

  addEventListener("keydown", onKey);
  function onKey(e) {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
    if ((e.key === "Delete" || e.key === "Backspace") && !typing) {
      e.preventDefault();
      deleteSelected();
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      if (e.shiftKey) redo(); else undo();
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "y") { e.preventDefault(); redo(); }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "d") { e.preventDefault(); duplicateSelected(); }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "g") { e.preventDefault(); groupSelected(); }
  }

  function pointerRay(e) {
    const r = renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
  }
  function planePoint(plane, origin) {
    const used = origin ? new THREE.Plane().setFromNormalAndCoplanarPoint(plane, origin) : bedPlane;
    const hit = new THREE.Vector3();
    return raycaster.ray.intersectPlane(used, hit) ? hit : null;
  }

  async function beginTest() {
    const anySlide = doc.shapes.some((s) => s.slide);
    const meshes = [...meshMap.entries()]
      .filter(([, m]) => m.userData.role !== "hole" && m.visible)
      .map(([id, mesh]) => {
        const shape = shapeById(id);
        return { mesh, slide: shape?.slide || null, fixed: anySlide ? !shape?.slide : false };
      });
    if (!meshes.length) {
      toast("Add a solid part first. Holes are not physical until they are grouped.");
      return;
    }
    document.getElementById("btn-test").textContent = "Starting…";
    try {
      testSession = await startTest(meshes);
    } catch (err) {
      toast(err.message || "The physics test could not start.");
      document.getElementById("btn-test").textContent = "Test";
      return;
    }
    for (const mesh of meshMap.values()) {
      const gizmo = mesh.getObjectByName("gizmo");
      const wire = mesh.getObjectByName("select-box");
      if (gizmo) gizmo.visible = false;
      if (wire) wire.visible = false;
    }
    document.getElementById("btn-test").textContent = "Stop test";
    document.getElementById("btn-test").classList.add("primary");
    document.getElementById("btn-test-reset").hidden = false;
    document.getElementById("test-hint").hidden = false;
    clock.getDelta();
  }

  function stopTest() {
    if (!testSession) return;
    testSession.restore();
    testSession.free();
    testSession = null;
    document.getElementById("btn-test").textContent = "Test";
    document.getElementById("btn-test").classList.remove("primary");
    document.getElementById("btn-test-reset").hidden = true;
    document.getElementById("test-hint").hidden = true;
    refreshSelectionPaint();
  }

  renderer.domElement.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    pointerRay(e);
    if (pinMode && pinPick) {
      const hit = raycaster.intersectObjects(
        [...meshMap.values()].filter((m) => m.userData.role !== "hole" && m.visible),
        false
      )[0];
      if (hit) {
        const shape = shapeById(hit.object.userData.shapeId);
        pinPick({
          pos: [hit.point.x, hit.point.y, hit.point.z],
          partId: shape?.id || hit.object.userData.shapeId || "",
          partName: shape?.name || "",
        });
        controls.enabled = false;
        gesture = { kind: "pin" };
        renderer.domElement.setPointerCapture(e.pointerId);
        e.preventDefault();
      }
      return;
    }
    if (testSession) {
      const hit = raycaster.intersectObjects(
        [...meshMap.values()].filter((m) => m.userData.role !== "hole"),
        false
      )[0];
      if (hit && testSession.begin(hit.object, hit.point, raycaster)) {
        controls.enabled = false;
        gesture = { kind: "physics" };
        renderer.domElement.setPointerCapture(e.pointerId);
        e.preventDefault();
      }
      return;
    }
    const shape = single();
    const mesh = shape && meshMap.get(shape.id);
    const gizmo = mesh && mesh.getObjectByName("gizmo");
    if (gizmo && gizmo.visible) {
      const hit = raycaster.intersectObjects(gizmo.children, false)[0];
      if (hit) {
        controls.enabled = false;
        const data = hit.object.userData;
        const q = quatOf(shape);
        const axis = new THREE.Vector3(data.axis === 0 ? 1 : 0, data.axis === 1 ? 1 : 0, data.axis === 2 ? 1 : 0).applyQuaternion(q).normalize();
        gesture = {
          kind: data.kind, axis: data.kind === "lift" ? 2 : data.axis, sign: data.sign || 1,
          worldAxis: data.kind === "lift" ? new THREE.Vector3(0, 0, 1) : axis,
          startPos: [...shape.pos], startRot: [...(shape.rot || [0, 0, 0])],
          oldFull: fullSize(shape)[data.axis ?? 2],
          shapeId: shape.id, moved: false,
        };
        const center = mesh.position.clone();
        if (data.kind === "rot") {
          const n = gesture.worldAxis;
          let u = new THREE.Vector3(0, 0, 1);
          if (Math.abs(n.dot(u)) > 0.85) u = new THREE.Vector3(0, 1, 0);
          gesture.xAxis = new THREE.Vector3().crossVectors(u, n).normalize();
          gesture.yAxis = new THREE.Vector3().crossVectors(n, gesture.xAxis).normalize();
          const p = planePoint(n, center);
          gesture.angle0 = p ? Math.atan2(p.clone().sub(center).dot(gesture.yAxis), p.clone().sub(center).dot(gesture.xAxis)) : 0;
        } else {
          const view = camera.getWorldDirection(new THREE.Vector3());
          let normal = new THREE.Vector3().crossVectors(gesture.worldAxis, view).cross(gesture.worldAxis);
          if (normal.lengthSq() < 1e-6) normal = new THREE.Vector3(0, 0, 1);
          normal.normalize();
          const p = planePoint(normal, hit.point);
          gesture.hit0 = p ? p.clone() : hit.point.clone();
          gesture.dragNormal = normal;
        }
        renderer.domElement.setPointerCapture(e.pointerId);
        e.preventDefault();
        return;
      }
    }
    const meshes = [...meshMap.values()];
    const hit = raycaster.intersectObjects(meshes, false)[0];
    if (measureOn) {
      controls.enabled = false;
      const p = hit ? hit.point.clone() : planePoint(new THREE.Vector3(0, 0, 1));
      if (p) addMeasure(p);
      gesture = { kind: "measure" };
      renderer.domElement.setPointerCapture(e.pointerId);
      return;
    }
    if (hit) {
      const id = hit.object.userData.shapeId;
      if (e.shiftKey) selection = selection.includes(id) ? selection.filter((x) => x !== id) : [...selection, id];
      else if (!selection.includes(id)) selection = [id];
      refreshList();
      refreshInspector();
      refreshActions();
      refreshSelectionPaint();
      commentDesk?.refreshParts();
      controls.enabled = false;
      const start = planePoint(new THREE.Vector3(0, 0, 1));
      gesture = {
        kind: "move",
        ids: [...selection],
        start: start ? start.clone() : hit.point.clone(),
        origins: selection.map((sid) => [...shapeById(sid).pos]),
        moved: false,
      };
      renderer.domElement.setPointerCapture(e.pointerId);
      e.preventDefault();
    } else if (!e.shiftKey) {
      selection = [];
      refreshList();
      refreshInspector();
      refreshActions();
      refreshSelectionPaint();
      pokeReadout();
    }
  }, true);

  renderer.domElement.addEventListener("pointermove", (e) => {
    if (gesture?.kind === "physics") {
      pointerRay(e);
      testSession?.move(raycaster);
      return;
    }
    if (!gesture || gesture.kind === "measure" || gesture.kind === "pin") return;
    pointerRay(e);
    const shape = shapeById(gesture.shapeId);
    if (gesture.kind === "move") {
      const p = planePoint(new THREE.Vector3(0, 0, 1));
      if (!p) return;
      const dx = p.x - gesture.start.x;
      const dy = p.y - gesture.start.y;
      if (!gesture.moved) {
        if (Math.hypot(dx, dy) < 0.3) return;
        undoStack.push(JSON.stringify(stripDoc(doc)));
        redoStack.length = 0;
        gesture.moved = true;
      }
      gesture.ids.forEach((id, i) => {
        const s = shapeById(id);
        if (s.slide) {
          const axis = new THREE.Vector3(...s.slide.axis).normalize();
          const home = new THREE.Vector3(...s.slide.home);
          const proposed = new THREE.Vector3(gesture.origins[i][0] + dx, gesture.origins[i][1] + dy, gesture.origins[i][2]);
          const travel = Math.max(0, Math.min(s.slide.travel, proposed.clone().sub(home).dot(axis)));
          const next = home.clone().addScaledVector(axis, travel);
          s.pos = [next.x, next.y, next.z];
        } else {
          s.pos[0] = snap(gesture.origins[i][0] + dx);
          s.pos[1] = snap(gesture.origins[i][1] + dy);
        }
        syncShape(s, false);
      });
      pokeReadout();
      updateWarning();
      return;
    }
    if (!shape) return;
    if (!gesture.moved) {
      undoStack.push(JSON.stringify(stripDoc(doc)));
      redoStack.length = 0;
      gesture.moved = true;
    }
    const center = new THREE.Vector3(...gesture.startPos);
    if (gesture.kind === "rot") {
      const p = planePoint(gesture.worldAxis, center);
      if (!p) return;
      const angle = Math.atan2(p.clone().sub(center).dot(gesture.yAxis), p.clone().sub(center).dot(gesture.xAxis));
      let delta = (angle - gesture.angle0) * 180 / Math.PI;
      if (delta > 180) delta -= 360;
      if (delta < -180) delta += 360;
      shape.rot[gesture.axis] = snapAngle(gesture.startRot[gesture.axis] + delta);
      syncShape(shape, false);
    } else if (gesture.kind === "lift") {
      const p = planePoint(gesture.dragNormal, gesture.hit0);
      if (!p) return;
      const travel = p.clone().sub(gesture.hit0).dot(gesture.worldAxis);
      shape.pos[2] = snap(gesture.startPos[2] + travel);
      syncShape(shape, false);
    } else if (gesture.kind === "size") {
      const p = planePoint(gesture.dragNormal, gesture.hit0);
      if (!p) return;
      const travel = p.clone().sub(gesture.hit0).dot(gesture.worldAxis);
      const target = snap(Math.max(0.4, gesture.oldFull + gesture.sign * travel));
      const locked = shape.type === "stl" && shape.lockScale !== false;
      setExtent(shape, gesture.axis, target);
      syncShape(shape, !locked);
      if (!locked) {
        const now = fullSize(shape)[gesture.axis];
        const delta = now - gesture.oldFull;
        const shift = gesture.worldAxis.clone().multiplyScalar(gesture.sign * delta / 2);
        shape.pos = [gesture.startPos[0] + shift.x, gesture.startPos[1] + shift.y, gesture.startPos[2] + shift.z];
      }
      syncShape(shape, false);
    }
    pokeReadout();
    updateWarning();
  });

  const endGesture = () => {
    if (gesture?.kind === "physics") testSession?.end();
    else if (gesture && gesture.moved) persist();
    gesture = null;
    controls.enabled = true;
    if (!testSession) refreshInspector();
  };
  renderer.domElement.addEventListener("pointerup", endGesture);
  renderer.domElement.addEventListener("pointercancel", endGesture);

  function addMeasure(p) {
    measurePts.push(p);
    if (measurePts.length > 2) measurePts.shift();
    const label = document.getElementById("measure-label");
    if (measurePts.length === 2) {
      const a = measurePts[0], b = measurePts[1];
      measureLine.geometry.setFromPoints([a, b]);
      measureLine.geometry.computeBoundingSphere();
      measureLine.visible = true;
      const d = a.distanceTo(b);
      label.hidden = false;
      label.innerHTML = `${d.toFixed(1)} mm<br>Δ ${ (b.x - a.x).toFixed(1) }, ${(b.y - a.y).toFixed(1)}, ${(b.z - a.z).toFixed(1)}`;
    } else {
      measureLine.visible = false;
      label.hidden = true;
    }
  }

  function placeMeasureLabel() {
    const label = document.getElementById("measure-label");
    if (!label || label.hidden || measurePts.length < 2) return;
    const mid = measurePts[0].clone().lerp(measurePts[1], 0.5).project(camera);
    const r = renderer.domElement.getBoundingClientRect();
    const stageR = stage.getBoundingClientRect();
    label.style.left = `${((mid.x * 0.5 + 0.5) * r.width) + (r.left - stageR.left)}px`;
    label.style.top = `${((-mid.y * 0.5 + 0.5) * r.height) + (r.top - stageR.top)}px`;
  }

  function animate() {
    frame = requestAnimationFrame(animate);
    if (testSession) testSession.step(clock.getDelta());
    controls.update();
    const distScale = camera.position.distanceTo(controls.target);
    for (const mesh of meshMap.values()) {
      const g = mesh.getObjectByName("gizmo");
      if (!g || !g.visible) continue;
      const parent = Math.max(0.2, Math.abs(mesh.scale.x), Math.abs(mesh.scale.y), Math.abs(mesh.scale.z));
      const px = THREE.MathUtils.clamp(distScale * 0.011, 3.2, 9) / parent;
      g.children.forEach((child) => {
        if (child.userData.kind === "size" || child.userData.kind === "lift") child.scale.setScalar(px);
      });
    }
    placeMeasureLabel();
    renderer.render(scene, camera);
  }

  resize();
  addEventListener("resize", resize);
  rebuildAll();
  refreshList();
  refreshInspector();
  refreshActions();
  updateWarning();
  pokeReadout();
  viewFrom("front");
  animate();
  persist();

  window.modelDesk = {
    getDoc: () => doc,
    getSelection: () => selection.slice(),
    getPose: () => [...meshMap.entries()].map(([id, mesh]) => ({
      id, x: mesh.position.x, y: mesh.position.y, z: mesh.position.z,
    })),
    project: (index) => {
      const mesh = [...meshMap.values()][index];
      if (!mesh) return null;
      const v = mesh.position.clone().project(camera);
      return { x: v.x * 0.5 + 0.5, y: -v.y * 0.5 + 0.5 };
    },
  };

  return {
    destroy() {
      stopComments();
      commentDesk?.destroy?.();
      pinLayer?.dispose();
      if (testSession) {
        testSession.free();
        testSession = null;
      }
      cancelAnimationFrame(frame);
      removeEventListener("keydown", onKey);
      removeEventListener("resize", resize);
      controls.dispose();
      renderer.dispose();
      delete window.modelDesk;
    },
  };
}

async function docFromProject(id) {
  const res = await fetch(`${id}/manifest.json`, { cache: "no-store" });
  if (!res.ok) throw new Error("Project not found");
  const man = await res.json();
  const doc = newDesign(`${man.name} shapes`);
  doc.projectId = id;
  doc.shapes = [];
  if (man.origin === "makerworld" || man.kind === "mesh") {
    doc.meshImport = true;
    const credit = man.makerworld || {};
    doc.credit = {
      author: credit.author || "",
      license: credit.license || "",
      url: credit.url || "",
    };
  }
  for (const part of man.parts) {
    const buf = await fetch(`${id}/${encodeURI(part.file)}`).then((r) => r.arrayBuffer());
    const parsed = parseSTL(buf);
    const key = `url:${id}/${part.file}`;
    rememberSTL(key, parsed.positions, parsed.indices);
    const euler = new THREE.Euler(part.rot[0] || 0, part.rot[1] || 0, part.rot[2] || 0, "XYZ");
    const center = new THREE.Vector3(...parsed.center).applyEuler(euler);
    const pos = [part.pos[0] + center.x, part.pos[1] + center.y, part.pos[2] + center.z];
    doc.shapes.push({
      id: uid(), type: "stl", name: part.name, role: "solid", color: part.color,
      filament: part.filament || part.extruder || 1,
      nozzle: part.nozzle === "right" ? "right" : "left",
      filamentColor: part.filamentColor || part.color,
      lockScale: true,
      stlKey: key, url: `${id}/${part.file}`,
      pos, rot: (part.rot || [0, 0, 0]).map((r) => r * 180 / Math.PI),
      size: [1, 1, 1], mirror: [1, 1, 1],
      slide: part.move ? { axis: part.move.axis, travel: part.move.travel, home: pos } : undefined,
    });
  }
  return doc;
}

async function hydrate(doc) {
  const walk = async (shape) => {
    if (shape.type === "stl" && shape.stlKey && !hasSTL(shape.stlKey) && shape.url) {
      const buf = await fetch(encodeURI(shape.url)).then((r) => r.arrayBuffer());
      const parsed = parseSTL(buf);
      rememberSTL(shape.stlKey, parsed.positions, parsed.indices);
    }
    for (const child of shape.children || []) await walk(child);
  };
  for (const shape of doc.shapes || []) await walk(shape);
}

function gridLines(step, color, z) {
  const pts = [];
  for (let i = 0; i <= BED.x; i += step) {
    pts.push(i, 0, z, i, BED.y, z);
    pts.push(0, i, z, BED.x, i, z);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  return new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color }));
}

function meshNote(doc) {
  if (!doc.meshImport) return "";
  const credit = doc.credit || {};
  const link = /^https:\/\/(?:www\.)?makerworld\.com\//i.test(credit.url || "")
    ? ` · <a href="${escapeAttr(credit.url)}" target="_blank" rel="noopener noreferrer">MakerWorld</a>`
    : "";
  const by = credit.author || credit.license
    ? `<p class="credit">By ${escapeHtml(credit.author || "the maker")} · ${escapeHtml(credit.license || "see the model page")}${link}</p>`
    : "";
  return `${by}<p class="hint">Imported mesh. Drag to move it, split shells or cut on a plane, set an AMS slot, and scale X Y Z in millimeters. Personal use — keep the author and license.</p>`;
}

function escapeHtml(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function escapeAttr(s) {
  return escapeHtml(s).replace(/"/g, "&quot;");
}
function toHex(color) {
  try { return `#${new THREE.Color(color).getHexString()}`; } catch { return "#2f6fbf"; }
}
