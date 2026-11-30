/** Rigid-body test mode. Millimeters, Z up, so a part can be pulled, dropped, and spun before printing. */

import * as THREE from "three";

const MAX_TRIMESH = 18000;
let rapierPromise;

function rapier() {
  if (!rapierPromise) {
    rapierPromise = import("../vendor/rapier.es.js").then(async (mod) => {
      const RAPIER = mod.default;
      await RAPIER.init();
      return RAPIER;
    });
  }
  return rapierPromise;
}

function meshShape(mesh) {
  const geo = mesh.geometry;
  const attr = geo.attributes.position;
  const count = attr.count;
  const verts = new Float32Array(count * 3);
  const sx = mesh.scale.x || 1;
  const sy = mesh.scale.y || 1;
  const sz = mesh.scale.z || 1;
  for (let i = 0; i < count; i++) {
    verts[i * 3] = attr.getX(i) * sx;
    verts[i * 3 + 1] = attr.getY(i) * sy;
    verts[i * 3 + 2] = attr.getZ(i) * sz;
  }
  let indices;
  if (geo.index) indices = new Uint32Array(geo.index.array);
  else {
    indices = new Uint32Array(count);
    for (let i = 0; i < count; i++) indices[i] = i;
  }
  return { verts, indices, tris: indices.length / 3 };
}

function samplePoints(verts, max) {
  const count = verts.length / 3;
  if (count <= max) return verts;
  const out = new Float32Array(max * 3);
  const step = count / max;
  for (let i = 0; i < max; i++) {
    const j = Math.floor(i * step) * 3;
    out[i * 3] = verts[j];
    out[i * 3 + 1] = verts[j + 1];
    out[i * 3 + 2] = verts[j + 2];
  }
  return out;
}

function cuboid(RAPIER, verts) {
  let min = [Infinity, Infinity, Infinity];
  let max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < verts.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], verts[i + k]);
      max[k] = Math.max(max[k], verts[i + k]);
    }
  }
  const c = min.map((v, k) => (v + max[k]) / 2);
  const h = min.map((v, k) => Math.max(0.3, (max[k] - v) / 2));
  return RAPIER.ColliderDesc.cuboid(h[0], h[1], h[2]).setTranslation(c[0], c[1], c[2]);
}

function decimate(verts, indices, maxTris) {
  const tris = indices.length / 3;
  if (tris <= maxTris) return { verts, indices, tris };
  const step = Math.ceil(tris / maxTris);
  const map = new Map();
  const nv = [];
  const ni = [];
  for (let t = 0; t < tris; t += step) {
    const face = [];
    for (let k = 0; k < 3; k++) {
      const vi = indices[t * 3 + k];
      let n = map.get(vi);
      if (n === undefined) {
        n = nv.length / 3;
        map.set(vi, n);
        nv.push(verts[vi * 3], verts[vi * 3 + 1], verts[vi * 3 + 2]);
      }
      face.push(n);
    }
    if (new Set(face).size === 3) ni.push(...face);
  }
  return { verts: new Float32Array(nv), indices: new Uint32Array(ni), tris: ni.length / 3 };
}

function relieveClearance(verts, gap) {
  let c = [0, 0, 0];
  const n = verts.length / 3;
  for (let i = 0; i < verts.length; i += 3) {
    c[0] += verts[i]; c[1] += verts[i + 1]; c[2] += verts[i + 2];
  }
  c = c.map((v) => v / n);
  for (let i = 0; i < verts.length; i += 3) {
    const dx = verts[i] - c[0];
    const dy = verts[i + 1] - c[1];
    const dz = verts[i + 2] - c[2];
    const len = Math.hypot(dx, dy, dz) || 1;
    verts[i] -= dx / len * gap;
    verts[i + 1] -= dy / len * gap;
    verts[i + 2] -= dz / len * gap;
  }
}

function addColliders(RAPIER, world, body, list, { fixed }) {
  for (const c of list) {
    const desc = c.kind === "cylinder"
      ? RAPIER.ColliderDesc.cylinder(c.half, c.radius)
      : RAPIER.ColliderDesc.cuboid(c.half[0], c.half[1], c.half[2]);
    if (c.pos) desc.setTranslation(c.pos[0], c.pos[1], c.pos[2]);
    if (c.rot) desc.setRotation(c.rot);
    if (!fixed) desc.setDensity(c.density ?? 0.001);
    desc.setFriction(c.friction ?? 0.4);
    desc.setRestitution(c.restitution ?? 0.02);
    if (c.groups != null) desc.setCollisionGroups(c.groups);
    world.createCollider(desc, body);
  }
}

function colliderFor(RAPIER, shape, { fixed }) {
  const mesh = fixed ? decimate(shape.verts, shape.indices, 4000) : shape;
  if (mesh.tris > 0 && mesh.tris <= (fixed ? 14000 : MAX_TRIMESH)) {
    try {
      return RAPIER.ColliderDesc.trimesh(mesh.verts, mesh.indices);
    } catch {
      /* fall through to a hull */
    }
  }
  const hull = RAPIER.ColliderDesc.convexHull(samplePoints(shape.verts, 700));
  return hull || cuboid(RAPIER, shape.verts);
}

/**
 * Start a physics test. `meshes` are THREE.Mesh objects already in the scene.
 * A mesh with more than 18k triangles is fixed in place so a big housing can
 * be pulled against without stalling the page. Smaller parts fall, collide, and can be dragged.
 */
function asItem(item) {
  if (item?.isMesh || item?.isObject3D) return { mesh: item };
  return item;
}

export async function startTest(entries) {
  const RAPIER = await rapier();
  const world = new RAPIER.World({ x: 0, y: 0, z: -9810 });
  world.timestep = 1 / 60;

  const ground = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(128, 128, -6));
  const floor = RAPIER.ColliderDesc.cuboid(600, 600, 6);
  floor.setFriction(0.8);
  world.createCollider(floor, ground);
  const rail = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());

  const items = entries.map(asItem);
  const anySlide = items.some((item) => item.slide && !item.slide.coast);
  const actors = [];
  const saved = [];
  for (const item of items) {
    const mesh = item.mesh;
    if (!mesh?.visible || !mesh.geometry?.attributes?.position) continue;
    mesh.updateWorldMatrix(true, false);
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    mesh.matrixWorld.decompose(pos, quat, new THREE.Vector3());
    saved.push({
      mesh,
      position: mesh.position.clone(),
      quaternion: mesh.quaternion.clone(),
    });
    const shape = meshShape(mesh);
    const slide = item.slide
      ? {
        axis: new THREE.Vector3(...item.slide.axis).normalize(),
        travel: item.slide.travel,
        home: new THREE.Vector3(...(item.slide.home || [pos.x, pos.y, pos.z])),
        coast: !!item.slide.coast,
      }
      : null;
    if (slide && !item.colliders) relieveClearance(shape.verts, 0.25);
    const fixed = slide ? false : (item.fixed === true || (anySlide ? true : shape.tris > MAX_TRIMESH));
    const desc = (fixed ? RAPIER.RigidBodyDesc.fixed() : RAPIER.RigidBodyDesc.dynamic())
      .setTranslation(pos.x, pos.y, pos.z)
      .setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w })
      .setLinearDamping(item.linearDamping ?? ((slide && !slide.coast) ? 0 : 0.4))
      .setAngularDamping(item.angularDamping ?? 0.95)
      .setGravityScale(item.gravity ?? (slide ? 0 : 1))
      .setCcdEnabled(!fixed);
    const body = world.createRigidBody(desc);
    if (item.colliders) {
      addColliders(RAPIER, world, body, item.colliders, { fixed });
    } else if (slide) {
      mesh.geometry.computeBoundingBox();
      const bb = mesh.geometry.boundingBox;
      const shrink = 1.2;
      const c = [(bb.min.x + bb.max.x) / 2, (bb.min.y + bb.max.y) / 2, (bb.min.z + bb.max.z) / 2 + 0.6];
      const h = [0, 1, 2].map((k) => Math.max(0.8, (bb.max.getComponent(k) - bb.min.getComponent(k)) / 2 - shrink));
      const bodyCol = RAPIER.ColliderDesc.cuboid(h[0], h[1], h[2]).setTranslation(c[0], c[1], c[2]);
      bodyCol.setFriction(0.15);
      bodyCol.setDensity(0.001);
      world.createCollider(bodyCol, body);
      const along = Math.abs(slide.axis.x) * h[0] + Math.abs(slide.axis.y) * h[1] + Math.abs(slide.axis.z) * h[2];
      const thickness = 14;
      const stopAt = slide.travel + along + thickness / 2 - 0.2;
      const stop = RAPIER.ColliderDesc.cuboid(
        Math.abs(slide.axis.x) > 0.5 ? thickness / 2 : h[0] + 8,
        Math.abs(slide.axis.y) > 0.5 ? thickness / 2 : h[1] + 8,
        Math.abs(slide.axis.z) > 0.5 ? thickness / 2 : h[2] + 8
      );
      stop.setTranslation(
        pos.x + c[0] + slide.axis.x * stopAt,
        pos.y + c[1] + slide.axis.y * stopAt,
        pos.z + c[2] + slide.axis.z * stopAt
      );
      stop.setFriction(0.5);
      world.createCollider(stop, rail);
    } else if (!anySlide && item.collide !== false) {
      const col = colliderFor(RAPIER, shape, { fixed });
      col.setFriction(0.55);
      col.setRestitution(0);
      if (!fixed) col.setDensity(0.0012);
      world.createCollider(col, body);
    } else if (!fixed) {
      const col = RAPIER.ColliderDesc.cuboid(1, 1, 1);
      col.setDensity(0.001);
      world.createCollider(col, body);
    }
    let joint = null;
    if (slide) {
      const data = RAPIER.JointData.prismatic(
        { x: pos.x, y: pos.y, z: pos.z },
        { x: 0, y: 0, z: 0 },
        { x: slide.axis.x, y: slide.axis.y, z: slide.axis.z }
      );
      joint = world.createImpulseJoint(data, rail, body, true);
      joint.setLimits(0, slide.travel);
      joint.setContactsEnabled(true);
      if (!slide.coast) joint.configureMotorPosition(0, 400, 60);
    }
    let linked = false;
    if (item.hinge) {
      const parent = actors.find((a) => a.mesh === item.hinge.parent)?.body || rail;
      const hinge = world.createImpulseJoint(
        RAPIER.JointData.revolute(item.hinge.anchor1, item.hinge.anchor2, item.hinge.axis),
        parent,
        body,
        true
      );
      if (item.hinge.min != null) hinge.setLimits(item.hinge.min, item.hinge.max);
      linked = true;
    }
    if (item.balls) {
      for (const ball of item.balls) {
        const parent = actors.find((a) => a.mesh === ball.parent)?.body;
        if (!parent) continue;
        world.createImpulseJoint(
          RAPIER.JointData.spherical(ball.anchor1, ball.anchor2),
          parent,
          body,
          true
        );
      }
      linked = true;
    }
    actors.push({ mesh, body, fixed, slide, joint, linked });
  }

  let grab = null;
  let acc = 0;

  function sync() {
    for (const actor of actors) {
      if (actor.fixed) continue;
      const t = actor.body.translation();
      const r = actor.body.rotation();
      actor.mesh.position.set(t.x, t.y, t.z);
      actor.mesh.quaternion.set(r.x, r.y, r.z, r.w);
    }
  }

  function step(dt) {
    if (grab?.next) grab.actor.body.setNextKinematicTranslation(grab.next);
    chaseSlides();
    acc += Math.min(Math.max(dt, 0), 0.05);
    let n = 0;
    while (acc >= 1 / 60 && n < 8) {
      world.step();
      acc -= 1 / 60;
      n += 1;
    }
    sync();
  }

  function slideTravel(actor, point) {
    const t = point.clone().sub(actor.slide.home).dot(actor.slide.axis);
    return Math.max(0, Math.min(actor.slide.travel, t));
  }

  function holdSlide(actor, travel) {
    actor.command = Math.max(0, Math.min(actor.slide.travel, travel));
    actor.joint.configureMotorPosition(actor.command, 2e5, 2e4);
  }

  function chaseSlides() {
    for (const actor of actors) {
      if (!actor.slide || actor.slide.coast || actor.command == null) continue;
      const cur = actor.body.translation();
      const have = (cur.x - actor.slide.home.x) * actor.slide.axis.x
        + (cur.y - actor.slide.home.y) * actor.slide.axis.y
        + (cur.z - actor.slide.home.z) * actor.slide.axis.z;
      const err = actor.command - have;
      const speed = Math.max(-2400, Math.min(2400, err * 60));
      actor.body.setLinvel({
        x: actor.slide.axis.x * speed,
        y: actor.slide.axis.y * speed,
        z: actor.slide.axis.z * speed,
      }, true);
      actor.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    }
  }

  function begin(mesh, point, raycaster, pointer) {
    const actor = actors.find((a) => a.mesh === mesh && !a.fixed);
    if (!actor) return false;
    if (actor.slide?.coast) {
      const axis = actor.slide.axis;
      const view = raycaster.ray.direction.clone().normalize();
      const side = new THREE.Vector3().crossVectors(axis, view);
      if (side.lengthSq() < 1e-8) side.set(1, 0, 0);
      side.normalize();
      const normal = new THREE.Vector3().crossVectors(side, axis).normalize();
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, point);
      grab = {
        actor,
        coast: true,
        plane,
        travel: slideTravel(actor, point),
        startTravel: slideTravel(actor, point),
        clientY: pointer?.clientY,
        lastTime: performance.now(),
      };
      actor.body.wakeUp();
      return true;
    }
    if (actor.linked) {
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
        raycaster.ray.direction.clone().normalize(),
        point
      );
      grab = { actor, linked: true, plane, last: point.clone(), lastTime: performance.now() };
      actor.body.wakeUp();
      return true;
    }
    if (actor.slide) {
      const axis = actor.slide.axis;
      const view = raycaster.ray.direction.clone().normalize();
      const side = new THREE.Vector3().crossVectors(axis, view);
      if (side.lengthSq() < 1e-8) side.set(1, 0, 0);
      side.normalize();
      const normal = new THREE.Vector3().crossVectors(side, axis).normalize();
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, point);
      grab = { actor, slide: true, plane, travel: slideTravel(actor, point) };
      holdSlide(actor, grab.travel);
      actor.body.wakeUp();
      return true;
    }
    const t = actor.body.translation();
    const r = actor.body.rotation();
    const inv = new THREE.Quaternion(r.x, r.y, r.z, r.w).invert();
    const local = point.clone().sub(new THREE.Vector3(t.x, t.y, t.z)).applyQuaternion(inv);
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
      raycaster.ray.direction.clone().normalize(),
      point
    );
    actor.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
    actor.body.wakeUp();
    grab = {
      actor,
      local,
      plane,
      next: { x: t.x, y: t.y, z: t.z },
      last: point.clone(),
      lastTime: performance.now(),
      vel: new THREE.Vector3(),
    };
    return true;
  }

  function setSlide(mesh, travel) {
    const actor = actors.find((a) => a.mesh === mesh && a.slide);
    if (!actor) return;
    holdSlide(actor, Math.max(0, Math.min(actor.slide.travel, travel)));
  }

  function move(raycaster, pointer) {
    if (!grab) return;
    const p = new THREE.Vector3();
    if (grab.coast) {
      const now = performance.now();
      const dt = Math.max(0.016, (now - grab.lastTime) / 1000);
      grab.lastTime = now;
      let target = grab.travel;
      if (pointer && grab.clientY == null) grab.clientY = pointer.clientY;
      if (pointer && grab.clientY != null) {
        const lifted = (grab.clientY - pointer.clientY) * 0.42;
        target = Math.max(0, Math.min(grab.actor.slide.travel, grab.startTravel + lifted));
        grab.travel = target;
      }
      const cur = grab.actor.body.translation();
      const have = (cur.x - grab.actor.slide.home.x) * grab.actor.slide.axis.x
        + (cur.y - grab.actor.slide.home.y) * grab.actor.slide.axis.y
        + (cur.z - grab.actor.slide.home.z) * grab.actor.slide.axis.z;
      const speed = Math.max(-1400, Math.min(1400, (target - have) * 14));
      const axis = grab.actor.slide.axis;
      grab.actor.body.setLinvel({ x: axis.x * speed, y: axis.y * speed, z: axis.z * speed }, true);
      return;
    }
    if (grab.linked) {
      if (!raycaster.ray.intersectPlane(grab.plane, p)) return;
      const now = performance.now();
      const dt = Math.max(0.016, (now - grab.lastTime) / 1000);
      grab.lastTime = now;
      const vel = p.clone().sub(grab.last).multiplyScalar(1 / dt);
      grab.last.copy(p);
      const speed = vel.length();
      if (speed > 2000) vel.multiplyScalar(2000 / speed);
      const mass = grab.actor.body.mass?.() || 1;
      const scale = mass * 0.7;
      grab.actor.body.applyImpulseAtPoint(
        { x: vel.x * scale, y: vel.y * scale, z: vel.z * scale },
        { x: p.x, y: p.y, z: p.z },
        true
      );
      return;
    }
    if (grab.slide) {
      if (!raycaster.ray.intersectPlane(grab.plane, p)) return;
      grab.travel = slideTravel(grab.actor, p);
      holdSlide(grab.actor, grab.travel);
      return;
    }
    if (!raycaster.ray.intersectPlane(grab.plane, p)) return;
    const now = performance.now();
    const dt = Math.max(0.016, (now - grab.lastTime) / 1000);
    grab.vel.copy(p).sub(grab.last).multiplyScalar(1 / dt);
    grab.last.copy(p);
    grab.lastTime = now;
    const r = grab.actor.body.rotation();
    const q = new THREE.Quaternion(r.x, r.y, r.z, r.w);
    const offset = grab.local.clone().applyQuaternion(q);
    grab.next = { x: p.x - offset.x, y: p.y - offset.y, z: p.z - offset.z };
    grab.actor.body.setNextKinematicTranslation(grab.next);
  }

  function end() {
    if (!grab) return;
    if (grab.slide) {
      holdSlide(grab.actor, grab.travel);
      grab = null;
      return;
    }
    if (grab.coast || grab.linked) {
      grab = null;
      return;
    }
    const body = grab.actor.body;
    const v = grab.vel.clone();
    if (v.length() > 2500) v.multiplyScalar(2500 / v.length());
    body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    body.setLinvel({ x: v.x, y: v.y, z: v.z }, true);
    const center = body.translation();
    const rx = grab.last.x - center.x;
    const ry = grab.last.y - center.y;
    const spin = (rx * v.y - ry * v.x) / (rx * rx + ry * ry + 40);
    body.setAngvel({ x: 0, y: 0, z: Math.max(-12, Math.min(12, spin)) }, true);
    grab = null;
  }

  function restore() {
    end();
    for (let i = 0; i < actors.length; i++) {
      const actor = actors[i];
      const pose = saved[i];
      actor.mesh.position.copy(pose.position);
      actor.mesh.quaternion.copy(pose.quaternion);
      actor.body.setTranslation({ x: pose.position.x, y: pose.position.y, z: pose.position.z }, true);
      actor.body.setRotation({
        x: pose.quaternion.x, y: pose.quaternion.y, z: pose.quaternion.z, w: pose.quaternion.w,
      }, true);
      actor.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      actor.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      if (!actor.fixed) actor.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
      if (actor.slide) holdSlide(actor, 0);
    }
    sync();
  }

  function free() {
    grab = null;
    world.free();
  }

  return { step, begin, move, end, restore, free, setSlide };
}
