import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { STLLoader } from "three/addons/loaders/STLLoader.js";
import { mountComments } from "./comments.js";

export async function showViewer(app, id) {
  document.body.dataset.view = "viewer";
  const project = decodeURIComponent(id.split("?")[0].replace(/^\//, ""));
  app.innerHTML = `<p class="page">Loading ${escapeHtml(project)}…</p>`;
  const res = await fetch(`${project}/manifest.json`, { cache: "no-store" });
  if (!res.ok) {
    app.innerHTML = `<p class="page">That project is not on the desk.</p>`;
    return { destroy() {} };
  }
  const man = await res.json();
  document.title = `${man.name} — Model Desk`;
  app.innerHTML = `
    <div class="viewer">
      <aside class="side">
        <p class="hint"><a href="#/">All designs</a></p>
        <h1>${escapeHtml(man.name)}</h1>
        <p class="hint">Version ${man.version} · ${escapeHtml(man.printer || "Bambu Lab X2D")} · ${escapeHtml(man.summary || "")}</p>
        <p><a class="btn primary" href="#/edit?project=${encodeURIComponent(project)}">Open in editor</a></p>
        <h2>Parts</h2>
        <div id="part-toggles"></div>
        <label class="check"><input type="checkbox" id="show-dims"> Dimensions</label>
        <div id="moves"></div>
        <div class="row" style="margin-top:0.4rem">
          <button type="button" id="explode" class="primary">Explode</button>
          <button type="button" id="assemble">Assemble</button>
        </div>
        <h2>Files</h2>
        <div class="actions" id="downloads"></div>
        <h2>Versions</h2>
        <ul class="history" id="history"></ul>
      </aside>
      <div class="stage" id="stage"></div>
      <aside class="side right" id="viewer-comments">
        <h2>Pictures</h2>
        <div class="renders" id="renders"></div>
      </aside>
    </div>`;

  const toggles = document.getElementById("part-toggles");
  toggles.innerHTML = man.parts.map((p) => `
    <label class="check"><input type="checkbox" data-part="${p.id}" checked> ${escapeHtml(p.name)}</label>`).join("");
  document.getElementById("downloads").innerHTML = [
    ...(man.parts || []).map((p) => `<a class="btn" href="${project}/${encodeURI(p.file)}" download>STL · ${escapeHtml(p.name)}</a>`),
    ...(man.plates || []).map((p) => `<a class="btn" href="${project}/${encodeURI(p)}">3MF · ${escapeHtml(p.split("/").pop())}</a>`),
  ].join("");
  document.getElementById("history").innerHTML = (man.history || []).map((h) =>
    `<li><strong>v${h.version}</strong> · ${escapeHtml(h.date || "")}<br>${escapeHtml(h.note || "")}</li>`).join("")
    || `<li>Version ${man.version}</li>`;
  document.getElementById("renders").innerHTML = (man.renders || []).map((src) =>
    `<img src="${project}/${encodeURI(src)}" alt="">`).join("");

  const stage = document.getElementById("stage");
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0xe7eef0);
  stage.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.5, 5000);
  camera.up.set(0, 0, 1);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(125, 76, 30);
  camera.position.set(125 - 180, 76 - 320, 240);
  controls.update();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x99a3ad, 1.35));
  const sun = new THREE.DirectionalLight(0xffffff, 1.8);
  sun.position.set(160, -240, 320);
  scene.add(sun);
  const grid = new THREE.GridHelper(400, 16, 0xb7c3cc, 0xd5dee6);
  grid.rotation.x = Math.PI / 2;
  grid.position.set(125, 70, 0);
  scene.add(grid);

  const meshes = new Map();
  let exploded = false;
  const loader = new STLLoader();
  const moves = document.getElementById("moves");
  for (const part of man.parts) {
    part.offset = 0;
    if (part.move) {
      const row = document.createElement("label");
      row.className = "check";
      row.innerHTML = `${escapeHtml(part.name)} <input type="range" min="0" max="${part.move.travel}" step="0.5" value="0" data-move="${part.id}" style="flex:1"> <span data-readout="${part.id}">0</span>`;
      moves.appendChild(row);
    }
    loader.load(`${project}/${encodeURI(part.file)}`, (geo) => {
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
        color: part.color || "#3f7fbf", roughness: 0.5, metalness: 0.05,
      }));
      mesh.rotation.set(part.rot?.[0] || 0, part.rot?.[1] || 0, part.rot?.[2] || 0);
      meshes.set(part.id, mesh);
      scene.add(mesh);
      place(part);
    });
  }

  function place(part) {
    const mesh = meshes.get(part.id);
    if (!mesh) return;
    const k = exploded ? 1 : 0;
    const ex = part.explode || [0, 0, 0];
    const axis = part.move?.axis || [0, 0, 0];
    mesh.position.set(
      part.pos[0] + ex[0] * k + axis[0] * (part.offset || 0),
      part.pos[1] + ex[1] * k + axis[1] * (part.offset || 0),
      part.pos[2] + ex[2] * k + axis[2] * (part.offset || 0)
    );
  }

  toggles.addEventListener("change", (e) => {
    const id = e.target.dataset?.part;
    if (!id) return;
    const mesh = meshes.get(id);
    if (mesh) mesh.visible = e.target.checked;
  });
  moves.addEventListener("input", (e) => {
    const id = e.target.dataset?.move;
    if (!id) return;
    const part = man.parts.find((p) => p.id === id);
    part.offset = Number(e.target.value);
    const readout = moves.querySelector(`[data-readout="${id}"]`);
    if (readout) readout.textContent = part.offset.toFixed(1);
    place(part);
  });
  document.getElementById("explode").onclick = () => {
    exploded = true;
    man.parts.forEach(place);
  };
  document.getElementById("assemble").onclick = () => {
    exploded = false;
    man.parts.forEach(place);
  };

  const dimGroup = new THREE.Group();
  scene.add(dimGroup);
  const dimMat = new THREE.LineBasicMaterial({ color: 0xc73838 });
  (man.dims || []).forEach((dim) => {
    const a = new THREE.Vector3(...dim.a);
    const b = new THREE.Vector3(...dim.b);
    const geo = new THREE.BufferGeometry().setFromPoints([a, b]);
    dimGroup.add(new THREE.Line(geo, dimMat));
  });
  dimGroup.visible = false;
  const dimLabel = document.createElement("div");
  dimLabel.className = "floater";
  dimLabel.hidden = true;
  dimLabel.textContent = (man.dims || []).map((d) => d.text).join(" · ");
  stage.appendChild(dimLabel);
  document.getElementById("show-dims").onchange = (e) => {
    dimGroup.visible = e.target.checked;
    dimLabel.hidden = !e.target.checked;
  };

  const commentMount = document.createElement("div");
  document.getElementById("viewer-comments").appendChild(commentMount);
  mountComments(commentMount, {
    projectId: () => project,
    allowDesign: false,
    canvas: () => renderer.domElement,
  });

  function resize() {
    const w = stage.clientWidth || 800;
    const h = stage.clientHeight || 600;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  }
  resize();
  let frame = 0;
  const onResize = () => resize();
  addEventListener("resize", onResize);
  const loop = () => {
    frame = requestAnimationFrame(loop);
    controls.update();
    renderer.render(scene, camera);
  };
  loop();

  return {
    destroy() {
      cancelAnimationFrame(frame);
      removeEventListener("resize", onResize);
      controls.dispose();
      renderer.dispose();
    },
  };
}

function escapeHtml(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
