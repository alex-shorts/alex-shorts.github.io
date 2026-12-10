/**
 * Browser silicone mold-box maker (idea only — not a copy of SplitMold).
 * Uses Manifold WASM already on the desk. Units: millimeters.
 *
 * Print rules (from cad/print_rules.py):
 * - CLIP_GAP 0.4 mm sliding clearance
 * - SEAL_GAP 0.3 mm wall-to-base seating
 * - 45° bed-edge chamfer on the base (stepped)
 * - No supports, no brim
 */

export const DEFAULTS = {
  siliconeGap: 5,
  wallThickness: 1.8,
  topMargin: 5,
  pieces: 2,
  density: 1.1,
  baseThickness: 3,
  pedestalHeight: 1.6,
  sealDepth: 1.2,
  flangeOut: 9,
  flangeWidth: 14,
  clipWall: 2,
  clipGap: 0.4,
  sealGap: 0.3,
  bedChamfer: 0.5,
};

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

function dropToBed(m) {
  const bb = m.boundingBox();
  if (Math.abs(bb.min[2]) < 1e-6) return m;
  const n = m.translate([0, 0, -bb.min[2]]);
  m.delete();
  return n;
}

function partFrom(m, name, color) {
  const status = statusName(m);
  const arrays = meshArrays(m);
  const bb = m.boundingBox();
  const volume = m.volume();
  return {
    id: name.toLowerCase().replace(/\s+/g, "-"),
    name,
    color: color || "#2f6fbf",
    filament: 1,
    positions: arrays.positions,
    indices: arrays.indices,
    status,
    volume,
    bounds: { min: [...bb.min], max: [...bb.max] },
    zMin: bb.min[2],
  };
}

/** Signed tetrahedron volume for imperfect meshes (mm³). */
export function triangleVolume(positions, indices) {
  let sum = 0;
  for (let t = 0; t < indices.length; t += 3) {
    const ia = indices[t] * 3;
    const ib = indices[t + 1] * 3;
    const ic = indices[t + 2] * 3;
    const ax = positions[ia];
    const ay = positions[ia + 1];
    const az = positions[ia + 2];
    const bx = positions[ib];
    const by = positions[ib + 1];
    const bz = positions[ib + 2];
    const cx = positions[ic];
    const cy = positions[ic + 1];
    const cz = positions[ic + 2];
    sum += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
  }
  return Math.abs(sum) / 6;
}

function extentsOf(positions) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const v = positions[i + k];
      if (v < min[k]) min[k] = v;
      if (v > max[k]) max[k] = v;
    }
  }
  return { min, max, size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]] };
}

function convexHull2d(points) {
  const pts = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (pts.length < 3) return pts;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

function footprintFromVertices(CrossSection, positions) {
  const pts = [];
  for (let i = 0; i < positions.length; i += 3) pts.push([positions[i], positions[i + 1]]);
  const hull = convexHull2d(pts);
  if (hull.length < 3) throw new Error("Could not read a top outline from this mesh");
  return new CrossSection([hull]);
}

function placeOnBedCentered(positions) {
  const { min, max } = extentsOf(positions);
  const cx = (min[0] + max[0]) / 2;
  const cy = (min[1] + max[1]) / 2;
  const out = new Float32Array(positions.length);
  for (let i = 0; i < positions.length; i += 3) {
    out[i] = positions[i] - cx;
    out[i + 1] = positions[i + 1] - cy;
    out[i + 2] = positions[i + 2] - min[2];
  }
  return { positions: out, size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]] };
}

function sectorWedge(CrossSection, cx, cy, a0, a1, radius) {
  const poly = [[cx, cy]];
  const steps = Math.max(6, Math.ceil(Math.abs(a1 - a0) / (Math.PI / 24)));
  for (let s = 0; s <= steps; s++) {
    const t = a0 + (a1 - a0) * (s / steps);
    poly.push([cx + Math.cos(t) * radius, cy + Math.sin(t) * radius]);
  }
  return new CrossSection([poly]);
}

function seamAngles(pieces) {
  const out = [];
  for (let i = 0; i < pieces; i++) out.push((i / pieces) * Math.PI * 2 - Math.PI / 2);
  return out;
}

/** Distance from (cx,cy) to the first outer edge hit along unit direction (nx,ny). */
function rayDistanceToPolygons(cx, cy, nx, ny, polygons) {
  let best = Infinity;
  for (const poly of polygons || []) {
    const n = poly.length;
    for (let i = 0; i < n; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % n];
      const ex = b[0] - a[0];
      const ey = b[1] - a[1];
      const den = nx * ey - ny * ex;
      if (Math.abs(den) < 1e-12) continue;
      const sx = a[0] - cx;
      const sy = a[1] - cy;
      const t = (sx * ey - sy * ex) / den;
      const u = (sx * ny - sy * nx) / den;
      if (t > 1e-6 && u >= -1e-6 && u <= 1 + 1e-6) best = Math.min(best, t);
    }
  }
  return Number.isFinite(best) ? best : null;
}

function flangeBlock(Manifold, x, y, angle, outLen, width, height) {
  // Flange sits outside the wall along the seam normal (radial).
  const nx = Math.cos(angle);
  const ny = Math.sin(angle);
  let block = Manifold.cube([outLen, width, height], true);
  block = block.rotate(0, 0, (angle * 180) / Math.PI);
  const px = x + nx * (outLen / 2);
  const py = y + ny * (outLen / 2);
  const placed = block.translate([px, py, height / 2]);
  block.delete();
  return placed;
}

function clipSolid(Manifold, height, flangeOut, stackThick, clipWall, clipGap) {
  // U-channel that slides onto paired wall flanges. One solid body, flat on the bed.
  const innerW = stackThick + clipGap;
  const outerW = innerW + 2 * clipWall;
  const depth = Math.max(4, flangeOut - 1.2);
  const outerH = Math.max(10, height);
  // Open on +X so the channel mouth faces the flanges when laid on the plate.
  let body = Manifold.cube([depth, outerW, outerH], true);
  const channel = Manifold.cube([depth + 0.2, innerW, outerH + 2], true)
    .translate([clipWall * 0.5, 0, 0]);
  const cut = body.subtract(channel);
  body.delete();
  channel.delete();
  return dropToBed(cut);
}

function steppedBedChamfer(Manifold, CrossSection, outline, thickness, chamfer) {
  const steps = 3;
  let acc = null;
  for (let i = 0; i < steps; i++) {
    const k = i / (steps - 1);
    const inset = chamfer * (1 - k);
    const zw = thickness / steps;
    let layerCs = outline.offset(-inset);
    if (layerCs.isEmpty()) {
      layerCs.delete();
      layerCs = outline;
    }
    const layer = layerCs.extrude(zw + 0.02).translate([0, 0, zw * i]);
    if (layerCs !== outline) layerCs.delete();
    if (!acc) acc = layer;
    else {
      const next = acc.add(layer);
      acc.delete();
      layer.delete();
      acc = next;
    }
  }
  return acc;
}

/**
 * Build a printable mold box for a model mesh.
 * @param {{ Manifold: any, CrossSection: any, Mesh: any }} engine from geom.cadEngine()
 * @param {Float32Array} positions
 * @param {Uint32Array} indices
 * @param {object} options
 */
export function makeMoldBox(engine, positions, indices, options = {}) {
  const { Manifold, CrossSection, Mesh } = engine;
  if (!Manifold || !CrossSection || !Mesh) throw new Error("CAD engine is not ready yet");
  const opt = { ...DEFAULTS, ...options };
  const gap = Math.max(1, Number(opt.siliconeGap) || DEFAULTS.siliconeGap);
  const wallT = Math.max(1.2, Number(opt.wallThickness) || DEFAULTS.wallThickness);
  const topMargin = Math.max(1, Number(opt.topMargin) || DEFAULTS.topMargin);
  const pieces = Math.min(4, Math.max(2, Math.round(Number(opt.pieces) || DEFAULTS.pieces)));
  const density = Math.max(0.2, Number(opt.density) || DEFAULTS.density);
  const warnings = [];

  const placed = placeOnBedCentered(positions);
  const modelPos = placed.positions;
  const modelSize = placed.size;

  let solid = null;
  let watertight = true;
  let modelVolume = 0;
  try {
    solid = Manifold.ofMesh(new Mesh({
      numProp: 3,
      vertProperties: modelPos,
      triVerts: indices instanceof Uint32Array ? indices : new Uint32Array(indices),
    }));
    const st = statusName(solid);
    if (!st.includes("NoError")) {
      watertight = false;
      warnings.push(`This mesh is not watertight (${st}). The mold still follows its top outline.`);
      modelVolume = triangleVolume(modelPos, indices);
    } else {
      modelVolume = solid.volume();
    }
  } catch (err) {
    watertight = false;
    warnings.push(`This mesh is not a clean solid (${String(err.message || err)}). The mold still follows its top outline.`);
    modelVolume = triangleVolume(modelPos, indices);
  }

  let footprint;
  if (solid && watertight) {
    footprint = solid.project();
    if (footprint.numContour() > 1) {
      const hulled = footprint.hull();
      footprint.delete();
      footprint = hulled;
      warnings.push("The outline had holes or separate blobs, so the mold uses one outer shape around them.");
    }
  } else if (solid) {
    try {
      footprint = solid.project();
      if (footprint.isEmpty() || footprint.area() < 1) throw new Error("empty project");
      if (footprint.numContour() > 1) {
        const hulled = footprint.hull();
        footprint.delete();
        footprint = hulled;
      }
    } catch {
      footprint = footprintFromVertices(CrossSection, modelPos);
      warnings.push("Used a simple outline from the mesh points.");
    }
  } else {
    footprint = footprintFromVertices(CrossSection, modelPos);
  }

  footprint = footprint.simplify(0.25);

  const modelH = modelSize[2];
  const wallH = modelH + topMargin;
  const inner = footprint.offset(gap);
  const outer = footprint.offset(gap + wallT);
  if (inner.isEmpty() || outer.isEmpty()) {
    throw new Error("That outline is too small for these settings. Try a bigger gap or a larger model.");
  }

  const ob = outer.bounds();
  const cx = (ob.min[0] + ob.max[0]) / 2;
  const cy = (ob.min[1] + ob.max[1]) / 2;
  const radius = Math.hypot(ob.max[0] - ob.min[0], ob.max[1] - ob.min[1]) + 80;

  let ringCs = outer.subtract(inner);
  let wallRing = ringCs.extrude(wallH);
  ringCs.delete();
  wallRing = dropToBed(wallRing);

  const outerPolys = outer.toPolygons();
  const angles = seamAngles(pieces);
  const wallParts = [];
  const flangeColors = ["#2f6fbf", "#e07a3d", "#3aa36b", "#8a6fd0"];

  for (let i = 0; i < pieces; i++) {
    const a0 = angles[i];
    const a1 = angles[(i + 1) % pieces] + (i === pieces - 1 ? Math.PI * 2 : 0);
    const wedge = sectorWedge(CrossSection, cx, cy, a0, a1, radius);
    const cutter = wedge.extrude(wallH + 4).translate([0, 0, -2]);
    wedge.delete();
    let piece = wallRing.intersect(cutter);
    cutter.delete();

    // Flanges at both seam ends (outward bosses for the sliding clip).
    for (const rawAngle of [a0, a1]) {
      const seamAngle = ((rawAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const nx = Math.cos(seamAngle);
      const ny = Math.sin(seamAngle);
      let rimR = rayDistanceToPolygons(cx, cy, nx, ny, outerPolys);
      if (rimR == null) {
        // AABB fallback
        const hw = (ob.max[0] - ob.min[0]) / 2;
        const hd = (ob.max[1] - ob.min[1]) / 2;
        rimR = Math.abs(nx) > 1e-9 && Math.abs(ny) > 1e-9
          ? Math.min(hw / Math.abs(nx), hd / Math.abs(ny))
          : Math.abs(nx) > 1e-9
            ? hw / Math.abs(nx)
            : hd / Math.abs(ny);
      }
      // Sit the flange root on the outer wall face so it unions cleanly.
      const fx = cx + nx * (rimR - wallT * 0.35);
      const fy = cy + ny * (rimR - wallT * 0.35);
      const flange = flangeBlock(
        Manifold,
        fx,
        fy,
        seamAngle,
        opt.flangeOut,
        Math.min(opt.flangeWidth, wallH),
        wallH
      );
      const next = piece.add(flange);
      piece.delete();
      flange.delete();
      piece = next;
    }

    piece = dropToBed(piece);
    wallParts.push(partFrom(piece, `Wall ${i + 1}`, flangeColors[i % flangeColors.length]));
    piece.delete();
  }
  wallRing.delete();

  // Base with seal groove + pedestal + stepped bed chamfer.
  const baseRim = 6;
  const baseOuter = outer.offset(baseRim);
  let base = steppedBedChamfer(Manifold, CrossSection, baseOuter, opt.baseThickness, opt.bedChamfer);

  // Seal groove: walls drop into a ring pocket.
  let grooveOuter = outer.offset(opt.sealGap);
  let grooveInner = inner.offset(-opt.sealGap);
  if (grooveInner.isEmpty()) {
    grooveInner.delete();
    grooveInner = inner;
  }
  let grooveCs = grooveOuter.subtract(grooveInner);
  const groove = grooveCs.extrude(opt.sealDepth + 0.05).translate([0, 0, opt.baseThickness - opt.sealDepth]);
  grooveCs.delete();
  grooveOuter.delete();
  if (grooveInner !== inner) grooveInner.delete();
  {
    const cut = base.subtract(groove);
    base.delete();
    groove.delete();
    base = cut;
  }

  // Pedestal / registration pad so the model sits fixed and centered.
  let pedCs = footprint.offset(-Math.min(1.2, gap * 0.25));
  if (pedCs.isEmpty()) {
    pedCs.delete();
    pedCs = footprint;
  }
  const pedestal = pedCs.extrude(opt.pedestalHeight).translate([0, 0, opt.baseThickness]);
  if (pedCs !== footprint) pedCs.delete();
  {
    const next = base.add(pedestal);
    base.delete();
    pedestal.delete();
    base = next;
  }

  // Tiny cross registration on the pedestal for feel / centering.
  const crossArm = Math.max(4, Math.min(modelSize[0], modelSize[1]) * 0.18);
  const crossT = 1.2;
  const crossH = 0.8;
  let cross = Manifold.cube([crossArm * 2, crossT, crossH], true)
    .translate([0, 0, opt.baseThickness + opt.pedestalHeight + crossH / 2]);
  const cross2 = Manifold.cube([crossT, crossArm * 2, crossH], true)
    .translate([0, 0, opt.baseThickness + opt.pedestalHeight + crossH / 2]);
  {
    const bar = cross.add(cross2);
    cross.delete();
    cross2.delete();
    const next = base.add(bar);
    base.delete();
    bar.delete();
    base = next;
  }

  base = dropToBed(base);
  const basePart = partFrom(base, "Base", "#c9a227");
  base.delete();
  baseOuter.delete();

  // Separate sliding clips — one per seam. Preview places them on the flanges;
  // print layout re-packs them flat on the bed.
  const stackThick = wallT * 2;
  const clipH = Math.max(12, Math.min(wallH - 1, 28));
  const clips = [];
  const seamPoints = [];
  for (let i = 0; i < pieces; i++) {
    const seamAngle = angles[i];
    const nx = Math.cos(seamAngle);
    const ny = Math.sin(seamAngle);
    let rimR = rayDistanceToPolygons(cx, cy, nx, ny, outerPolys);
    if (rimR == null) {
      const hw = (ob.max[0] - ob.min[0]) / 2;
      const hd = (ob.max[1] - ob.min[1]) / 2;
      rimR = Math.abs(nx) > 1e-9 && Math.abs(ny) > 1e-9
        ? Math.min(hw / Math.abs(nx), hd / Math.abs(ny))
        : Math.abs(nx) > 1e-9
          ? hw / Math.abs(nx)
          : hd / Math.abs(ny);
    }
    const sx = cx + nx * (rimR + opt.flangeOut * 0.45);
    const sy = cy + ny * (rimR + opt.flangeOut * 0.45);
    seamPoints.push({ x: sx, y: sy, z: wallH / 2, angle: seamAngle });

    let clip = clipSolid(Manifold, clipH, opt.flangeOut, stackThick, opt.clipWall, opt.clipGap);
    // Orient clip mouth inward toward the wall (+local X after rotate).
    const rotated = clip.rotate(0, 0, (seamAngle * 180) / Math.PI + 180);
    clip.delete();
    const placedClip = rotated.translate([sx, sy, 0]);
    rotated.delete();
    const onBed = dropToBed(placedClip);
    clips.push(partFrom(onBed, `Clip ${i + 1}`, "#d05a5a"));
    onBed.delete();
  }

  // Silicone estimates.
  const cavityArea = inner.area();
  const cavityVol = cavityArea * wallH;
  const siliconeMm3 = Math.max(0, cavityVol - modelVolume);
  const siliconeGrams = (siliconeMm3 / 1000) * density;

  const rectW = modelSize[0] + 2 * gap;
  const rectD = modelSize[1] + 2 * gap;
  const rectCavity = rectW * rectD * wallH;
  const rectSiliconeMm3 = Math.max(0, rectCavity - modelVolume);
  const rectGrams = (rectSiliconeMm3 / 1000) * density;

  // Measure wall gap: distance from model AABB to inner cavity along axes (for verification).
  const ib = inner.bounds();
  const gapX = Math.min(-ib.min[0] - modelSize[0] / 2, ib.max[0] - modelSize[0] / 2);
  const gapY = Math.min(-ib.min[1] - modelSize[1] / 2, ib.max[1] - modelSize[1] / 2);

  if (solid) solid.delete();
  footprint.delete();
  inner.delete();
  outer.delete();

  const parts = [basePart, ...wallParts, ...clips];
  for (const p of parts) {
    if (!String(p.status).includes("NoError")) {
      warnings.push(`${p.name} is not a clean solid (${p.status}).`);
    }
    if (p.zMin < -0.05) warnings.push(`${p.name} dips below the bed.`);
  }

  return {
    parts,
    warnings,
    watertight,
    seamPoints,
    options: {
      siliconeGap: gap,
      wallThickness: wallT,
      topMargin,
      pieces,
      density,
      clipGap: opt.clipGap,
      sealGap: opt.sealGap,
    },
    model: {
      size: modelSize,
      volumeMm3: modelVolume,
      positions: modelPos,
      indices: indices instanceof Uint32Array ? indices : new Uint32Array(indices),
    },
    estimate: {
      density,
      cavityAreaMm2: cavityArea,
      cavityVolumeMm3: cavityVol,
      siliconeMm3,
      siliconeGrams,
      rectangularSiliconeMm3: rectSiliconeMm3,
      rectangularGrams: rectGrams,
      savedGrams: Math.max(0, rectGrams - siliconeGrams),
      wallHeightMm: wallH,
      measuredGapX: gapX,
      measuredGapY: gapY,
    },
  };
}

/** Translate parts so they sit side-by-side on the X2D bed for a print plate. */
export function layoutPartsOnBed(parts, bed = 256, margin = 4) {
  let x = margin;
  let y = margin;
  let rowH = 0;
  const laid = [];
  for (const part of parts) {
    const w = part.bounds.max[0] - part.bounds.min[0];
    const d = part.bounds.max[1] - part.bounds.min[1];
    if (x + w + margin > bed) {
      x = margin;
      y += rowH + margin;
      rowH = 0;
    }
    if (y + d + margin > bed) {
      // Still emit; caller can warn.
    }
    const dx = x - part.bounds.min[0];
    const dy = y - part.bounds.min[1];
    const dz = -part.bounds.min[2];
    const positions = new Float32Array(part.positions.length);
    for (let i = 0; i < part.positions.length; i += 3) {
      positions[i] = part.positions[i] + dx;
      positions[i + 1] = part.positions[i + 1] + dy;
      positions[i + 2] = part.positions[i + 2] + dz;
    }
    laid.push({
      ...part,
      positions,
      bounds: {
        min: [x, y, 0],
        max: [x + w, y + d, part.bounds.max[2] - part.bounds.min[2]],
      },
      zMin: 0,
    });
    x += w + margin;
    rowH = Math.max(rowH, d);
  }
  return laid;
}

export function fmtGrams(n) {
  if (!Number.isFinite(n)) return "—";
  if (n >= 100) return n.toFixed(0);
  if (n >= 10) return n.toFixed(1);
  return n.toFixed(2);
}
