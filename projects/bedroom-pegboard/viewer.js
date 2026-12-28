import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { HOOP, defaultHoopState, buildHoopWall, buildExtraPegboard } from "./hoop-wall.js";

// Dimensions from bedroom.scad. Every number is an estimate from photos.
const ROOM = {
  room_w: 132,
  room_d: 144,
  alcove_w: 58,
  alcove_d: 42,
  ceil_h: 96,
  wall_t: 4.5,
  ceil_t: 3,
  base_h: 5.5,
  base_t: 0.75,
  crown_h: 3.5,
  win_w: 70,
  win_h: 62,
  win_sill: 26,
  win_from_west: 34,
  win_trim: 3.5,
  curtain_w: 14,
  curtain_rod_h: 90,
  door_w: 30,
  door_h: 80,
  door_trim: 3,
  back_door_from_east: 18,
  side_door_from_south: 6,
  bunk_len: 80,
  bunk_depth: 44,
  bunk_h: 72,
  post: 3.5,
  lower_deck: 14,
  upper_deck: 54,
  mattress_t: 8,
  slat_panel_t: 1,
  ladder_foot: 17,
  dresser_w: 56,
  dresser_d: 19,
  dresser_h: 34,
  dresser_from_north: 22,
  book_w: 31.5,
  book_d: 11,
  book_h: 79.5,
  book_from_north: 20,
  beanbag_d: 34,
  beanbag_h: 26,
  purifier_w: 13,
  purifier_d: 12,
  purifier_h: 22,
  box_w: 20,
  box_d: 16,
  box_h: 14,
  fan_span: 44,
  fan_drop: 12,
};

ROOM.south_y = ROOM.alcove_d;
ROOM.north_y = ROOM.alcove_d + ROOM.room_d;
ROOM.alc_x0 = ROOM.room_w - ROOM.alcove_w;

const STORE_KEY = "bedroom-pegboard-v2";
const INSET = 0.6;

const DEFAULT_DRESSER = {
  x: ROOM.room_w - ROOM.dresser_d / 2,
  y: ROOM.north_y - ROOM.dresser_from_north - ROOM.dresser_w / 2,
  rot: 0,
};
const DEFAULT_BOOKCASE = {
  x: 2 + ROOM.book_w / 2,
  y: ROOM.north_y - ROOM.book_d / 2,
  rot: -Math.PI / 2,
};

const WALLS = {
  west: {
    origin: [0, ROOM.south_y],
    along: [0, 1],
    inward: [1, 0],
    right: [0, 1],
    alongFromLeft: true,
    length: ROOM.room_d,
  },
  north: {
    origin: [0, ROOM.north_y],
    along: [1, 0],
    inward: [0, -1],
    right: [1, 0],
    alongFromLeft: true,
    length: ROOM.room_w,
  },
  east: {
    origin: [ROOM.room_w, 0],
    along: [0, 1],
    inward: [-1, 0],
    right: [0, -1],
    alongFromLeft: false,
    length: ROOM.north_y,
  },
  south: {
    origin: [0, ROOM.south_y],
    along: [1, 0],
    inward: [0, 1],
    right: [-1, 0],
    alongFromLeft: false,
    length: ROOM.alc_x0,
  },
  "alcove-west": {
    origin: [ROOM.alc_x0, 0],
    along: [0, 1],
    inward: [1, 0],
    right: [0, 1],
    alongFromLeft: true,
    length: ROOM.south_y,
  },
  "alcove-south": {
    origin: [ROOM.alc_x0, 0],
    along: [1, 0],
    inward: [0, 1],
    right: [-1, 0],
    alongFromLeft: false,
    length: ROOM.alcove_w,
  },
};

const HOOP_WALLS = ["west", "east"];

const canvas = document.getElementById("view");
const loadEl = document.getElementById("load");
const statusEl = document.getElementById("status");
const selLabel = document.getElementById("sel-label");

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xd9cbb6);
scene.fog = new THREE.Fog(0xd9cbb6, 280, 520);

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 1, 800);
camera.up.set(0, 0, 1);
camera.position.set(175, -55, 168);

const controls = new OrbitControls(camera, canvas);
controls.target.set(68, 98, 18);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.maxPolarAngle = Math.PI * 0.49;
controls.minDistance = 40;
controls.maxDistance = 340;
controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
controls.update();

const hemi = new THREE.HemisphereLight(0xfff4e4, 0x8a97a3, 1.15);
hemi.position.set(0, 0, 1);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1dc, 1.15);
sun.position.set(90, -20, 170);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.near = 10;
sun.shadow.camera.far = 420;
sun.shadow.camera.left = -160;
sun.shadow.camera.right = 160;
sun.shadow.camera.top = 160;
sun.shadow.camera.bottom = -160;
sun.shadow.bias = -0.0008;
sun.shadow.normalBias = 0.04;
sun.target.position.set(66, 93, 20);
scene.add(sun);
scene.add(sun.target);
const windowLight = new THREE.DirectionalLight(0xd7e7f2, 0.7);
windowLight.position.set(70, 240, 70);
scene.add(windowLight);
const fill = new THREE.PointLight(0xfff6ea, 80, 260, 1.6);
fill.position.set(66, 100, 70);
scene.add(fill);
scene.add(new THREE.AmbientLight(0xffffff, 0.42));

const mats = {
  wall: new THREE.MeshStandardMaterial({ color: 0x788c99, roughness: 0.88, metalness: 0.02 }),
  trim: new THREE.MeshStandardMaterial({ color: 0x333d4a, roughness: 0.7, metalness: 0.04 }),
  carpet: new THREE.MeshStandardMaterial({ color: 0x4d5461, roughness: 0.96, metalness: 0 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x8d5a34, roughness: 0.72, metalness: 0.02 }),
  woodDark: new THREE.MeshStandardMaterial({ color: 0x6e4528, roughness: 0.7, metalness: 0.02 }),
  ladder: new THREE.MeshStandardMaterial({ color: 0xc9a36e, roughness: 0.66, metalness: 0.02 }),
  bunk: new THREE.MeshStandardMaterial({ color: 0x667d94, roughness: 0.62, metalness: 0.04 }),
  mattress: new THREE.MeshStandardMaterial({ color: 0xeeeae0, roughness: 0.9, metalness: 0 }),
  white: new THREE.MeshStandardMaterial({ color: 0xf0ede6, roughness: 0.55, metalness: 0.02 }),
  whiteSoft: new THREE.MeshStandardMaterial({ color: 0xe4e0d8, roughness: 0.6, metalness: 0.02 }),
  glass: new THREE.MeshStandardMaterial({
    color: 0xb7d0dc,
    roughness: 0.12,
    metalness: 0.08,
    transparent: true,
    opacity: 0.55,
  }),
  curtain: new THREE.MeshStandardMaterial({ color: 0x7a5c4d, roughness: 0.92, metalness: 0 }),
  door: new THREE.MeshStandardMaterial({ color: 0x455261, roughness: 0.68, metalness: 0.03 }),
  doorInset: new THREE.MeshStandardMaterial({ color: 0x384350, roughness: 0.7, metalness: 0.03 }),
  bean: new THREE.MeshStandardMaterial({ color: 0x9e6633, roughness: 0.86, metalness: 0 }),
  purifier: new THREE.MeshStandardMaterial({ color: 0xd9dcde, roughness: 0.5, metalness: 0.08 }),
  fan: new THREE.MeshStandardMaterial({ color: 0xe8e8e6, roughness: 0.45, metalness: 0.12 }),
  ceiling: new THREE.MeshStandardMaterial({ color: 0xeeeeec, roughness: 0.92, metalness: 0 }),
  peg: new THREE.MeshStandardMaterial({ color: 0xc4a574, roughness: 0.78, metalness: 0.02 }),
  pegFrame: new THREE.MeshStandardMaterial({ color: 0x8a6840, roughness: 0.7, metalness: 0.03 }),
  select: new THREE.MeshStandardMaterial({
    color: 0xf0ede6,
    roughness: 0.5,
    metalness: 0.02,
    emissive: 0x3d5a6c,
    emissiveIntensity: 0.18,
  }),
};

mats.carpet.map = makeCarpetTexture();
mats.wood.map = makeWoodTexture();
mats.peg.map = makePegTexture();

const roomGroup = new THREE.Group();
const southCut = new THREE.Group();
const eastCut = new THREE.Group();
const ceilingGroup = new THREE.Group();
const fanGroup = new THREE.Group();
scene.add(roomGroup, southCut, eastCut, ceilingGroup, fanGroup);

buildRoom();

const dresser = makeDresser();
const bookcase = makeBookcase();
const hoopWall = new THREE.Group();
hoopWall.name = "hoop-wall";
const extraRoot = new THREE.Group();
scene.add(dresser.group, bookcase.group, hoopWall, extraRoot);

const furniture = { dresser, bookcase };
let hoop = defaultHoopState();
let shelves = [];
let extras = [];
let extraGroups = new Map();
let poses = {
  dresser: { ...DEFAULT_DRESSER },
  bookcase: { ...DEFAULT_BOOKCASE },
};
let shelfSeq = 1;
let extraSeq = 1;
let selected = null;
let mode = "look";
let cutaway = true;
let showCeiling = false;
let drag = null;
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const floorPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const hitPoint = new THREE.Vector3();

loadState();
applyFurniture();
applyHoopWall();
applyExtras();
applyNight();
applyViewFlags();
syncUi();
bindUi();
resize();
loadEl.classList.add("gone");
renderer.setAnimationLoop(tick);

window.bedroomViewer = {
  getState() {
    return {
      poses: structuredClone(poses),
      hoop: structuredClone(hoop),
      shelves: structuredClone(shelves),
      extras: structuredClone(extras),
      selected,
      mode,
      cutaway,
      showCeiling,
    };
  },
  setHoop(patch) {
    hoop = { ...hoop, ...patch };
    applyHoopWall();
    applyNight();
    syncUi();
    saveState();
  },
  addShelf(partial) {
    return addShelfItem(partial || {});
  },
  addExtra(partial) {
    return addExtraPanel(partial || {});
  },
  focusHoop() {
    const wall = WALLS[hoop.wall];
    const midAlong = hoop.along + HOOP.overallW / 2;
    const mid = {
      x: wall.origin[0] + wall.along[0] * midAlong,
      y: wall.origin[1] + wall.along[1] * midAlong,
    };
    const inward = wall.inward;
    if (hoop.wall === "east") {
      camera.position.set(36, mid.y, 56);
      controls.target.set(mid.x - 2, mid.y, 44);
    } else {
      camera.position.set(mid.x + inward[0] * 118 + wall.right[0] * 18, mid.y + inward[1] * 118 + wall.right[1] * 18, 58);
      controls.target.set(mid.x + inward[0] * 2, mid.y + inward[1] * 2, 44);
    }
    controls.update();
  },
  setMode,
  select: setSelected,
  project(id) {
    const item = furniture[id];
    if (!item) return null;
    const v = item.group.position.clone();
    v.z = 16;
    v.project(camera);
    return {
      x: ((v.x + 1) / 2) * window.innerWidth,
      y: ((-v.y + 1) / 2) * window.innerHeight,
    };
  },
  moveFurniture(id, x, y, rot) {
    const pose = poses[id];
    if (!pose) return false;
    const ok = tryMove(id, x, y, rot ?? pose.rot);
    applyFurniture();
    saveState();
    return ok;
  },
  resetAll,
};

function tick() {
  controls.update();
  renderer.render(scene, camera);
}

function buildRoom() {
  const R = ROOM;
  addFloor();

  // West wall
  addBox(roomGroup, -R.wall_t, R.south_y - R.wall_t, -0.5, 0, R.north_y + R.wall_t, R.ceil_h, mats.wall);

  // North wall around the window
  const wx0 = R.win_from_west;
  const wx1 = R.win_from_west + R.win_w;
  const wz0 = R.win_sill;
  const wz1 = R.win_sill + R.win_h;
  addBox(roomGroup, -R.wall_t, R.north_y, -0.5, wx0, R.north_y + R.wall_t, R.ceil_h, mats.wall);
  addBox(roomGroup, wx1, R.north_y, -0.5, R.room_w + R.wall_t, R.north_y + R.wall_t, R.ceil_h, mats.wall);
  addBox(roomGroup, wx0, R.north_y, -0.5, wx1, R.north_y + R.wall_t, wz0, mats.wall);
  addBox(roomGroup, wx0, R.north_y, wz1, wx1, R.north_y + R.wall_t, R.ceil_h, mats.wall);

  // South wall of the main room, west of the alcove
  addBox(roomGroup, -R.wall_t, R.south_y - R.wall_t, -0.5, R.alc_x0 - R.wall_t, R.south_y, R.ceil_h, mats.wall);
  // Alcove west wall
  addBox(roomGroup, R.alc_x0 - R.wall_t, -R.wall_t, -0.5, R.alc_x0, R.south_y, R.ceil_h, mats.wall);

  // Alcove south wall with back door
  const bd_x1 = R.room_w - R.back_door_from_east;
  const bd_x0 = bd_x1 - R.door_w;
  addBox(southCut, R.alc_x0 - R.wall_t, -R.wall_t, -0.5, bd_x0, 0, R.ceil_h, mats.wall);
  addBox(southCut, bd_x1, -R.wall_t, -0.5, R.room_w + R.wall_t, 0, R.ceil_h, mats.wall);
  addBox(southCut, bd_x0, -R.wall_t, R.door_h, bd_x1, 0, R.ceil_h, mats.wall);

  // East wall with closet door
  const sd_y0 = R.side_door_from_south;
  const sd_y1 = sd_y0 + R.door_w;
  addBox(eastCut, R.room_w, -R.wall_t, -0.5, R.room_w + R.wall_t, sd_y0, R.ceil_h, mats.wall);
  addBox(eastCut, R.room_w, sd_y1, -0.5, R.room_w + R.wall_t, R.north_y + R.wall_t, R.ceil_h, mats.wall);
  addBox(eastCut, R.room_w, sd_y0, R.door_h, R.room_w + R.wall_t, sd_y1, R.ceil_h, mats.wall);

  addTrim();
  addWindow();
  addDoors(bd_x0, bd_x1, sd_y0, sd_y1);
  addBunk();
  addBeanbag();
  addPurifier();
  addCeiling();
  addFan();
}

function addFloor() {
  const R = ROOM;
  const shape = new THREE.Shape();
  shape.moveTo(0, R.south_y);
  shape.lineTo(R.alc_x0, R.south_y);
  shape.lineTo(R.alc_x0, 0);
  shape.lineTo(R.room_w, 0);
  shape.lineTo(R.room_w, R.north_y);
  shape.lineTo(0, R.north_y);
  shape.closePath();
  const carpet = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.5, bevelEnabled: false }), mats.carpet);
  carpet.receiveShadow = true;
  roomGroup.add(carpet);

  const woodShape = new THREE.Shape();
  woodShape.moveTo(0, R.south_y);
  woodShape.lineTo(R.alc_x0, R.south_y);
  woodShape.lineTo(R.alc_x0, 0);
  woodShape.lineTo(R.room_w, 0);
  woodShape.lineTo(R.room_w, R.south_y + R.bunk_depth);
  woodShape.lineTo(0, R.south_y + R.bunk_depth);
  woodShape.closePath();
  const wood = new THREE.Mesh(new THREE.ExtrudeGeometry(woodShape, { depth: 0.08, bevelEnabled: false }), mats.wood);
  wood.position.z = 0.5;
  wood.receiveShadow = true;
  roomGroup.add(wood);
}

function addTrim() {
  const R = ROOM;
  const bands = [
    [0, R.base_h],
    [R.ceil_h - R.crown_h, R.crown_h],
  ];
  for (const [h0, h] of bands) {
    addBox(roomGroup, 0, R.south_y, h0, R.base_t, R.north_y, h0 + h, mats.trim);
    addBox(roomGroup, 0, R.north_y - R.base_t, h0, R.room_w, R.north_y, h0 + h, mats.trim);
    addBox(roomGroup, 0, R.south_y, h0, R.alc_x0, R.south_y + R.base_t, h0 + h, mats.trim);
    addBox(roomGroup, R.alc_x0, 0, h0, R.alc_x0 + R.base_t, R.south_y, h0 + h, mats.trim);
    addBox(southCut, R.alc_x0, 0, h0, R.room_w, R.base_t, h0 + h, mats.trim);
    addBox(eastCut, R.room_w - R.base_t, 0, h0, R.room_w, R.north_y, h0 + h, mats.trim);
  }
}

function addWindow() {
  const R = ROOM;
  const x0 = R.win_from_west;
  const x1 = x0 + R.win_w;
  const z0 = R.win_sill;
  const z1 = z0 + R.win_h;
  addBox(roomGroup, x0, R.north_y + 1.5, z0, x1, R.north_y + 1.8, z1, mats.glass);
  const f = 2;
  addBox(roomGroup, x0, R.north_y - 0.5, z0, x0 + f, R.north_y + 2, z1, mats.trim);
  addBox(roomGroup, x1 - f, R.north_y - 0.5, z0, x1, R.north_y + 2, z1, mats.trim);
  addBox(roomGroup, x0, R.north_y - 0.5, z1 - f, x1, R.north_y + 2, z1, mats.trim);
  addBox(roomGroup, x0, R.north_y - 0.5, z0, x1, R.north_y + 2, z0 + f, mats.trim);
  addBox(roomGroup, (x0 + x1) / 2 - 1.5, R.north_y - 0.5, z0, (x0 + x1) / 2 + 1.5, R.north_y + 2, z1, mats.trim);
  addBox(roomGroup, x0, R.north_y - 0.3, (z0 + z1) / 2 - 1, x1, R.north_y + 2, (z0 + z1) / 2 + 1, mats.trim);
  const c = R.win_trim;
  addBox(roomGroup, x0 - c, R.north_y - 0.75, z0 - 1.5, x0, R.north_y, z1 + c, mats.trim);
  addBox(roomGroup, x1, R.north_y - 0.75, z0 - 1.5, x1 + c, R.north_y, z1 + c, mats.trim);
  addBox(roomGroup, x0 - c, R.north_y - 0.75, z1, x1 + c, R.north_y, z1 + c, mats.trim);
  addBox(roomGroup, x0 - c, R.north_y - 1.5, z0 - 1.25, x1 + c, R.north_y, z0, mats.trim);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, x1 + 12 - (x0 - 16), 16), mats.trim);
  rod.rotation.z = Math.PI / 2;
  rod.position.set((x0 - 16 + x1 + 12) / 2, R.north_y - 4, R.curtain_rod_h);
  rod.castShadow = true;
  roomGroup.add(rod);
  addBox(roomGroup, x0 - 16, R.north_y - 5, 1, x0 - 16 + R.curtain_w, R.north_y - 3.5, R.curtain_rod_h, mats.curtain);
}

function addDoors(bd_x0, bd_x1, sd_y0, sd_y1) {
  const R = ROOM;
  addDoorSlab(southCut, bd_x0, -R.wall_t + 1.675, 0, R.door_w, 1.375, R.door_h, "south");
  addDoorSlab(eastCut, R.room_w + R.wall_t - 1.675 - 1.375, sd_y0, 0, 1.375, R.door_w, R.door_h, "east");
  const c = R.door_trim;
  addBox(southCut, bd_x0 - c, 0, 0, bd_x0, 0.75, R.door_h + c, mats.trim);
  addBox(southCut, bd_x1, 0, 0, bd_x1 + c, 0.75, R.door_h + c, mats.trim);
  addBox(southCut, bd_x0 - c, 0, R.door_h, bd_x1 + c, 0.75, R.door_h + c, mats.trim);
  addBox(eastCut, R.room_w - 0.75, sd_y0 - c, 0, R.room_w, sd_y0, R.door_h + c, mats.trim);
  addBox(eastCut, R.room_w - 0.75, sd_y1, 0, R.room_w, sd_y1 + c, R.door_h + c, mats.trim);
  addBox(eastCut, R.room_w - 0.75, sd_y0 - c, R.door_h, R.room_w, sd_y1 + c, R.door_h + c, mats.trim);
}

function addDoorSlab(parent, x, y, z, w, d, h, facing) {
  addBox(parent, x, y, z, x + w, y + d, z + h, mats.door);
  if (facing === "south") {
    addBox(parent, x + 4, y + d, 4, x + w - 4, y + d + 0.2, 4 + h * 0.38, mats.doorInset);
    addBox(parent, x + 4, y + d, 4 + h * 0.38 + 5, x + w - 4, y + d + 0.2, h - 4, mats.doorInset);
  } else {
    addBox(parent, x - 0.2, y + 4, 4, x, y + d - 4, 4 + h * 0.38, mats.doorInset);
    addBox(parent, x - 0.2, y + 4, 4 + h * 0.38 + 5, x, y + d - 4, h - 4, mats.doorInset);
  }
}

function addBunk() {
  const R = ROOM;
  const x0 = 0;
  const x1 = R.bunk_len;
  const y0 = R.south_y;
  const y1 = R.south_y + R.bunk_depth;
  const p = R.post;
  addBox(roomGroup, x0, y0, 0, x0 + p, y0 + p, R.bunk_h, mats.bunk);
  addBox(roomGroup, x0, y1 - p, 0, x0 + p, y1, R.bunk_h, mats.bunk);
  addBox(roomGroup, x1 - p, y0, 0, x1, y0 + p, R.bunk_h, mats.bunk);
  addBox(roomGroup, x1 - p, y1 - p, 0, x1, y1, R.bunk_h, mats.bunk);
  for (const z of [R.lower_deck - 6, R.upper_deck - 6]) {
    addBox(roomGroup, x0, y1 - 1.5, z, x1, y1, z + 6, mats.bunk);
    addBox(roomGroup, x0, y0, z, x1, y0 + 1.5, z + 6, mats.bunk);
  }
  addBox(roomGroup, x0, y1 - 1.5, R.upper_deck + R.mattress_t + 4, x1, y1, R.upper_deck + R.mattress_t + 8, mats.bunk);
  addBox(roomGroup, x0, y0, R.upper_deck + R.mattress_t + 4, x1, y0 + 1.5, R.upper_deck + R.mattress_t + 8, mats.bunk);
  addBox(roomGroup, x0, y0, R.lower_deck - 1.5, x1, y1, R.lower_deck, mats.bunk);
  addBox(roomGroup, x0, y0, R.upper_deck - 1.5, x1, y1, R.upper_deck, mats.bunk);
  addBox(roomGroup, x0, y1 - 1.5, 0, x1, y1, 4, mats.bunk);
  addBox(roomGroup, x0 + p, y0 + 1, R.lower_deck, x1 - p, y1 - 1, R.lower_deck + R.mattress_t, mats.mattress);
  addBox(roomGroup, x0 + p, y0 + 1, R.upper_deck, x1 - p, y1 - 1, R.upper_deck + R.mattress_t, mats.mattress);

  const px0 = x1 - p - R.slat_panel_t;
  addBox(roomGroup, px0, y0, 0, px0 + R.slat_panel_t, y1, R.bunk_h + 4, mats.wood);
  const n = 9;
  for (let i = 0; i < n; i++) {
    const yy = y0 + 1 + (i * (R.bunk_depth - 2)) / n;
    addBox(roomGroup, px0 - 0.3, yy, 0.5, px0, yy + 0.6, R.bunk_h + 3.5, mats.woodDark);
  }

  addBunkLadder(x0, y1);

  addBox(
    roomGroup,
    x1 - p - R.box_w - 2,
    y0 + 4,
    0.58,
    x1 - p - 2,
    y0 + 4 + R.box_d,
    R.box_h + 0.5,
    mats.wood
  );
}

function addBunkLadder(x0, bunkFrontY) {
  // Estimated from the ladder photo and the room model. Inches.
  const railW = 3.5;
  const railT = 1.5;
  const gap = 13;
  const treadD = 5.5;
  const treadT = 1.25;
  const treadCount = 8;
  const topZ = ROOM.ceil_h - 3;
  const footY = bunkFrontY + ROOM.ladder_foot;
  const lx = x0 + 14;
  const lean = Math.atan(ROOM.ladder_foot / (ROOM.upper_deck + 14));
  const ladder = new THREE.Group();
  ladder.name = "bunk-ladder";

  ladder.add(makeLadderRail(lx, lx + railW, footY, lean, topZ, railT));
  ladder.add(makeLadderRail(lx + railW + gap, lx + railW + gap + railW, footY, lean, topZ, railT));

  const firstTread = 8;
  const lastTread = 78;
  for (let i = 0; i < treadCount; i++) {
    const z = firstTread + (i * (lastTread - firstTread)) / (treadCount - 1);
    const yMid = footY - z * Math.tan(lean);
    addBox(
      ladder,
      lx,
      yMid - treadD / 2,
      z,
      lx + railW * 2 + gap,
      yMid + treadD / 2,
      z + treadT,
      mats.ladder
    );
  }
  roomGroup.add(ladder);
}

function makeLadderRail(x0, x1, footY, lean, topZ, railT) {
  const half = railT / 2;
  const cos = Math.cos(lean);
  const sin = Math.sin(lean);
  const topY = footY - topZ * Math.tan(lean);
  const corners = [];
  for (const x of [x0, x1]) {
    for (const side of [-half, half]) {
      corners.push([x, footY + side / cos, 0]);
    }
  }
  for (const x of [x0, x1]) {
    for (const side of [-half, half]) {
      corners.push([x, topY + side * cos, topZ + side * sin]);
    }
  }
  // corners: 0 x0 back foot, 1 x0 front foot, 2 x1 back foot, 3 x1 front foot
  // 4 x0 back top, 5 x0 front top, 6 x1 back top, 7 x1 front top
  const faces = [
    [0, 2, 3, 1],
    [4, 5, 7, 6],
    [0, 1, 5, 4],
    [2, 6, 7, 3],
    [0, 4, 6, 2],
    [1, 3, 7, 5],
  ];
  const positions = [];
  const normals = [];
  const uvs = [];
  for (const [a, b, c, d] of faces) {
    const quad = [corners[a], corners[b], corners[c], corners[a], corners[c], corners[d]];
    const normal = faceNormal(quad[0], quad[1], quad[2]);
    for (const p of quad) {
      positions.push(p[0], p[1], p[2]);
      normals.push(normal[0], normal[1], normal[2]);
      uvs.push(0, 0);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  const mesh = new THREE.Mesh(geo, mats.ladder);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function faceNormal(a, b, c) {
  const ux = b[0] - a[0];
  const uy = b[1] - a[1];
  const uz = b[2] - a[2];
  const vx = c[0] - a[0];
  const vy = c[1] - a[1];
  const vz = c[2] - a[2];
  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz) || 1;
  return [nx / len, ny / len, nz / len];
}

function addBeanbag() {
  const R = ROOM;
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(R.beanbag_d / 2, 32, 24), mats.bean);
  mesh.scale.set(1, 1, R.beanbag_h / R.beanbag_d);
  mesh.position.set(R.book_d + 22, R.north_y - R.book_from_north - R.book_w / 2 - 4, R.beanbag_h / 2);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  roomGroup.add(mesh);
}

function addPurifier() {
  const R = ROOM;
  const x1 = R.room_w - 1;
  const x0 = x1 - R.purifier_d;
  const y0 = R.north_y - R.dresser_from_north + 3;
  addBox(roomGroup, x0, y0, 0, x1, y0 + R.purifier_w, R.purifier_h, mats.purifier);
}

function addCeiling() {
  const R = ROOM;
  const shape = new THREE.Shape();
  shape.moveTo(0, R.south_y);
  shape.lineTo(R.alc_x0, R.south_y);
  shape.lineTo(R.alc_x0, 0);
  shape.lineTo(R.room_w, 0);
  shape.lineTo(R.room_w, R.north_y);
  shape.lineTo(0, R.north_y);
  shape.closePath();
  const ceil = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: R.ceil_t, bevelEnabled: false }), mats.ceiling);
  ceil.position.z = R.ceil_h;
  ceil.receiveShadow = true;
  ceilingGroup.add(ceil);
}

function addFan() {
  const R = ROOM;
  const cx = R.room_w / 2;
  const cy = R.south_y + R.room_d / 2;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 4, 16), mats.fan);
  stem.rotation.x = Math.PI / 2;
  stem.position.set(cx, cy, R.ceil_h - 2);
  fanGroup.add(stem);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, R.fan_drop - 4, 24), mats.fan);
  hub.rotation.x = Math.PI / 2;
  hub.position.set(cx, cy, R.ceil_h - R.fan_drop / 2 - 2);
  hub.castShadow = true;
  fanGroup.add(hub);
  for (let a = 0; a < 360; a += 120) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(R.fan_span / 2 - 4, 5, 0.6), mats.fan);
    const rad = (a * Math.PI) / 180;
    blade.position.set(cx + Math.cos(rad) * (R.fan_span / 4), cy + Math.sin(rad) * (R.fan_span / 4), R.ceil_h - R.fan_drop + 3);
    blade.rotation.z = rad;
    blade.castShadow = true;
    fanGroup.add(blade);
  }
}

function makeDresser() {
  const R = ROOM;
  const group = new THREE.Group();
  group.name = "dresser";
  const hw = R.dresser_d / 2;
  const hd = R.dresser_w / 2;
  addBox(group, -hw, -hd, 4, hw, hd, R.dresser_h, mats.white);
  for (const yy of [-hd + 1, hd - 3]) {
    for (const xx of [-hw + 1, hw - 3]) {
      addBox(group, xx, yy, 0, xx + 2, yy + 2, 4, mats.white);
    }
  }
  for (let c = 0; c < 2; c++) {
    for (let r = 0; r < 3; r++) {
      const yy = -hd + 1.5 + c * (R.dresser_w / 2);
      const zz = 6 + r * 9;
      addBox(group, -hw - 0.3, yy, zz, -hw, yy + R.dresser_w / 2 - 3, zz + 7.5, mats.whiteSoft);
    }
  }
  group.userData.kind = "furniture";
  group.userData.id = "dresser";
  group.userData.hw = hw;
  group.userData.hd = hd;
  return { group, hw, hd };
}

function makeBookcase() {
  const R = ROOM;
  const group = new THREE.Group();
  group.name = "bookcase";
  const hw = R.book_d / 2;
  const hd = R.book_w / 2;
  addBox(group, -hw, -hd, 0, -hw + 0.75, hd, R.book_h, mats.white);
  addBox(group, -hw, -hd, 0, hw, -hd + 1, R.book_h, mats.white);
  addBox(group, -hw, hd - 1, 0, hw, hd, R.book_h, mats.white);
  addBox(group, -hw, -hd, R.book_h - 1, hw, hd, R.book_h, mats.white);
  for (let k = 1; k <= 4; k++) {
    addBox(group, -hw, -hd, k * 15, hw, hd, k * 15 + 0.75, mats.white);
  }
  addBox(group, -hw, -hd, 0, hw, hd, 2, mats.white);
  group.userData.kind = "furniture";
  group.userData.id = "bookcase";
  group.userData.hw = hw;
  group.userData.hd = hd;
  return { group, hw, hd };
}

function clearGroup(group) {
  while (group.children.length) {
    const child = group.children[0];
    group.remove(child);
    child.traverse?.((obj) => {
      obj.geometry?.dispose();
    });
  }
}

function applyHoopWall() {
  clampHoop();
  clearGroup(hoopWall);
  const built = buildHoopWall(hoop, shelves);
  while (built.children.length) hoopWall.add(built.children[0]);
  hoopWall.userData.kind = "hoop-wall";
  hoopWall.userData.id = "hoop-wall";
  placeHoopWall();
}

function placeHoopWall() {
  const wall = WALLS[hoop.wall];
  placeAssembly(hoopWall, wall, hoop.along, hoop.bottom, HOOP.overallW);
}

function placeAssembly(group, wall, along, bottom, span) {
  const originAlong = wall.alongFromLeft ? along : along + span;
  const left = {
    x: wall.origin[0] + wall.along[0] * originAlong,
    y: wall.origin[1] + wall.along[1] * originAlong,
  };
  const right = new THREE.Vector3(wall.right[0], wall.right[1], 0);
  const toward = new THREE.Vector3(-wall.inward[0], -wall.inward[1], 0);
  const up = new THREE.Vector3(0, 0, 1);
  const basis = new THREE.Matrix4().makeBasis(right, toward, up);
  group.quaternion.setFromRotationMatrix(basis);
  group.position.set(left.x, left.y, bottom);
}

function clampHoop() {
  if (!HOOP_WALLS.includes(hoop.wall)) hoop.wall = "west";
  const wall = WALLS[hoop.wall];
  hoop.along = clamp(hoop.along, 1, wall.length - HOOP.overallW - 1);
  hoop.bottom = HOOP.bottom;
  if (hoop.wall === "east") hoop.along = Math.max(hoop.along, 88);
  if (hoop.wall === "west") hoop.along = Math.max(hoop.along, 48);
}

function applyExtras() {
  clearGroup(extraRoot);
  extraGroups = new Map();
  for (const panel of extras) {
    if (!panel.on) continue;
    clampExtra(panel);
    const group = buildExtraPegboard(panel, shelves, hoop.night);
    group.userData.kind = "extra-peg";
    group.userData.id = panel.id;
    placeAssembly(group, WALLS[panel.wall], panel.along, panel.bottom, panel.width);
    extraRoot.add(group);
    extraGroups.set(panel.id, group);
  }
}

function clampExtra(panel) {
  if (!WALLS[panel.wall]) panel.wall = "north";
  const wall = WALLS[panel.wall];
  panel.width = clamp(panel.width, 12, Math.min(48, wall.length - 2));
  panel.height = clamp(panel.height, 16, ROOM.ceil_h - 10);
  panel.along = clamp(panel.along, 1, wall.length - panel.width - 1);
  panel.bottom = clamp(panel.bottom, 6, ROOM.ceil_h - panel.height - 2);
}

function applyNight() {
  const night = !!hoop.night;
  scene.background = new THREE.Color(night ? 0x1c1814 : 0xd9cbb6);
  scene.fog.color.set(night ? 0x1c1814 : 0xd9cbb6);
  hemi.intensity = night ? 0.28 : 1.15;
  sun.intensity = night ? 0.18 : 1.15;
  windowLight.intensity = night ? 0.12 : 0.7;
  fill.intensity = night ? 12 : 80;
  renderer.toneMappingExposure = night ? 0.92 : 1.05;
  document.getElementById("toggle-night")?.setAttribute("aria-pressed", String(night));
}

function applyFurniture() {
  for (const id of ["dresser", "bookcase"]) {
    const pose = poses[id];
    const item = furniture[id];
    item.group.position.set(pose.x, pose.y, 0);
    item.group.rotation.z = pose.rot;
  }
  highlightSelection();
}


function applyViewFlags() {
  southCut.visible = !cutaway;
  eastCut.visible = !cutaway;
  ceilingGroup.visible = showCeiling;
  fanGroup.visible = true;
}

function highlightSelection() {
  for (const id of ["dresser", "bookcase"]) {
    furniture[id].group.traverse((obj) => {
      if (obj.isMesh && obj.material === mats.select) obj.material = mats.white;
    });
  }
  if (selected === "dresser" || selected === "bookcase") {
    furniture[selected].group.traverse((obj) => {
      if (obj.isMesh && (obj.material === mats.white || obj.material === mats.whiteSoft)) {
        obj.userData.baseMat = obj.material;
        obj.material = mats.select;
      }
    });
  }
}

function setSelected(id) {
  if (selected === "dresser" || selected === "bookcase") {
    furniture[selected].group.traverse((obj) => {
      if (obj.isMesh && obj.userData.baseMat) {
        obj.material = obj.userData.baseMat;
        delete obj.userData.baseMat;
      }
    });
  }
  selected = id;
  highlightSelection();
  const furnitureOn = id === "dresser" || id === "bookcase";
  document.getElementById("rot-left").disabled = !furnitureOn;
  document.getElementById("rot-right").disabled = !furnitureOn;
  document.getElementById("rot-90").disabled = !furnitureOn;
  if (id === "dresser") selLabel.textContent = "White dresser. Drag it on the floor, then rotate.";
  else if (id === "bookcase") selLabel.textContent = "White bookcase. Drag it on the floor, then rotate.";
  else if (id === "hoop-wall") selLabel.textContent = "Two-hoop peg wall. Drag it along the wall, or switch walls.";
  else if (id && String(id).startsWith("extra-")) selLabel.textContent = "Extra pegboard. Drag it along its wall, or use the sliders.";
  else if (id && String(id).startsWith("shelf-")) selLabel.textContent = "Shelf. Drag it on the peg grid, or nudge it.";
  else selLabel.textContent = "Nothing selected. Switch to Move furniture, then tap furniture, the hoop wall, a shelf, or an extra pegboard.";
  syncUi();
}

function bindUi() {
  document.getElementById("mode-look").addEventListener("click", () => setMode("look"));
  document.getElementById("mode-move").addEventListener("click", () => setMode("move"));
  document.getElementById("toggle-cutaway").addEventListener("click", () => {
    cutaway = !cutaway;
    document.getElementById("toggle-cutaway").setAttribute("aria-pressed", String(cutaway));
    applyViewFlags();
  });
  document.getElementById("toggle-ceiling").addEventListener("click", () => {
    showCeiling = !showCeiling;
    document.getElementById("toggle-ceiling").setAttribute("aria-pressed", String(showCeiling));
    applyViewFlags();
  });
  document.getElementById("reset-all").addEventListener("click", resetAll);
  document.getElementById("toggle-panel").addEventListener("click", () => {
    const panel = document.getElementById("panel");
    const collapsed = panel.classList.toggle("collapsed");
    panel.dataset.userOpened = collapsed ? "" : "1";
    document.getElementById("toggle-panel").setAttribute("aria-pressed", String(!collapsed));
  });
  if (window.innerWidth <= 820) {
    document.getElementById("panel").classList.add("collapsed");
    document.getElementById("toggle-panel").setAttribute("aria-pressed", "false");
  }
  document.getElementById("reset-furniture").addEventListener("click", resetFurniture);
  document.getElementById("reset-layout").addEventListener("click", resetLayout);
  document.getElementById("toggle-night").addEventListener("click", () => {
    hoop.night = !hoop.night;
    refreshLayout();
  });
  document.getElementById("see-hoop").addEventListener("click", () => window.bedroomViewer.focusHoop());
  document.getElementById("rot-left").addEventListener("click", () => rotateSelected(-Math.PI / 12));
  document.getElementById("rot-right").addEventListener("click", () => rotateSelected(Math.PI / 12));
  document.getElementById("rot-90").addEventListener("click", () => rotateSelected(Math.PI / 2));

  document.getElementById("hoop-wall").addEventListener("change", (ev) => {
    hoop.wall = ev.target.value;
    refreshLayout();
  });
  bindRange("hoop-along", (v) => {
    hoop.along = v;
    refreshLayout(false);
  });

  for (const id of ["leftHoop", "rightHoop", "scoreboard", "books", "mid", "hooks", "low", "ballCradle", "rightShelf", "rightHook", "night"]) {
    document.getElementById(`mod-${id}`).addEventListener("change", (ev) => {
      hoop[id] = ev.target.checked;
      refreshLayout();
    });
  }
  document.getElementById("left-desk").addEventListener("change", (ev) => {
    hoop.leftDesk = ev.target.value;
    refreshLayout();
  });
  document.getElementById("right-desk").addEventListener("change", (ev) => {
    hoop.rightDesk = ev.target.value;
    refreshLayout();
  });

  document.getElementById("add-shelf").addEventListener("click", () => addShelfItem({}));
  document.getElementById("remove-shelf").addEventListener("click", removeSelectedShelf);
  document.getElementById("shelf-host").addEventListener("change", (ev) => {
    const shelf = selectedShelf();
    if (!shelf) return;
    shelf.host = ev.target.value;
    refreshLayout();
  });
  bindRange("shelf-along", (v) => nudgeShelfValue("along", v));
  bindRange("shelf-height", (v) => nudgeShelfValue("height", v));
  bindRange("shelf-width", (v) => nudgeShelfValue("width", v));
  document.getElementById("shelf-left").addEventListener("click", () => nudgeShelf(-2, 0));
  document.getElementById("shelf-right").addEventListener("click", () => nudgeShelf(2, 0));
  document.getElementById("shelf-up").addEventListener("click", () => nudgeShelf(0, 2));
  document.getElementById("shelf-down").addEventListener("click", () => nudgeShelf(0, -2));

  document.getElementById("add-extra").addEventListener("click", () => addExtraPanel({}));
  document.getElementById("extra-pick").addEventListener("change", (ev) => {
    setSelected(ev.target.value || null);
  });
  document.getElementById("extra-on").addEventListener("change", (ev) => {
    const panel = selectedExtra();
    if (!panel) return;
    panel.on = ev.target.checked;
    refreshLayout();
  });
  document.getElementById("extra-wall").addEventListener("change", (ev) => {
    const panel = selectedExtra();
    if (!panel) return;
    panel.wall = ev.target.value;
    refreshLayout();
  });
  bindRange("extra-along", (v) => updateExtra("along", v));
  bindRange("extra-bottom", (v) => updateExtra("bottom", v));
  bindRange("extra-width", (v) => updateExtra("width", v));
  bindRange("extra-height", (v) => updateExtra("height", v));
  document.getElementById("remove-extra").addEventListener("click", removeSelectedExtra);

  canvas.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerUp);
  window.addEventListener("resize", () => {
    resize();
    if (window.innerWidth <= 820 && !document.getElementById("panel").dataset.userOpened) {
      document.getElementById("panel").classList.add("collapsed");
      document.getElementById("toggle-panel").setAttribute("aria-pressed", "false");
    }
  });
  window.addEventListener("keydown", (ev) => {
    if (ev.key === "r" || ev.key === "R") rotateSelected(Math.PI / 12);
  });
}

function bindRange(id, setter) {
  const el = document.getElementById(id);
  el.addEventListener("input", () => {
    setter(Number(el.value));
    refreshLayout();
  });
}

function refreshLayout(rebuild = true) {
  if (rebuild) {
    applyHoopWall();
    applyExtras();
  } else {
    clampHoop();
    placeHoopWall();
    for (const panel of extras) {
      const group = extraGroups.get(panel.id);
      if (!group) continue;
      clampExtra(panel);
      placeAssembly(group, WALLS[panel.wall], panel.along, panel.bottom, panel.width);
    }
  }
  applyNight();
  applyViewFlags();
  syncUi();
  saveState();
}

function setMode(next) {
  mode = next;
  document.getElementById("mode-look").setAttribute("aria-pressed", String(mode === "look"));
  document.getElementById("mode-move").setAttribute("aria-pressed", String(mode === "move"));
  controls.enabled = mode === "look" && !drag;
  canvas.style.cursor = mode === "move" ? "grab" : "default";
}

function onPointerDown(ev) {
  if (ev.button !== 0 && ev.pointerType === "mouse") return;
  setPointer(ev);
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects([dresser.group, bookcase.group, hoopWall, extraRoot], true);
  if (!hits.length) {
    if (mode === "move") setSelected(null);
    return;
  }
  const hit = hits[0].object;
  const shelfId = hit.userData.kind === "shelf" ? hit.userData.id : null;
  const root = findRoot(hit) || findLayoutRoot(hit);
  if (!root && !shelfId) return;
  const kind = shelfId ? "shelf" : root.userData.kind;
  if (mode !== "move" && kind === "furniture") return;
  if (mode === "look") {
    setSelected(shelfId || root.userData.id || root.name);
    return;
  }
  ev.preventDefault();
  canvas.setPointerCapture?.(ev.pointerId);
  controls.enabled = false;
  setSelected(shelfId || root.userData.id || root.name);
  if (kind === "furniture") {
    floorPlane.constant = 0;
    if (!raycaster.ray.intersectPlane(floorPlane, hitPoint)) return;
    const pose = poses[root.userData.id];
    drag = {
      kind: "furniture",
      id: root.userData.id,
      dx: pose.x - hitPoint.x,
      dy: pose.y - hitPoint.y,
    };
  } else if (kind === "hoop-wall") {
    drag = { kind: "hoop-wall" };
    moveHoopToPointer();
  } else if (kind === "extra-peg") {
    drag = { kind: "extra-peg", id: root.userData.id };
    moveExtraToPointer();
  } else if (kind === "shelf") {
    drag = { kind: "shelf", id: shelfId };
    moveShelfToPointer();
  }
}

function onPointerMove(ev) {
  if (!drag) return;
  setPointer(ev);
  raycaster.setFromCamera(pointer, camera);
  if (drag.kind === "furniture") {
    if (!raycaster.ray.intersectPlane(floorPlane, hitPoint)) return;
    tryMove(drag.id, hitPoint.x + drag.dx, hitPoint.y + drag.dy, poses[drag.id].rot);
    applyFurniture();
  } else if (drag.kind === "hoop-wall") {
    moveHoopToPointer();
  } else if (drag.kind === "extra-peg") {
    moveExtraToPointer();
  } else if (drag.kind === "shelf") {
    moveShelfToPointer();
  }
}

function onPointerUp() {
  if (!drag) return;
  drag = null;
  controls.enabled = mode === "look";
  saveState();
  flash("Saved");
}

function wallHit(wall) {
  const normal = new THREE.Vector3(wall.inward[0], wall.inward[1], 0);
  const point = new THREE.Vector3(wall.origin[0], wall.origin[1], 0);
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, point);
  if (!raycaster.ray.intersectPlane(plane, hitPoint)) return null;
  return hitPoint.clone();
}

function originAlong(wall, hit) {
  return (hit.x - wall.origin[0]) * wall.along[0] + (hit.y - wall.origin[1]) * wall.along[1];
}

function sliderAlong(wall, hit, span) {
  return originAlong(wall, hit) - span / 2;
}

function moveHoopToPointer() {
  const wall = WALLS[hoop.wall];
  const hit = wallHit(wall);
  if (!hit) return;
  hoop.along = sliderAlong(wall, hit, HOOP.overallW);
  clampHoop();
  placeHoopWall();
  syncUi();
}

function moveExtraToPointer() {
  const panel = extras.find((item) => item.id === drag.id);
  if (!panel) return;
  const wall = WALLS[panel.wall];
  const hit = wallHit(wall);
  if (!hit) return;
  panel.along = sliderAlong(wall, hit, panel.width);
  panel.bottom = hit.z - panel.height / 2;
  clampExtra(panel);
  const group = extraGroups.get(panel.id);
  if (group) placeAssembly(group, wall, panel.along, panel.bottom, panel.width);
  syncUi();
}

function moveShelfToPointer() {
  const shelf = shelves.find((item) => item.id === drag.id);
  if (!shelf) return;
  const host = shelfHost(shelf.host);
  if (!host) return;
  const hit = wallHit(WALLS[host.wall]);
  if (!hit) return;
  const local = localOnHost(host, hit);
  shelf.along = snap(local.along - shelf.width / 2);
  shelf.height = snap(local.height);
  clampShelf(shelf);
  refreshLayout();
}

function tryMove(id, x, y, rot) {
  if (fits(id, x, y, rot)) {
    poses[id].x = x;
    poses[id].y = y;
    poses[id].rot = rot;
    return true;
  }
  if (fits(id, x, poses[id].y, rot)) {
    poses[id].x = x;
    poses[id].rot = rot;
    return true;
  }
  if (fits(id, poses[id].x, y, rot)) {
    poses[id].y = y;
    poses[id].rot = rot;
    return true;
  }
  return false;
}

function rotateSelected(delta) {
  if (selected !== "dresser" && selected !== "bookcase") return;
  const pose = poses[selected];
  const next = pose.rot + delta;
  if (fits(selected, pose.x, pose.y, next)) {
    pose.rot = next;
    applyFurniture();
    saveState();
    return;
  }
  const nudges = [
    [0, 0],
    [-4, 0],
    [4, 0],
    [0, -4],
    [0, 4],
    [-8, 0],
    [8, 0],
    [0, -8],
    [0, 8],
    [-12, -8],
    [-12, 8],
    [12, -8],
    [12, 8],
  ];
  for (const [dx, dy] of nudges) {
    if (fits(selected, pose.x + dx, pose.y + dy, next)) {
      pose.x += dx;
      pose.y += dy;
      pose.rot = next;
      applyFurniture();
      saveState();
      return;
    }
  }
  flash("That turn hits a wall");
}

function fits(id, x, y, rot) {
  const item = furniture[id];
  const corners = footprint(x, y, item.hw, item.hd, rot);
  return corners.every(([cx, cy]) => insideRoom(cx, cy));
}

function footprint(x, y, hw, hd, rot) {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  return [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
  ].map(([lx, ly]) => [x + lx * c - ly * s, y + lx * s + ly * c]);
}

function insideRoom(x, y) {
  const R = ROOM;
  if (y < INSET || y > R.north_y - INSET) return false;
  if (y >= R.south_y) return x >= INSET && x <= R.room_w - INSET;
  return x >= R.alc_x0 + INSET && x <= R.room_w - INSET;
}

function findRoot(obj) {
  let cur = obj;
  while (cur) {
    if (cur.userData?.kind) return cur;
    cur = cur.parent;
  }
  return null;
}

function setPointer(ev) {
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
}

function resetFurniture() {
  poses = { dresser: { ...DEFAULT_DRESSER }, bookcase: { ...DEFAULT_BOOKCASE } };
  applyFurniture();
  saveState();
  flash("Furniture reset");
}

function resetLayout() {
  hoop = defaultHoopState();
  shelves = [];
  extras = [];
  shelfSeq = 1;
  extraSeq = 1;
  refreshLayout();
  setSelected(null);
  flash("Layout reset");
}

function resetAll() {
  resetFurniture();
  resetLayout();
  setSelected(null);
}

function syncUi() {
  const wall = WALLS[hoop.wall];
  document.getElementById("hoop-wall").value = hoop.wall;
  const minAlong = hoop.wall === "east" ? 88 : 48;
  setRange("hoop-along", minAlong, wall.length - HOOP.overallW - 1, hoop.along, `${hoop.along.toFixed(1)} in`);
  for (const id of ["leftHoop", "rightHoop", "scoreboard", "books", "mid", "hooks", "low", "ballCradle", "rightShelf", "rightHook", "night"]) {
    document.getElementById(`mod-${id}`).checked = !!hoop[id];
  }
  document.getElementById("left-desk").value = hoop.leftDesk;
  document.getElementById("right-desk").value = hoop.rightDesk;
  document.getElementById("toggle-night").setAttribute("aria-pressed", String(!!hoop.night));

  const shelf = selectedShelf();
  document.getElementById("shelf-host").disabled = !shelf;
  document.getElementById("remove-shelf").disabled = !shelf;
  fillShelfHosts();
  if (shelf) {
    document.getElementById("shelf-host").value = shelf.host;
    const host = shelfHost(shelf.host);
    const maxAlong = Math.max(0, (host?.width || 36) - shelf.width);
    setRange("shelf-along", 0, maxAlong, shelf.along, `${shelf.along.toFixed(0)} in`);
    setRange("shelf-height", 10, 78, shelf.height, `${shelf.height.toFixed(0)} in`);
    setRange("shelf-width", 8, 32, shelf.width, `${shelf.width.toFixed(0)} in`);
  }

  const pick = document.getElementById("extra-pick");
  pick.innerHTML = `<option value="">None</option>` + extras.map((panel) => `<option value="${panel.id}">${panel.id}</option>`).join("");
  const extra = selectedExtra();
  pick.value = extra ? extra.id : "";
  document.getElementById("extra-on").disabled = !extra;
  document.getElementById("extra-wall").disabled = !extra;
  document.getElementById("remove-extra").disabled = !extra;
  if (extra) {
    document.getElementById("extra-on").checked = !!extra.on;
    document.getElementById("extra-wall").value = extra.wall;
    const extraWall = WALLS[extra.wall];
    setRange("extra-along", 1, extraWall.length - extra.width - 1, extra.along, `${extra.along.toFixed(1)} in`);
    setRange("extra-bottom", 6, ROOM.ceil_h - extra.height - 2, extra.bottom, `${extra.bottom.toFixed(1)} in`);
    setRange("extra-width", 12, Math.min(48, extraWall.length - 2), extra.width, `${extra.width.toFixed(1)} in`);
    setRange("extra-height", 16, ROOM.ceil_h - 10, extra.height, `${extra.height.toFixed(1)} in`);
  }
}

function fillShelfHosts() {
  const sel = document.getElementById("shelf-host");
  const current = sel.value;
  sel.innerHTML =
    `<option value="left">Left hoop panel</option><option value="right">Right hoop panel</option>` +
    extras.map((panel) => `<option value="${panel.id}">${panel.id}</option>`).join("");
  if ([...sel.options].some((opt) => opt.value === current)) sel.value = current;
}

function selectedShelf() {
  return shelves.find((item) => item.id === selected) || null;
}

function selectedExtra() {
  if (selected && extras.some((item) => item.id === selected)) {
    return extras.find((item) => item.id === selected);
  }
  const pick = document.getElementById("extra-pick")?.value;
  return extras.find((item) => item.id === pick) || null;
}

function shelfHost(host) {
  if (host === "left") return { wall: hoop.wall, along: hoop.along, bottom: hoop.bottom, width: HOOP.panelW, height: HOOP.panelH };
  if (host === "right") {
    return {
      wall: hoop.wall,
      along: hoop.along + HOOP.panelW + HOOP.gap,
      bottom: hoop.bottom,
      width: HOOP.panelW,
      height: HOOP.panelH,
    };
  }
  const panel = extras.find((item) => item.id === host);
  if (!panel) return null;
  return { wall: panel.wall, along: panel.along, bottom: panel.bottom, width: panel.width, height: panel.height };
}

function localOnHost(host, hit) {
  const wall = WALLS[host.wall];
  const origin = originAlong(wall, hit);
  const leftOrigin = wall.alongFromLeft ? host.along : host.along + host.width;
  const along = wall.alongFromLeft ? origin - host.along : leftOrigin - origin;
  return { along, height: hit.z };
}

function addShelfItem(partial) {
  const host = partial.host || "left";
  const shelf = {
    id: `shelf-${shelfSeq++}`,
    host,
    along: snap(partial.along ?? 8),
    height: snap(partial.height ?? 28),
    width: snap(partial.width ?? 16),
    depth: 7,
  };
  clampShelf(shelf);
  shelves.push(shelf);
  refreshLayout();
  setSelected(shelf.id);
  flash("Shelf added");
  return shelf.id;
}

function clampShelf(shelf) {
  const host = shelfHost(shelf.host) || { width: 36, height: 84, bottom: 4 };
  shelf.width = clamp(snap(shelf.width), 8, Math.min(32, host.width - 2));
  shelf.along = clamp(snap(shelf.along), 1, host.width - shelf.width - 1);
  shelf.height = clamp(snap(shelf.height), host.bottom + 6, host.bottom + host.height - 4);
}

function nudgeShelf(dx, dz) {
  const shelf = selectedShelf();
  if (!shelf) return;
  shelf.along += dx;
  shelf.height += dz;
  clampShelf(shelf);
  refreshLayout();
}

function nudgeShelfValue(key, value) {
  const shelf = selectedShelf();
  if (!shelf) return;
  shelf[key] = value;
  clampShelf(shelf);
}

function removeSelectedShelf() {
  const shelf = selectedShelf();
  if (!shelf) return;
  shelves = shelves.filter((item) => item.id !== shelf.id);
  setSelected(null);
  refreshLayout();
  flash("Shelf removed");
}

function addExtraPanel(partial) {
  const panel = {
    id: `extra-${extraSeq++}`,
    on: partial.on !== false,
    wall: partial.wall || "north",
    along: partial.along ?? 8,
    bottom: partial.bottom ?? 30,
    width: partial.width ?? 24,
    height: partial.height ?? 36,
  };
  clampExtra(panel);
  extras.push(panel);
  refreshLayout();
  setSelected(panel.id);
  flash("Pegboard added");
  return panel.id;
}

function updateExtra(key, value) {
  const panel = selectedExtra();
  if (!panel) return;
  panel[key] = value;
  clampExtra(panel);
}

function removeSelectedExtra() {
  const panel = selectedExtra();
  if (!panel) return;
  extras = extras.filter((item) => item.id !== panel.id);
  shelves = shelves.filter((item) => item.host !== panel.id);
  setSelected(null);
  refreshLayout();
  flash("Pegboard removed");
}

function findLayoutRoot(obj) {
  let cur = obj;
  while (cur) {
    if (cur.userData?.kind === "hoop-wall" || cur.userData?.kind === "extra-peg" || cur.userData?.kind === "furniture") return cur;
    cur = cur.parent;
  }
  return null;
}

function snap(v) {
  return Math.round(v / 2) * 2;
}

function setRange(id, min, max, value, label) {
  const el = document.getElementById(id);
  el.min = String(min);
  el.max = String(Math.max(min, max));
  el.value = String(value);
  document.getElementById(`${id}-val`).textContent = label;
}

function saveState() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ poses, hoop, shelves, extras, shelfSeq, extraSeq }));
  } catch {
    /* private mode */
  }
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (data.poses?.dresser && data.poses?.bookcase) {
      poses.dresser = sanitizePose("dresser", data.poses.dresser, DEFAULT_DRESSER);
      poses.bookcase = sanitizePose("bookcase", data.poses.bookcase, DEFAULT_BOOKCASE);
    }
    if (data.hoop && HOOP_WALLS.includes(data.hoop.wall)) {
      hoop = { ...defaultHoopState(), ...data.hoop };
    }
    if (Array.isArray(data.shelves)) shelves = data.shelves;
    if (Array.isArray(data.extras)) extras = data.extras;
    if (Number.isFinite(data.shelfSeq)) shelfSeq = data.shelfSeq;
    if (Number.isFinite(data.extraSeq)) extraSeq = data.extraSeq;
  } catch {
    /* ignore bad saved state */
  }
}

function sanitizePose(id, pose, fallback) {
  const next = {
    x: Number(pose.x),
    y: Number(pose.y),
    rot: Number(pose.rot) || 0,
  };
  if (!Number.isFinite(next.x) || !Number.isFinite(next.y) || !fits(id, next.x, next.y, next.rot)) {
    return { ...fallback };
  }
  return next;
}

function flash(text) {
  statusEl.textContent = text;
  statusEl.classList.add("show");
  clearTimeout(flash.tid);
  flash.tid = setTimeout(() => statusEl.classList.remove("show"), 1200);
}

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}

function addBox(parent, x0, y0, z0, x1, y1, z1, mat) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat);
  mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function clamp(v, a, b) {
  return Math.min(b, Math.max(a, v));
}

function makeCarpetTexture() {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = "#4d5461";
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) {
    const n = 70 + Math.random() * 30;
    g.fillStyle = `rgba(${n},${n + 6},${n + 14},0.18)`;
    g.fillRect(Math.random() * 128, Math.random() * 128, 1.4, 1.4);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 22);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWoodTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = "#8d5a34";
  g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    g.fillStyle = y % 32 === 0 ? "#7a4c2c" : "#96643a";
    g.fillRect(0, y, 256, 15);
    g.strokeStyle = "rgba(40,24,12,0.35)";
    g.beginPath();
    g.moveTo(0, y + 15);
    g.lineTo(256, y + 15);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePegTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 512;
  const g = c.getContext("2d");
  g.fillStyle = "#c4a574";
  g.fillRect(0, 0, 256, 512);
  g.fillStyle = "#6a4e2a";
  for (let y = 16; y < 512; y += 18) {
    for (let x = 16; x < 256; x += 18) {
      g.beginPath();
      g.arc(x, y, 3.1, 0, Math.PI * 2);
      g.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
