import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { STLLoader } from "three/addons/loaders/STLLoader.js";
import { startCommentDesk } from "./comment-log.js?v=12";
import { filesSourceMarkup } from "./files-source.js?v=11";
import { mountComments } from "./comments.js?v=12";
import { createPinLayer } from "./pins.js?v=12";
import { startTest } from "./physics.js?v=10";
import { createWebFidget } from "./web-fidget.js?v=10";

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
  let imported = null;
  if (man.origin === "makerworld" || man.makerworld) {
    try {
      const extra = await fetch(`${encodeURIComponent(project)}/import.json`, { cache: "no-store" });
      if (extra.ok) imported = await extra.json();
    } catch { /* the credit still shows */ }
  }
  document.title = `${man.name} — Model Desk`;
  app.innerHTML = `
    <div class="viewer">
      <aside class="side">
        <p class="hint"><a href="#/">All designs</a></p>
        <h1>${escapeHtml(man.name)}</h1>
        <div class="activity-slot" data-project-badge="${escapeAttr(project)}"></div>
        <h2 class="panel-label">Comment history</h2>
        <div class="history-panel" data-comment-history="${escapeAttr(project)}"><p class="hint">Loading comments…</p></div>
        <p class="hint">Version ${man.version} · ${escapeHtml(man.printer || "Bambu Lab X2D")} · ${escapeHtml(man.summary || "")}</p>
        ${makerCredit(man, imported)}
        <p><a class="btn primary" href="#/edit?project=${encodeURIComponent(project)}">Open in editor</a></p>
        <h2>Parts</h2>
        <div id="part-toggles"></div>
        <label class="check"><input type="checkbox" id="show-dims"> Dimensions</label>
        <div id="moves"></div>
        <div class="row" style="margin-top:0.4rem">
          <button type="button" id="explode" class="primary">Explode</button>
          <button type="button" id="assemble">Assemble</button>
        </div>
        <h2>Try it</h2>
        <p class="hint" id="test-hint">Drag a drawer straight out. It stays on its rail, hits the base, and stops at the end of the travel.</p>
        <p class="hint" id="flex-readout" hidden></p>
        <div class="row">
          <button type="button" id="btn-test">Test</button>
          <button type="button" id="btn-test-reset" hidden>Reset</button>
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

  const stopComments = startCommentDesk({ project });

  const toggles = document.getElementById("part-toggles");
  const parts = man.parts || [];
  toggles.innerHTML = parts.map((p) => `
    <label class="check"><input type="checkbox" data-part="${p.id}" checked> ${escapeHtml(p.name)}</label>`).join("");
  document.getElementById("downloads").innerHTML = [
    ...parts.map((p) => `<a class="btn" href="${project}/${encodeURI(p.file)}" download>STL · ${escapeHtml(p.name)}</a>`),
    ...(man.plates || []).map((p) => `<a class="btn" href="${project}/${encodeURI(p)}">3MF · ${escapeHtml(p.split("/").pop())}</a>`),
  ].join("");
  document.getElementById("history").innerHTML = (man.history || []).map((h) =>
    `<li><strong>v${h.version}</strong> · ${escapeHtml(h.date || "")}<br>${escapeHtml(h.note || "")}</li>`).join("")
    || `<li>Version ${man.version}</li>`;
  document.getElementById("renders").innerHTML = (man.renders || []).map((src) =>
    `<img src="${project}/${encodeURI(src)}" alt="">`).join("");
  if (man.origin === "makerworld" || man.kind === "mesh") {
    const hint = document.getElementById("test-hint");
    if (hint) hint.textContent = "Imported mesh. Open it in the editor to move, split, scale, or set a filament per part.";
  }
  if (!(man.dims || []).length) {
    const dims = document.getElementById("show-dims");
    if (dims) dims.closest("label").hidden = true;
  }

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
  if (man.camera && man.camera.target) {
    const t = man.camera.target;
    const span = man.camera.span || [200, 200, 120];
    const dist = Math.max(span[0], span[1], span[2]) * 1.35;
    controls.target.set(t[0], t[1], t[2]);
    camera.position.set(t[0] - dist * 0.35, t[1] - dist, t[2] + dist * 0.45);
  }
  controls.update();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x99a3ad, 1.35));
  const sun = new THREE.DirectionalLight(0xffffff, 1.8);
  sun.position.set(160, -240, 320);
  scene.add(sun);
  const grid = new THREE.GridHelper(400, 16, 0xb7c3cc, 0xd5dee6);
  grid.rotation.x = Math.PI / 2;
  grid.position.set(125, 70, 0);
  if (man.camera && man.camera.target) {
    grid.position.set(man.camera.target[0], man.camera.target[1], 0);
  }
  scene.add(grid);

  const meshes = new Map();
  let flexModel = null;
  let fidget = null;
  let pinMode = false;
  let pinPick = null;
  const pinLayer = createPinLayer(scene);
  if (man.sim === "web-fidget") {
    fidget = createWebFidget(scene);
    controls.target.set(0, 0, 32);
    camera.position.set(78, -120, 58);
    controls.update();
    document.getElementById("test-hint").textContent = "Drag the teal hub up. Every arm splays with it. Let go and the speed stays in the parts until the hinges and the other arms take it out. Drag one arm and the rest of the web follows.";
  }
  let exploded = false;
  const loader = new STLLoader();
  const moves = document.getElementById("moves");
  for (const part of parts) {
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
      mesh.userData.partId = part.id;
      mesh.userData.slide = !!part.move;
      meshes.set(part.id, mesh);
      scene.add(mesh);
      place(part);
      if (meshes.size === man.parts.length) armStation();
    });
  }

  async function armStation() {
    if (flexModel || testSession || !man.parts.some((p) => p.move)) return;
    const items = man.parts.map((p) => ({
      mesh: meshes.get(p.id),
      slide: p.move ? { axis: p.move.axis, travel: p.move.travel, home: p.pos } : null,
      fixed: !p.move,
      collide: p.id === "base" || !!p.move,
    }));
    try {
      testSession = await startTest(items);
    } catch (err) {
      console.error(err);
      return;
    }
    document.getElementById("btn-test").textContent = "Stop test";
    document.getElementById("btn-test").classList.add("primary");
    document.getElementById("btn-test-reset").hidden = false;
    clock.getDelta();
  }

  function syncMoveReadouts() {
    for (const part of man.parts) {
      if (!part.move) continue;
      const mesh = meshes.get(part.id);
      if (!mesh) continue;
      const axis = part.move.axis;
      const travel = (mesh.position.x - part.pos[0]) * axis[0]
        + (mesh.position.y - part.pos[1]) * axis[1]
        + (mesh.position.z - part.pos[2]) * axis[2];
      part.offset = travel;
      const input = moves.querySelector(`[data-move="${part.id}"]`);
      const readout = moves.querySelector(`[data-readout="${part.id}"]`);
      if (readout) readout.textContent = travel.toFixed(1);
      if (input && document.activeElement !== input) input.value = String(travel);
    }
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
    if (testSession?.setSlide) testSession.setSlide(meshes.get(id), part.offset);
    else place(part);
  });
  document.getElementById("assemble").onclick = () => {
    if (testSession) stopTest();
    exploded = false;
    man.parts.forEach(place);
  };

  let testSession = null;
  if (fidget) {
    try {
      testSession = await startTest(fidget.items);
      document.getElementById("btn-test").textContent = "Stop test";
      document.getElementById("btn-test").classList.add("primary");
      document.getElementById("btn-test-reset").hidden = false;
    } catch (err) {
      console.error(err);
    }
  }
  const clock = new THREE.Clock();
  clock.getDelta();
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let grabbing = false;

  function pointerRay(e) {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
  }

  async function beginTest() {
    if (flexModel) {
      testSession = flexModel;
      document.getElementById("btn-test").textContent = "Stop test";
      document.getElementById("btn-test").classList.add("primary");
      document.getElementById("btn-test-reset").hidden = false;
      document.getElementById("flex-readout").hidden = false;
      clock.getDelta();
      return;
    }
    if (fidget) {
      try {
        testSession = await startTest(fidget.items);
      } catch (err) {
        console.error(err);
        return;
      }
      document.getElementById("btn-test").textContent = "Stop test";
      document.getElementById("btn-test").classList.add("primary");
      document.getElementById("btn-test-reset").hidden = false;
      clock.getDelta();
      return;
    }
    if (man.parts.some((p) => p.move)) {
      await armStation();
      return;
    }
    const list = [...meshes.values()].filter((m) => m.visible);
    if (list.length < man.parts.length) {
      document.getElementById("btn-test").textContent = "Still loading…";
      return;
    }
    document.getElementById("btn-test").textContent = "Starting…";
    try {
      testSession = await startTest(list);
    } catch (err) {
      console.error(err);
      document.getElementById("btn-test").textContent = "Test";
      return;
    }
    document.getElementById("btn-test").textContent = "Stop test";
    document.getElementById("btn-test").classList.add("primary");
    document.getElementById("btn-test-reset").hidden = false;
    clock.getDelta();
  }

  function stopTest() {
    if (!testSession) return;
    testSession.restore();
    if (!flexModel) testSession.free();
    testSession = null;
    grabbing = false;
    controls.enabled = true;
    document.getElementById("btn-test").textContent = "Test";
    document.getElementById("btn-test").classList.remove("primary");
    document.getElementById("btn-test-reset").hidden = true;
    document.getElementById("flex-readout").hidden = true;
    if (!flexModel) man.parts.forEach(place);
  }

  document.getElementById("btn-test").onclick = () => { if (testSession) stopTest(); else beginTest(); };
  document.getElementById("btn-test-reset").onclick = () => testSession?.restore();
  document.getElementById("explode").onclick = () => {
    if (testSession) stopTest();
    exploded = true;
    man.parts.forEach(place);
  };

  renderer.domElement.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    pointerRay(e);
    if (pinMode && pinPick) {
      const targets = flexModel ? flexModel.panels() : fidget ? fidget.meshes : [...meshes.values()].filter((m) => m.visible);
      const hit = raycaster.intersectObjects(targets, false)[0];
      if (hit) {
        const part = parts.find((p) => p.id === hit.object.userData.partId)
          || parts.find((p) => meshes.get(p.id) === hit.object);
        pinPick({
          pos: [hit.point.x, hit.point.y, hit.point.z],
          partId: part?.id || hit.object.userData.partId || "",
          partName: part?.name || "",
        });
        controls.enabled = false;
        grabbing = true;
        renderer.domElement.setPointerCapture(e.pointerId);
        e.preventDefault();
      }
      return;
    }
    if (!testSession) return;
    const targets = flexModel ? flexModel.panels() : fidget ? fidget.meshes : [...meshes.values()];
    const hits = raycaster.intersectObjects(targets, false);
    const hit = hits.find((h) => h.object.userData.kind === "hub")
      || hits.find((h) => h.object.userData.slide)
      || hits.find((h) => h.object.userData.kind === "arm")
      || hits[0];
    if (hit && testSession.begin(hit.object, hit.point, raycaster, e)) {
      grabbing = true;
      controls.enabled = false;
      renderer.domElement.setPointerCapture(e.pointerId);
      e.preventDefault();
    }
  }, true);
  renderer.domElement.addEventListener("pointermove", (e) => {
    if (!grabbing || !testSession) return;
    pointerRay(e);
    testSession.move(raycaster, e);
  });
  const endGrab = () => {
    if (!grabbing) return;
    testSession?.end();
    grabbing = false;
    controls.enabled = true;
  };
  renderer.domElement.addEventListener("pointerup", endGrab);
  renderer.domElement.addEventListener("pointercancel", endGrab);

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
  const commentDesk = mountComments(commentMount, {
    projectId: () => project,
    allowDesign: false,
    canvas: () => renderer.domElement,
    partChoices: () => parts.map((p) => ({ id: String(p.id), name: p.name })),
    parts: () => [],
    pickPoint: true,
    setPinMode: (on) => {
      pinMode = Boolean(on);
      stage.classList.toggle("pin-mode", pinMode);
      if (pinMode && testSession) stopTest();
    },
    setPins: (pins) => pinLayer.set(pins || []),
    onPickPoint: (cb) => { pinPick = cb; },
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
    if (testSession) {
      const note = testSession.step(clock.getDelta());
      const readout = document.getElementById("flex-readout");
      if (readout && typeof note === "string") readout.textContent = note;
      if (!flexModel && !fidget) syncMoveReadouts();
      if (fidget) {
        const s = fidget.stats();
        const hint = document.getElementById("test-hint");
        if (hint) hint.textContent = `Hub ${s.hub.toFixed(0)} mm up · arms reach ${s.reach.toFixed(0)} mm. Drag the hub or one arm. The speed you put in stays until the other parts take it.`;
      }
    }
    controls.update();
    renderer.render(scene, camera);
  };
  loop();

  window.modelDeskViewer = {
    fidget: () => fidget?.stats() || null,
    armPoint() {
      const arm = fidget?.meshes?.find((m) => m.userData.kind === "arm");
      if (!arm) return null;
      const c = arm.userData.tip.clone().applyQuaternion(arm.quaternion).add(arm.position);
      c.project(camera);
      const r = renderer.domElement.getBoundingClientRect();
      return {
        x: (c.x * 0.5 + 0.5) * r.width + r.left,
        y: (-c.y * 0.5 + 0.5) * r.height + r.top,
      };
    },
    hubPoint(dy = 0) {
      const hub = fidget?.meshes?.[0];
      if (!hub) return null;
      const c = hub.position.clone();
      c.y += dy;
      c.project(camera);
      const r = renderer.domElement.getBoundingClientRect();
      return {
        x: (c.x * 0.5 + 0.5) * r.width + r.left,
        y: (-c.y * 0.5 + 0.5) * r.height + r.top,
      };
    },
    pose: () => man.parts.map((p) => {
      const mesh = meshes.get(p.id);
      return mesh ? { id: p.id, x: mesh.position.x, y: mesh.position.y, z: mesh.position.z } : null;
    }),
    clientPoint(id, along = 0) {
      const mesh = meshes.get(id);
      if (!mesh) return null;
      const part = man.parts.find((p) => p.id === id);
      const box = new THREE.Box3().setFromObject(mesh);
      const c = box.getCenter(new THREE.Vector3());
      if (part?.move) {
        const axis = new THREE.Vector3(...part.move.axis);
        const size = box.getSize(new THREE.Vector3());
        const half = Math.abs(axis.x) * size.x / 2 + Math.abs(axis.y) * size.y / 2 + Math.abs(axis.z) * size.z / 2;
        c.addScaledVector(axis, half * 0.92 + along);
      }
      c.project(camera);
      const r = renderer.domElement.getBoundingClientRect();
      return {
        x: (c.x * 0.5 + 0.5) * r.width + r.left,
        y: (-c.y * 0.5 + 0.5) * r.height + r.top,
      };
    },
  };

  return {
    destroy() {
      stopComments();
      commentDesk?.destroy?.();
      pinLayer?.dispose();
      delete window.modelDeskViewer;
      if (testSession && !flexModel) testSession.free();
      if (flexModel) flexModel.free();
      testSession = null;
      cancelAnimationFrame(frame);
      removeEventListener("resize", onResize);
      controls.dispose();
      renderer.dispose();
    },
  };
}

function makerCredit(man, imported) {
  if (man.origin !== "makerworld" && !man.makerworld) return "";
  const credit = man.makerworld || {};
  const link = /^https:\/\/(?:www\.)?makerworld\.com\//i.test(credit.url || "")
    ? `<p><a href="${escapeAttr(credit.url)}" target="_blank" rel="noopener noreferrer">Original on MakerWorld</a></p>`
    : "";
  const download = credit.download ? `<p class="hint">${escapeHtml(credit.download)}</p>` : "";
  return `<div class="credit-block">
    <p class="credit"><span class="tag">MakerWorld</span> By ${escapeHtml(credit.author || "the maker")} · ${escapeHtml(credit.license || "see the model page")}</p>
    <p class="hint">Personal use. Keep the author and license with this model.</p>
    ${filesSourceMarkup(imported)}
    ${link}
    ${download}
  </div>`;
}

function escapeHtml(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function escapeAttr(s) {
  return escapeHtml(s).replace(/"/g, "&quot;");
}
