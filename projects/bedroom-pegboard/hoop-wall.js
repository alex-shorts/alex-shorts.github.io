import * as THREE from "three";

// Two-hoop peg wall. Every number is from the design spec, in inches.
export const HOOP = {
  panelW: 36,
  panelH: 84,
  panelT: 0.75,
  gap: 6,
  overallW: 78,
  standoff: 1.5,
  standoffW: 1.5,
  grid: 2,
  rimZ: 74,
  rimInner: 10,
  backW: 12,
  backH: 16,
  deskW: 34,
  deskD: 20,
  deskT: 0.75,
  deskHinge: 28,
  deskFoldH: 22,
  scoreW: 5.6,
  scoreH: 26,
  scoreTop: 70,
  bottom: 4,
};

export function defaultHoopState() {
  return {
    wall: "west",
    along: 64,
    bottom: HOOP.bottom,
    night: false,
    leftHoop: true,
    rightHoop: true,
    scoreboard: true,
    books: true,
    mid: true,
    hooks: true,
    low: true,
    ballCradle: true,
    rightShelf: false,
    rightHook: false,
    leftDesk: "off",
    rightDesk: "open",
  };
}

export function defaultShelves() {
  return [];
}

const birch = () =>
  new THREE.MeshStandardMaterial({ color: 0xe6d3b0, roughness: 0.72, metalness: 0.02 });
const birchEdge = () =>
  new THREE.MeshStandardMaterial({ color: 0xc4a574, roughness: 0.7, metalness: 0.02 });
const steel = () =>
  new THREE.MeshStandardMaterial({ color: 0xb7c0c6, roughness: 0.28, metalness: 0.72 });
const dark = () =>
  new THREE.MeshStandardMaterial({ color: 0x3a2a22, roughness: 0.55, metalness: 0.08 });
const netMat = () =>
  new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.8, metalness: 0, transparent: true, opacity: 0.85 });
const ballMat = () =>
  new THREE.MeshStandardMaterial({ color: 0xd4782a, roughness: 0.62, metalness: 0.02 });
const binMat = () =>
  new THREE.MeshStandardMaterial({ color: 0xd9c4a0, roughness: 0.7, metalness: 0.02 });

export function buildHoopWall(state, shelves) {
  const group = new THREE.Group();
  group.name = "hoop-wall";
  group.userData.kind = "hoop-wall";
  group.userData.id = "hoop-wall";

  const night = !!state.night;
  const leftMap = makePanelTexture("left", state, night);
  const rightMap = makePanelTexture("right", state, night);

  addStandoffs(group, 0);
  addStandoffs(group, HOOP.panelW + HOOP.gap);

  addPanel(group, 0, leftMap, night, "left");
  addPanel(group, HOOP.panelW + HOOP.gap, rightMap, night, "right");

  addLedBands(group, 0, night);
  addLedBands(group, HOOP.panelW + HOOP.gap, night);

  if (state.leftHoop) addHoop(group, HOOP.panelW / 2, "amber", night);
  if (state.rightHoop) addHoop(group, HOOP.panelW + HOOP.gap + HOOP.panelW / 2, "white", night);

  if (state.scoreboard) addScoreboard(group, night);

  addDesk(group, 0, state.leftDesk, night);
  addDesk(group, HOOP.panelW + HOOP.gap, state.rightDesk, night);

  if (state.books) addShelfMesh(group, 0, 8, 52, 20, 7, night);
  if (state.mid) addMidShelf(group, night);
  if (state.hooks) addHooks(group, 0, 10, 40, 3);
  if (state.low) addShelfMesh(group, 0, 10, 16, 16, 6, night);
  if (state.ballCradle) addBallCradle(group);
  if (state.rightShelf) addShelfMesh(group, HOOP.panelW + HOOP.gap, 8, 50, 20, 7, night);
  if (state.rightHook) addHooks(group, HOOP.panelW + HOOP.gap, 16, 42, 1);

  for (const shelf of shelves || []) {
    if (shelf.host !== "left" && shelf.host !== "right") continue;
    const x0 = shelf.host === "left" ? 0 : HOOP.panelW + HOOP.gap;
    addShelfMesh(group, x0, shelf.along, shelf.height, shelf.width, shelf.depth || 7, night, shelf.id);
  }

  if (night) addNightLights(group);
  return group;
}

export function buildExtraPegboard(panel, shelves, night) {
  const group = new THREE.Group();
  group.name = panel.id;
  group.userData.kind = "extra-peg";
  group.userData.id = panel.id;
  const map = makeExtraTexture(panel, night);
  const mat = new THREE.MeshStandardMaterial({
    map,
    roughness: 0.74,
    metalness: 0.02,
    emissive: night ? 0xffb15a : 0x000000,
    emissiveMap: night ? map : null,
    emissiveIntensity: night ? 0.55 : 0,
  });
  const mesh = box(group, 0, -HOOP.standoff - HOOP.panelT, 0, panel.width, -HOOP.standoff, panel.height, mat);
  mesh.userData.kind = "extra-peg";
  mesh.userData.id = panel.id;
  const frame = birchEdge();
  box(group, -0.4, -HOOP.standoff - HOOP.panelT - 0.1, -0.4, panel.width + 0.4, -HOOP.standoff + 0.05, 0, frame);
  box(group, -0.4, -HOOP.standoff - HOOP.panelT - 0.1, panel.height, panel.width + 0.4, -HOOP.standoff + 0.05, panel.height + 0.4, frame);
  for (const shelf of shelves || []) {
    if (shelf.host !== panel.id) continue;
    addShelfMesh(group, 0, shelf.along, shelf.height, shelf.width, shelf.depth || 7, night, shelf.id);
  }
  return group;
}

export function placeWallGroup(group, wall, along, bottom, span) {
  const right = new THREE.Vector3(wall.right[0], wall.right[1], 0);
  const toward = new THREE.Vector3(-wall.inward[0], -wall.inward[1], 0);
  const up = new THREE.Vector3(0, 0, 1);
  const basis = new THREE.Matrix4().makeBasis(right, toward, up);
  group.quaternion.setFromRotationMatrix(basis);
  const left = wallPoint(wall, along);
  group.position.set(left.x, left.y, bottom);
  group.userData.span = span;
}

export function wallPoint(wall, along) {
  const fromLeft = wall.alongFromLeft ? along : wall.length - along;
  return {
    x: wall.origin[0] + wall.along[0] * fromLeft,
    y: wall.origin[1] + wall.along[1] * fromLeft,
  };
}

export function alongFromHit(wall, hit, span) {
  const originAlong =
    (hit.x - wall.origin[0]) * wall.along[0] + (hit.y - wall.origin[1]) * wall.along[1];
  const leftAlong = wall.alongFromLeft ? originAlong : wall.length - originAlong;
  return leftAlong - span / 2;
}

function addPanel(group, x0, map, night, side) {
  const mat = new THREE.MeshStandardMaterial({
    map,
    roughness: 0.74,
    metalness: 0.02,
    emissive: night ? (side === "left" ? 0xffb15a : 0xffc27a) : 0x000000,
    emissiveMap: night ? map : null,
    emissiveIntensity: night ? 0.7 : 0,
  });
  const mesh = box(
    group,
    x0,
    -HOOP.standoff - HOOP.panelT,
    0,
    x0 + HOOP.panelW,
    -HOOP.standoff,
    HOOP.panelH,
    mat
  );
  mesh.userData.kind = "hoop-wall";
  mesh.userData.id = "hoop-wall";
  mesh.userData.panel = side;
}

function addStandoffs(group, x0) {
  const mat = birchEdge();
  const xs = [x0 + 1.2, x0 + HOOP.panelW / 2 - 0.75, x0 + HOOP.panelW - 2.7];
  for (const x of xs) {
    box(group, x, -HOOP.standoff, 0.5, x + HOOP.standoffW, 0, HOOP.panelH - 0.5, mat);
  }
}

function addLedBands(group, x0, night) {
  const bands = night ? [10] : [10, 40, 70];
  for (const z of bands) {
    const mat = new THREE.MeshStandardMaterial({
      color: night ? 0xffb15a : 0xf0d2a0,
      emissive: night ? 0xff9a3c : 0x000000,
      emissiveIntensity: night ? 1.4 : 0,
      roughness: 0.4,
    });
    box(group, x0 + 2, -0.35, z, x0 + HOOP.panelW - 2, -0.08, z + 0.35, mat);
  }
}

function addHoop(group, cx, tone, night) {
  const backZ = HOOP.rimZ - HOOP.bottom;
  const amber = tone === "amber";
  const glow = amber ? 0xff9a3c : 0xd7ecff;
  const halo = new THREE.MeshStandardMaterial({
    color: glow,
    emissive: glow,
    emissiveIntensity: night ? 1.8 : 0.85,
    roughness: 0.35,
  });
  box(
    group,
    cx - HOOP.backW / 2 - 0.6,
    -HOOP.standoff - 0.15,
    backZ - HOOP.backH / 2 - 0.6,
    cx + HOOP.backW / 2 + 0.6,
    -HOOP.standoff + 0.05,
    backZ + HOOP.backH / 2 + 0.6,
    halo
  );
  const back = birch();
  box(
    group,
    cx - HOOP.backW / 2,
    -HOOP.standoff - HOOP.panelT - 0.45,
    backZ - HOOP.backH / 2,
    cx + HOOP.backW / 2,
    -HOOP.standoff - HOOP.panelT,
    backZ + HOOP.backH / 2,
    back
  );

  const rim = new THREE.Mesh(new THREE.TorusGeometry(HOOP.rimInner / 2 + 0.35, 0.55, 12, 32), steel());
  rim.position.set(cx, -HOOP.standoff - HOOP.panelT - 6.2, backZ);
  rim.castShadow = true;
  group.add(rim);

  const cover = new THREE.Mesh(
    new THREE.TorusGeometry(HOOP.rimInner / 2 + 0.35, 0.55, 8, 28),
    new THREE.MeshStandardMaterial({ color: amber ? 0xe07a1a : 0xdfe7ee, roughness: 0.45, metalness: 0.15 })
  );
  cover.position.copy(rim.position);
  group.add(cover);

  const net = new THREE.Mesh(new THREE.CylinderGeometry(HOOP.rimInner / 2 - 0.2, 2.1, 7.5, 16, 1, true), netMat());
  net.rotation.x = Math.PI / 2;
  net.position.set(cx, rim.position.y, backZ - 4.2);
  group.add(net);

  const flap = new THREE.MeshStandardMaterial({ color: 0xf3efe6, roughness: 0.5, metalness: 0.05 });
  box(group, cx - 1.1, rim.position.y - 0.4, backZ - 8.4, cx + 1.1, rim.position.y + 0.5, backZ - 6.6, flap);
  box(group, cx - 0.7, rim.position.y + 0.4, backZ - 7.6, cx + 0.7, rim.position.y + 1.3, backZ - 6.9, dark());
}

function addScoreboard(group, night) {
  const x0 = HOOP.panelW + (HOOP.gap - HOOP.scoreW) / 2;
  const z1 = HOOP.scoreTop - HOOP.bottom;
  const z0 = z1 - HOOP.scoreH;
  const wood = new THREE.MeshStandardMaterial({ color: 0x5a3b28, roughness: 0.62, metalness: 0.04 });
  box(group, x0, -HOOP.standoff - 1.3, z0, x0 + HOOP.scoreW, -0.2, z1, wood);

  const face = makeScoreTexture(night);
  const faceMat = new THREE.MeshStandardMaterial({
    map: face,
    roughness: 0.45,
    metalness: 0.05,
    emissive: night ? 0xffffff : 0x222222,
    emissiveMap: face,
    emissiveIntensity: night ? 0.9 : 0.35,
  });
  const faceMesh = new THREE.Mesh(new THREE.PlaneGeometry(HOOP.scoreW - 0.4, HOOP.scoreH - 0.5), faceMat);
  faceMesh.position.set(x0 + HOOP.scoreW / 2, -HOOP.standoff - 1.32, (z0 + z1) / 2);
  faceMesh.rotation.x = Math.PI / 2;
  group.add(faceMesh);

  const speaker = dark();
  box(group, x0 + 1.3, -HOOP.standoff - 1.1, z0 - 2.2, x0 + HOOP.scoreW - 1.3, -0.4, z0 - 0.3, speaker);
}

function addDesk(group, panelX, mode, night) {
  if (!mode || mode === "off") return;
  const x0 = panelX + (HOOP.panelW - HOOP.deskW) / 2;
  const hinge = HOOP.deskHinge - HOOP.bottom;
  const wood = birch();
  const ledger = birchEdge();
  box(group, x0, -HOOP.standoff - HOOP.panelT - 0.7, hinge - 1.2, x0 + HOOP.deskW, -HOOP.standoff - HOOP.panelT, hinge + 1.4, ledger);

  if (mode === "closed") {
    box(
      group,
      x0,
      -HOOP.standoff - HOOP.panelT - HOOP.deskT,
      hinge,
      x0 + HOOP.deskW,
      -HOOP.standoff - HOOP.panelT,
      hinge + HOOP.deskFoldH,
      wood
    );
    const knob = dark();
    box(group, panelX + HOOP.panelW / 2 - 0.6, -HOOP.standoff - HOOP.panelT - HOOP.deskT - 0.4, hinge + 12, panelX + HOOP.panelW / 2 + 0.6, -HOOP.standoff - HOOP.panelT - HOOP.deskT, hinge + 13.2, knob);
    return;
  }

  box(
    group,
    x0,
    -HOOP.standoff - HOOP.panelT - HOOP.deskD,
    hinge,
    x0 + HOOP.deskW,
    -HOOP.standoff - HOOP.panelT,
    hinge + HOOP.deskT,
    wood
  );
  const bracket = steel();
  box(group, x0 + 2, -HOOP.standoff - HOOP.panelT - 14, hinge - 8, x0 + 2.6, -HOOP.standoff - HOOP.panelT, hinge, bracket);
  box(group, x0 + HOOP.deskW - 2.6, -HOOP.standoff - HOOP.panelT - 14, hinge - 8, x0 + HOOP.deskW - 2, -HOOP.standoff - HOOP.panelT, hinge, bracket);
  if (night) {
    const lip = new THREE.MeshStandardMaterial({ color: 0xe6d3b0, roughness: 0.7, emissive: 0x3a2a18, emissiveIntensity: 0.15 });
    box(group, x0, -HOOP.standoff - HOOP.panelT - HOOP.deskD, hinge + HOOP.deskT, x0 + HOOP.deskW, -HOOP.standoff - HOOP.panelT - HOOP.deskD + 0.4, hinge + HOOP.deskT + 0.3, lip);
  }
}

function addShelfMesh(group, panelX, along, height, width, depth, night, shelfId) {
  const x0 = panelX + along;
  const z = height - HOOP.bottom;
  const wood = birch();
  const mesh = box(group, x0, -HOOP.standoff - HOOP.panelT - depth, z, x0 + width, -HOOP.standoff - HOOP.panelT, z + 0.7, wood);
  box(group, x0, -HOOP.standoff - HOOP.panelT - 0.8, z - 2.2, x0 + 0.7, -HOOP.standoff - HOOP.panelT, z, birchEdge());
  box(group, x0 + width - 0.7, -HOOP.standoff - HOOP.panelT - 0.8, z - 2.2, x0 + width, -HOOP.standoff - HOOP.panelT, z, birchEdge());
  if (shelfId) {
    mesh.userData.kind = "shelf";
    mesh.userData.id = shelfId;
  }
  if (night) mesh.material = wood;
  return mesh;
}

function addMidShelf(group, night) {
  addShelfMesh(group, 0, 7, 42, 22, 7, night);
  box(group, 9, -HOOP.standoff - HOOP.panelT - 6.2, 42.7 - HOOP.bottom, 16, -HOOP.standoff - HOOP.panelT - 1.2, 47.2 - HOOP.bottom, binMat());
  const ball = new THREE.Mesh(new THREE.SphereGeometry(2.5, 18, 14), ballMat());
  ball.position.set(22, -HOOP.standoff - HOOP.panelT - 4.2, 45.4 - HOOP.bottom);
  ball.castShadow = true;
  group.add(ball);
}

function addHooks(group, panelX, along, height, count) {
  const z = height - HOOP.bottom;
  const mat = steel();
  for (let i = 0; i < count; i++) {
    const x = panelX + along + i * 4;
    box(group, x, -HOOP.standoff - HOOP.panelT - 0.4, z, x + 0.45, -HOOP.standoff - HOOP.panelT, z + 1.6, mat);
    box(group, x, -HOOP.standoff - HOOP.panelT - 2.2, z, x + 0.45, -HOOP.standoff - HOOP.panelT, z + 0.4, mat);
  }
}

function addBallCradle(group) {
  const z = 34 - HOOP.bottom;
  const wood = birchEdge();
  box(group, 24, -HOOP.standoff - HOOP.panelT - 5.5, z, 34, -HOOP.standoff - HOOP.panelT, z + 0.6, wood);
  box(group, 24, -HOOP.standoff - HOOP.panelT - 5.5, z, 24.6, -HOOP.standoff - HOOP.panelT - 4.6, z + 3.2, wood);
  box(group, 33.4, -HOOP.standoff - HOOP.panelT - 5.5, z, 34, -HOOP.standoff - HOOP.panelT - 4.6, z + 3.2, wood);
  for (const x of [27.2, 31.2]) {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(2.5, 18, 14), ballMat());
    ball.position.set(x, -HOOP.standoff - HOOP.panelT - 3.2, z + 2.6);
    ball.castShadow = true;
    group.add(ball);
  }
}

function addNightLights(group) {
  const warm = new THREE.PointLight(0xffb15a, 18, 70, 1.6);
  warm.position.set(HOOP.panelW / 2, -1.2, 12);
  group.add(warm);
  const warm2 = new THREE.PointLight(0xffc27a, 14, 70, 1.6);
  warm2.position.set(HOOP.panelW + HOOP.gap + HOOP.panelW / 2, -1.2, 12);
  group.add(warm2);
}

function makePanelTexture(side, state, night) {
  const px = 8;
  const c = document.createElement("canvas");
  c.width = HOOP.panelW * px;
  c.height = HOOP.panelH * px;
  const g = c.getContext("2d");
  g.fillStyle = night ? "#8d6840" : "#e7d3b0";
  g.fillRect(0, 0, c.width, c.height);
  const pads = solidPads(side, state);
  g.fillStyle = night ? "#3a2414" : "#6a4e32";
  for (let z = 2; z < HOOP.panelH - 1; z += HOOP.grid) {
    for (let x = 2; x < HOOP.panelW - 1; x += HOOP.grid) {
      if (pads.some((p) => x >= p.x && x <= p.x + p.w && z >= p.z && z <= p.z + p.h)) continue;
      const cy = c.height - z * px;
      g.beginPath();
      g.arc(x * px, cy, night ? 1.5 : 1.7, 0, Math.PI * 2);
      g.fill();
      if (night) {
        g.fillStyle = "#ffd7a0";
        g.beginPath();
        g.arc(x * px, cy, 0.7, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "#3a2414";
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function solidPads(side, state) {
  const pads = [];
  const hoopOn = side === "left" ? state.leftHoop : state.rightHoop;
  if (hoopOn) {
    pads.push({
      x: HOOP.panelW / 2 - HOOP.backW / 2 - 1,
      z: HOOP.rimZ - HOOP.bottom - HOOP.backH / 2 - 1,
      w: HOOP.backW + 2,
      h: HOOP.backH + 2,
    });
  }
  const desk = side === "left" ? state.leftDesk : state.rightDesk;
  if (desk && desk !== "off") {
    pads.push({
      x: (HOOP.panelW - HOOP.deskW) / 2,
      z: HOOP.deskHinge - HOOP.bottom - 2,
      w: HOOP.deskW,
      h: 4,
    });
  }
  return pads;
}

function makeExtraTexture(panel, night) {
  const px = 8;
  const c = document.createElement("canvas");
  c.width = Math.max(32, Math.round(panel.width * px));
  c.height = Math.max(32, Math.round(panel.height * px));
  const g = c.getContext("2d");
  g.fillStyle = night ? "#8d6840" : "#e7d3b0";
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = night ? "#ffd7a0" : "#6a4e32";
  for (let z = 2; z < panel.height - 1; z += HOOP.grid) {
    for (let x = 2; x < panel.width - 1; x += HOOP.grid) {
      g.beginPath();
      g.arc(x * px, c.height - z * px, 1.6, 0, Math.PI * 2);
      g.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeScoreTexture(night) {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 512;
  const g = c.getContext("2d");
  g.fillStyle = "#2a1c14";
  g.fillRect(0, 0, 128, 512);
  g.font = "700 64px ui-monospace, monospace";
  g.textAlign = "center";
  g.fillStyle = night ? "#ffb347" : "#e7a15a";
  g.fillText("08", 64, 120);
  g.fillStyle = night ? "#d6e4ee" : "#c5d5e2";
  g.fillText("05", 64, 230);
  g.fillStyle = "#e7d3b0";
  for (const x of [32, 64, 96]) {
    g.beginPath();
    g.arc(x, 310, 10, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = "#8a8178";
  g.beginPath();
  g.arc(64, 400, 16, 0, Math.PI * 2);
  g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function box(parent, x0, y0, z0, x1, y1, z1, mat) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)), mat);
  mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
