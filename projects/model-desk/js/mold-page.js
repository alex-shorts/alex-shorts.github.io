/** Kid-friendly silicone mold-box page. Runs fully in the browser. */

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { BED, cadEngine, encode3MF, encodePartSTL, encodeSTL, initEngine, parseSTL } from "./geom.js?v=13";
import { DEFAULTS, fmtGrams, layoutPartsOnBed, makeMoldBox } from "./mold-box.js?v=13";
import { downloadBlob, safeName } from "./store.js?v=10";

const SAMPLE_PARTS = [
  {
    id: "print-box",
    name: "Print Features · Box",
    file: "print-features-demo/stl/box v1.stl",
  },
  {
    id: "basketball",
    name: "Basketball Earrings · Balls",
    file: "basketball-earrings/stl/orange balls v1.stl",
  },
  {
    id: "crayon",
    name: "Crayon Case · Closed",
    file: "crayon-case/stl/closed case v1.stl",
  },
  {
    id: "airless",
    name: "Airless Basketball",
    file: "spherical-airless-basketball/stl/airless basketball v1 v4.stl",
  },
];

function escapeHtml(value) {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function escapeAttr(value) {
  return escapeHtml(value).replace(/"/g, "&quot;");
}

export async function showMoldPage(app) {
  document.body.dataset.view = "mold";
  document.title = "Mold box — Model Desk";
  app.innerHTML = `<p class="page">Warming up the mold desk…</p>`;
  await initEngine();

  let sourceName = "";
  let sourceMesh = null;
  let result = null;
  let busy = false;

  app.innerHTML = `
    <div class="mold-desk">
      <aside class="panel mold-controls">
        <h2>Silicone mold box</h2>
        <p class="hint">Pick a desk part or drop your own STL. In about a second you get a base, contour walls, and clips — no login, no server.</p>

        <label class="mold-field">Desk part
          <select id="mold-sample">
            <option value="">Choose one…</option>
            ${SAMPLE_PARTS.map((p) => `<option value="${escapeAttr(p.file)}">${escapeHtml(p.name)}</option>`).join("")}
          </select>
        </label>

        <div class="mold-drop" id="mold-drop" tabindex="0" role="button" aria-label="Drop an STL file here">
          <strong>Drop an STL here</strong>
          <span>or tap to choose a file</span>
          <input id="mold-file" type="file" accept=".stl,model/stl" hidden>
        </div>
        <p class="hint" id="mold-source">No model yet.</p>

        <label class="mold-field">Silicone gap
          <span class="mold-slider">
            <input id="opt-gap" type="range" min="2" max="12" step="0.5" value="${DEFAULTS.siliconeGap}">
            <output id="opt-gap-out">${DEFAULTS.siliconeGap} mm</output>
          </span>
          <span class="field-help">How thick the silicone is around the model.</span>
        </label>

        <label class="mold-field">Wall thickness
          <span class="mold-slider">
            <input id="opt-wall" type="range" min="1.2" max="3.2" step="0.2" value="${DEFAULTS.wallThickness}">
            <output id="opt-wall-out">${DEFAULTS.wallThickness} mm</output>
          </span>
          <span class="field-help">How thick the printed plastic walls are.</span>
        </label>

        <label class="mold-field">Top margin
          <span class="mold-slider">
            <input id="opt-top" type="range" min="2" max="20" step="1" value="${DEFAULTS.topMargin}">
            <output id="opt-top-out">${DEFAULTS.topMargin} mm</output>
          </span>
          <span class="field-help">Extra wall height above the model.</span>
        </label>

        <label class="mold-field">Wall pieces
          <span class="mold-pieces" id="opt-pieces">
            ${[2, 3, 4].map((n) => `<button type="button" data-pieces="${n}" class="${n === DEFAULTS.pieces ? "on" : ""}">${n}</button>`).join("")}
          </span>
          <span class="field-help">How many wall sections clip together.</span>
        </label>

        <label class="mold-field">Silicone density
          <span class="mold-slider">
            <input id="opt-density" type="range" min="0.8" max="1.4" step="0.05" value="${DEFAULTS.density}">
            <output id="opt-density-out">${DEFAULTS.density} g/cm³</output>
          </span>
          <span class="field-help">Default 1.1 for platinum silicone. This is an estimate.</span>
        </label>

        <div class="actions mold-actions">
          <button type="button" id="mold-make" class="primary" disabled>Make mold box</button>
        </div>
        <p class="status" id="mold-status" role="status"></p>
        <div id="mold-warn" class="preview-warning" hidden></div>

        <div class="mold-estimate" id="mold-estimate" hidden>
          <h3>Silicone needed</h3>
          <p class="mold-grams"><strong id="est-grams">—</strong> <span>grams (estimate)</span></p>
          <p class="hint" id="est-detail"></p>
          <p class="mold-compare" id="est-compare"></p>
        </div>

        <h2 style="margin-top:1rem">Download</h2>
        <div class="actions" id="mold-downloads">
          <p class="hint">Make a mold box first.</p>
        </div>
      </aside>

      <div class="stage mold-stage" id="mold-stage">
        <div class="bed-tag">X2D bed · 256 × 256 mm</div>
        <div class="floater" id="mold-live">Drop a model to start</div>
      </div>
    </div>`;

  const stage = document.getElementById("mold-stage");
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0xf4efe6);
  stage.insertBefore(renderer.domElement, stage.firstChild);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.5, 5000);
  camera.up.set(0, 0, 1);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0, 20);
  camera.position.set(160, -140, 120);
  controls.update();

  scene.add(new THREE.HemisphereLight(0xfff8ef, 0xcbb892, 1.2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.35);
  sun.position.set(90, -160, 220);
  scene.add(sun);

  const bed = new THREE.Mesh(
    new THREE.PlaneGeometry(BED.x, BED.y),
    new THREE.MeshStandardMaterial({ color: 0xe4cfaa, roughness: 1 })
  );
  bed.position.set(0, 0, -0.25);
  scene.add(bed);

  const group = new THREE.Group();
  scene.add(group);

  let pieces = DEFAULTS.pieces;
  let raf = 0;

  function resize() {
    const w = stage.clientWidth || 640;
    const h = stage.clientHeight || 480;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(stage);
  resize();

  function tick() {
    raf = requestAnimationFrame(tick);
    controls.update();
    renderer.render(scene, camera);
  }
  tick();

  function setStatus(msg) {
    document.getElementById("mold-status").textContent = msg || "";
  }

  function bindSlider(id, outId, suffix, digits = 1) {
    const input = document.getElementById(id);
    const out = document.getElementById(outId);
    const paint = () => {
      const n = Number(input.value);
      out.textContent = `${n.toFixed(digits)}${suffix}`;
    };
    input.addEventListener("input", paint);
    paint();
    return () => Number(input.value);
  }

  const readGap = bindSlider("opt-gap", "opt-gap-out", " mm", 1);
  const readWall = bindSlider("opt-wall", "opt-wall-out", " mm", 1);
  const readTop = bindSlider("opt-top", "opt-top-out", " mm", 0);
  const readDensity = bindSlider("opt-density", "opt-density-out", " g/cm³", 2);

  document.getElementById("opt-pieces").onclick = (e) => {
    const btn = e.target.closest("[data-pieces]");
    if (!btn) return;
    pieces = Number(btn.dataset.pieces);
    document.querySelectorAll("#opt-pieces button").forEach((b) => b.classList.toggle("on", b === btn));
  };

  function clearGroup() {
    while (group.children.length) {
      const child = group.children.pop();
      child.geometry?.dispose?.();
      child.material?.dispose?.();
      group.remove(child);
    }
  }

  function addMesh(positions, indices, color, opacity = 1) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setIndex(new THREE.BufferAttribute(indices, 1));
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      color,
      metalness: 0.05,
      roughness: 0.55,
      transparent: opacity < 1,
      opacity,
    });
    const mesh = new THREE.Mesh(geo, mat);
    group.add(mesh);
    return mesh;
  }

  function fitView() {
    const box = new THREE.Box3().setFromObject(group);
    if (box.isEmpty()) return;
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    controls.target.copy(center);
    const span = Math.max(size.x, size.y, size.z, 40);
    camera.position.set(center.x + span * 1.2, center.y - span * 1.1, center.z + span * 0.9);
    controls.update();
  }

  function showSource() {
    clearGroup();
    if (!sourceMesh) return;
    addMesh(sourceMesh.positions, sourceMesh.indices, "#6d5e50", 0.95);
    document.getElementById("mold-live").textContent = sourceName || "Model";
    fitView();
  }

  function showResult() {
    clearGroup();
    if (!result) return;
    // Ghost model
    addMesh(result.model.positions, result.model.indices, "#6d5e50", 0.35);
    for (const part of result.parts) {
      addMesh(part.positions, part.indices, part.color || "#2f6fbf", 0.92);
    }
    document.getElementById("mold-live").textContent =
      `${result.parts.length} parts · ${fmtGrams(result.estimate.siliconeGrams)} g silicone (est.)`;
    fitView();
  }

  async function loadBuffer(buffer, name) {
    const parsed = parseSTL(buffer);
    sourceName = name.replace(/\.stl$/i, "");
    sourceMesh = {
      positions: parsed.positions,
      indices: parsed.indices,
      size: parsed.size,
    };
    result = null;
    document.getElementById("mold-source").textContent = `Model: ${sourceName}`;
    document.getElementById("mold-make").disabled = false;
    document.getElementById("mold-estimate").hidden = true;
    document.getElementById("mold-warn").hidden = true;
    document.getElementById("mold-downloads").innerHTML = `<p class="hint">Make a mold box first.</p>`;
    showSource();
    setStatus("Ready. Tap Make mold box.");
  }

  async function loadUrl(url, name) {
    setStatus("Loading model…");
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Could not load ${name}`);
    await loadBuffer(await res.arrayBuffer(), name);
  }

  function optionsFromUi() {
    return {
      siliconeGap: readGap(),
      wallThickness: readWall(),
      topMargin: readTop(),
      pieces,
      density: readDensity(),
    };
  }

  function renderEstimate(est) {
    const box = document.getElementById("mold-estimate");
    box.hidden = false;
    document.getElementById("est-grams").textContent = fmtGrams(est.siliconeGrams);
    document.getElementById("est-detail").textContent =
      `Cavity minus model, × ${est.density} g/cm³. Contour walls · ${fmtGrams(est.siliconeMm3 / 1000)} cm³.`;
    document.getElementById("est-compare").innerHTML =
      `A plain rectangular box would need about <strong>${escapeHtml(fmtGrams(est.rectangularGrams))} g</strong>. ` +
      `You save about <strong>${escapeHtml(fmtGrams(est.savedGrams))} g</strong> with contour walls.`;
  }

  function renderDownloads() {
    if (!result) return;
    const host = document.getElementById("mold-downloads");
    const buttons = result.parts.map((part, i) =>
      `<button type="button" data-stl="${i}">STL · ${escapeHtml(part.name)}</button>`
    ).join("");
    host.innerHTML = `
      ${buttons}
      <button type="button" class="primary" id="dl-all-stl">STL · All parts (zip)</button>
      <button type="button" class="primary" id="dl-3mf">3MF · X2D plate</button>
    `;
    host.querySelectorAll("[data-stl]").forEach((btn) => {
      btn.onclick = () => {
        const part = result.parts[Number(btn.dataset.stl)];
        const buf = encodeSTL(part.positions, part.indices);
        downloadBlob(buf, `${safeName(part.name)}.stl`, "model/stl");
      };
    });
    document.getElementById("dl-all-stl").onclick = () => {
      const pack = encodePartSTL(result.parts, safeName(sourceName || "mold"));
      downloadBlob(pack.data, pack.filename, pack.type);
    };
    document.getElementById("dl-3mf").onclick = () => {
      const laid = layoutPartsOnBed(result.parts, BED.x, 5);
      const buf = encode3MF(laid, `${sourceName || "mold"} mold box`);
      downloadBlob(buf, `${safeName(sourceName || "mold")}-mold-plate.3mf`, "model/3mf");
    };
  }

  async function makeBox() {
    if (!sourceMesh || busy) return;
    busy = true;
    document.getElementById("mold-make").disabled = true;
    setStatus("Building mold box…");
    const t0 = performance.now();
    try {
      // Yield so the status paints.
      await new Promise((r) => setTimeout(r, 20));
      result = makeMoldBox(cadEngine(), sourceMesh.positions, sourceMesh.indices, optionsFromUi());
      const ms = Math.round(performance.now() - t0);
      showResult();
      renderEstimate(result.estimate);
      renderDownloads();
      const warn = document.getElementById("mold-warn");
      if (result.warnings.length) {
        warn.hidden = false;
        warn.textContent = result.warnings.join(" ");
      } else {
        warn.hidden = true;
      }
      setStatus(`Done in ${ms} ms. ${result.parts.length} printable parts.`);
    } catch (err) {
      console.error(err);
      setStatus(`Could not build that mold: ${String(err.message || err)}`);
    } finally {
      busy = false;
      document.getElementById("mold-make").disabled = !sourceMesh;
    }
  }

  document.getElementById("mold-make").onclick = makeBox;

  document.getElementById("mold-sample").onchange = async (e) => {
    const file = e.target.value;
    if (!file) return;
    try {
      await loadUrl(file, file.split("/").pop());
    } catch (err) {
      setStatus(String(err.message || err));
    }
  };

  const drop = document.getElementById("mold-drop");
  const fileInput = document.getElementById("mold-file");
  drop.onclick = () => fileInput.click();
  drop.onkeydown = (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      fileInput.click();
    }
  };
  fileInput.onchange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await loadBuffer(await file.arrayBuffer(), file.name);
    } catch (err) {
      setStatus(String(err.message || err));
    }
  };
  ["dragenter", "dragover"].forEach((ev) => {
    drop.addEventListener(ev, (e) => {
      e.preventDefault();
      drop.classList.add("drag");
    });
  });
  ["dragleave", "drop"].forEach((ev) => {
    drop.addEventListener(ev, (e) => {
      e.preventDefault();
      drop.classList.remove("drag");
    });
  });
  drop.addEventListener("drop", async (e) => {
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    try {
      await loadBuffer(await file.arrayBuffer(), file.name);
    } catch (err) {
      setStatus(String(err.message || err));
    }
  });

  return {
    destroy() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.dispose();
      document.body.dataset.view = "";
    },
    /** Test hook */
    async _loadUrl(url, name) {
      await loadUrl(url, name);
    },
    async _make() {
      await makeBox();
      return result;
    },
    _renderer: renderer,
    _stage: stage,
  };
}
