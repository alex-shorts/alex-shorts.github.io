/** Triangle-mesh splits and millimeter scale. No three.js, no Manifold. Units are millimeters. */

const EPS = 1e-5;

export function extentsOf(positions) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const v = positions[i + k];
      if (v < min[k]) min[k] = v;
      if (v > max[k]) max[k] = v;
    }
  }
  if (!Number.isFinite(min[0])) return [0, 0, 0];
  return min.map((v, i) => max[i] - v);
}

export function applyScale(positions, scale) {
  const s = scale || [1, 1, 1];
  const out = new Float32Array(positions.length);
  for (let i = 0; i < positions.length; i += 3) {
    out[i] = positions[i] * (s[0] || 1);
    out[i + 1] = positions[i + 1] * (s[1] || 1);
    out[i + 2] = positions[i + 2] * (s[2] || 1);
  }
  return out;
}

export function millimetersOf(base, scale) {
  const b = base || [1, 1, 1];
  const s = scale || [1, 1, 1];
  return [0, 1, 2].map((i) => Math.abs((b[i] || 0) * (s[i] || 1)));
}

/** New scale factors so axis `axis` becomes `nextMm` millimeters. `lock` scales every axis by the same ratio. */
export function scaleForMillimeters(base, scale, axis, nextMm, lock) {
  const current = millimetersOf(base, scale);
  const safe = Math.max(0.4, Number(nextMm) || 0.4);
  const next = [scale?.[0] || 1, scale?.[1] || 1, scale?.[2] || 1];
  if (lock) {
    const cur = current[axis] || 0.4;
    const ratio = safe / cur;
    for (let i = 0; i < 3; i++) next[i] = Math.max(0.05, next[i] * ratio);
  } else {
    const span = Math.abs(base?.[axis] || 0) || 1;
    next[axis] = Math.max(0.05, safe / span);
  }
  return next;
}

export function splitShells(positions, indices) {
  const triCount = indices.length / 3;
  if (!triCount) return [];
  const parent = new Uint32Array(triCount);
  for (let i = 0; i < triCount; i++) parent[i] = i;
  const find = (a) => {
    let x = a;
    while (parent[x] !== x) x = parent[x];
    let y = a;
    while (parent[y] !== y) {
      const n = parent[y];
      parent[y] = x;
      y = n;
    }
    return x;
  };
  const unite = (a, b) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };
  const owner = new Map();
  for (let t = 0; t < triCount; t++) {
    for (let k = 0; k < 3; k++) {
      const v = indices[t * 3 + k];
      const prev = owner.get(v);
      if (prev === undefined) owner.set(v, t);
      else unite(t, prev);
    }
  }
  const groups = new Map();
  for (let t = 0; t < triCount; t++) {
    const root = find(t);
    let list = groups.get(root);
    if (!list) groups.set(root, list = []);
    list.push(t);
  }
  const parts = [];
  for (const tris of groups.values()) parts.push(extractTriangles(positions, indices, tris));
  parts.sort((a, b) => a.center[0] - b.center[0] || a.center[1] - b.center[1] || a.center[2] - b.center[2]);
  return parts;
}

/**
 * Cut a mesh with an axis-aligned plane. `axis` is 0, 1, or 2. `position` is in the same
 * coordinates as `positions`. Each side is capped so a closed solid stays closed.
 */
export function planeCut(positions, indices, axis, position) {
  const at = Number(position) || 0;
  const posTris = [];
  const negTris = [];
  const posEdges = [];
  const negEdges = [];
  const point = (i) => [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]];
  for (let t = 0; t < indices.length; t += 3) {
    const pts = [point(indices[t]), point(indices[t + 1]), point(indices[t + 2])];
    const dist = pts.map((p) => p[axis] - at);
    const above = dist.every((d) => d >= -EPS);
    const below = dist.every((d) => d <= EPS);
    if (above && below) {
      posTris.push(pts);
      continue;
    }
    if (above) {
      posTris.push(pts);
      continue;
    }
    if (below) {
      negTris.push(pts);
      continue;
    }
    const posPoly = clipPolygon(pts, dist, axis, at, true);
    const negPoly = clipPolygon(pts, dist, axis, at, false);
    if (posPoly.length >= 3) {
      fan(posPoly, posTris);
      const edge = planeEdge(posPoly, axis, at);
      if (edge) posEdges.push(edge);
    }
    if (negPoly.length >= 3) {
      fan(negPoly, negTris);
      const edge = planeEdge(negPoly, axis, at);
      if (edge) negEdges.push(edge);
    }
  }
  capLoops(posEdges, posTris, axis, true);
  capLoops(negEdges, negTris, axis, false);
  return {
    positive: posTris.length ? pack(posTris) : null,
    negative: negTris.length ? pack(negTris) : null,
  };
}

function clipPolygon(pts, dist, axis, at, keepPositive) {
  const out = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const di = dist[i];
    const dj = dist[j];
    const inI = keepPositive ? di >= -EPS : di <= EPS;
    const inJ = keepPositive ? dj >= -EPS : dj <= EPS;
    if (inI) out.push(pts[i].slice());
    if (inI !== inJ && Math.abs(di - dj) > EPS) {
      const t = di / (di - dj);
      const p = pts[i].map((c, k) => c + (pts[j][k] - c) * t);
      p[axis] = at;
      out.push(p);
    }
  }
  return out;
}

function fan(poly, tris) {
  for (let i = 1; i < poly.length - 1; i++) tris.push([poly[0], poly[i], poly[i + 1]]);
}

function planeEdge(poly, axis, at) {
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    if (Math.abs(a[axis] - at) <= 1e-4 && Math.abs(b[axis] - at) <= 1e-4) return [a, b];
  }
  return null;
}

function capLoops(edges, tris, axis, positive) {
  const loops = stitch(edges);
  for (const loop of loops) {
    const faces = triangulate(loop, axis);
    for (const face of faces) tris.push(positive ? face : [face[0], face[2], face[1]]);
  }
}

function stitch(edges) {
  const key = (p) => `${p[0].toFixed(4)},${p[1].toFixed(4)},${p[2].toFixed(4)}`;
  const next = new Map();
  for (const [a, b] of edges) next.set(key(a), { point: a, to: key(b) });
  const unused = new Set(next.keys());
  const loops = [];
  while (unused.size) {
    const start = unused.values().next().value;
    const loop = [];
    let k = start;
    let guard = unused.size + 2;
    while (unused.has(k) && guard-- > 0) {
      unused.delete(k);
      const edge = next.get(k);
      if (!edge) break;
      loop.push(edge.point);
      k = edge.to;
      if (k === start) break;
    }
    if (loop.length >= 3) loops.push(loop);
  }
  return loops;
}

function triangulate(points, axis) {
  const order = axis === 0 ? [1, 2] : axis === 1 ? [2, 0] : [0, 1];
  const poly = points.map((p) => ({ p, x: p[order[0]], y: p[order[1]] }));
  let area = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    area += a.x * b.y - b.x * a.y;
  }
  if (area < 0) poly.reverse();
  const tris = [];
  let guard = poly.length * poly.length;
  while (poly.length > 3 && guard-- > 0) {
    let clipped = false;
    for (let i = 0; i < poly.length; i++) {
      const prev = poly[(i + poly.length - 1) % poly.length];
      const cur = poly[i];
      const next = poly[(i + 1) % poly.length];
      if (!isEar(prev, cur, next, poly)) continue;
      tris.push([prev.p, cur.p, next.p]);
      poly.splice(i, 1);
      clipped = true;
      break;
    }
    if (!clipped) break;
  }
  if (poly.length === 3) tris.push([poly[0].p, poly[1].p, poly[2].p]);
  else if (poly.length > 3) {
    for (let i = 1; i < poly.length - 1; i++) tris.push([poly[0].p, poly[i].p, poly[i + 1].p]);
  }
  return tris;
}

function isEar(a, b, c, poly) {
  const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  if (cross <= 1e-10) return false;
  for (const p of poly) {
    if (p === a || p === b || p === c) continue;
    if (inside(p, a, b, c)) return false;
  }
  return true;
}

function inside(p, a, b, c) {
  const s = (a, b, p) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
  const d1 = s(a, b, p);
  const d2 = s(b, c, p);
  const d3 = s(c, a, p);
  const neg = d1 < -1e-8 || d2 < -1e-8 || d3 < -1e-8;
  const pos = d1 > 1e-8 || d2 > 1e-8 || d3 > 1e-8;
  return !(neg && pos);
}

function extractTriangles(positions, indices, tris) {
  const map = new Map();
  const raw = [];
  const faces = [];
  const take = (index) => {
    let slot = map.get(index);
    if (slot === undefined) {
      slot = raw.length / 3;
      map.set(index, slot);
      raw.push(positions[index * 3], positions[index * 3 + 1], positions[index * 3 + 2]);
    }
    return slot;
  };
  for (const t of tris) {
    faces.push(take(indices[t * 3]), take(indices[t * 3 + 1]), take(indices[t * 3 + 2]));
  }
  return recenter(Float32Array.from(raw), Uint32Array.from(faces));
}

function pack(tris) {
  const keyOf = (p) => `${p[0].toFixed(4)},${p[1].toFixed(4)},${p[2].toFixed(4)}`;
  const index = new Map();
  const raw = [];
  const faces = [];
  for (const tri of tris) {
    const face = [];
    for (const p of tri) {
      const key = keyOf(p);
      let slot = index.get(key);
      if (slot === undefined) {
        slot = raw.length / 3;
        index.set(key, slot);
        raw.push(p[0], p[1], p[2]);
      }
      face.push(slot);
    }
    if (new Set(face).size === 3) faces.push(...face);
  }
  return recenter(Float32Array.from(raw), Uint32Array.from(faces));
}

function recenter(positions, indices) {
  let min = [Infinity, Infinity, Infinity];
  let max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], positions[i + k]);
      max[k] = Math.max(max[k], positions[i + k]);
    }
  }
  const center = min.map((v, i) => (v + max[i]) / 2);
  const out = new Float32Array(positions.length);
  for (let i = 0; i < positions.length; i += 3) {
    out[i] = positions[i] - center[0];
    out[i + 1] = positions[i + 1] - center[1];
    out[i + 2] = positions[i + 2] - center[2];
  }
  let volume = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3;
    const b = indices[i + 1] * 3;
    const c = indices[i + 2] * 3;
    volume += (out[a] * (out[b + 1] * out[c + 2] - out[b + 2] * out[c + 1])
      + out[a + 1] * (out[b + 2] * out[c] - out[b] * out[c + 2])
      + out[a + 2] * (out[b] * out[c + 1] - out[b + 1] * out[c]));
  }
  if (volume < 0) {
    for (let i = 0; i < indices.length; i += 3) {
      const tmp = indices[i + 1];
      indices[i + 1] = indices[i + 2];
      indices[i + 2] = tmp;
    }
  }
  return { positions: out, indices, center, volume: Math.abs(volume) / 6 };
}
