/** A six-arm web. Pull the hub and the pushrods splay every arm. Let go and the speed stays in the parts. */

import * as THREE from "three";

const N = 6;
const HINGE_R = 22;
const HINGE_Z = 50;
const LEAN = 8 * Math.PI / 180;
const ARM_LEN = 42;
const KNUCKLE = 18;
const PIN_R = 6;
const COLLAR_Z = 8;
const TRAVEL = 32;

const ARM_GROUP = 0x00010001;
const ROD_GROUP = 0x00020000;

function basis(dx, dy, dz, ax, ay) {
  let zx = -dz * ay;
  let zy = dz * ax;
  let zz = dx * ay - dy * ax;
  const zn = Math.hypot(zx, zy, zz) || 1;
  zx /= zn; zy /= zn; zz /= zn;
  const m00 = dx, m10 = dy, m20 = dz, m01 = ax, m11 = ay, m21 = 0, m02 = zx, m12 = zy, m22 = zz;
  const tr = m00 + m11 + m22;
  let x, y, z, w;
  if (tr > 0) {
    const s = Math.sqrt(tr + 1) * 2;
    w = 0.25 * s; x = (m21 - m12) / s; y = (m02 - m20) / s; z = (m10 - m01) / s;
  } else if (m00 > m11 && m00 > m22) {
    const s = Math.sqrt(1 + m00 - m11 - m22) * 2;
    w = (m21 - m12) / s; x = 0.25 * s; y = (m01 + m10) / s; z = (m02 + m20) / s;
  } else if (m11 > m22) {
    const s = Math.sqrt(1 + m11 - m00 - m22) * 2;
    w = (m02 - m20) / s; x = (m01 + m10) / s; y = 0.25 * s; z = (m12 + m21) / s;
  } else {
    const s = Math.sqrt(1 + m22 - m00 - m11) * 2;
    w = (m10 - m01) / s; x = (m02 + m20) / s; y = (m12 + m21) / s; z = 0.25 * s;
  }
  const n = Math.hypot(x, y, z, w);
  return new THREE.Quaternion(x / n, y / n, z / n, w / n);
}

function quatOf(q) {
  return { x: q.x, y: q.y, z: q.z, w: q.w };
}

export function createWebFidget(scene) {
  const root = new THREE.Group();
  scene.add(root);
  const arms = [];
  const rods = [];

  const postGeo = new THREE.CylinderGeometry(3.2, 3.2, HINGE_Z + 4, 20);
  postGeo.rotateX(Math.PI / 2);
  postGeo.translate(0, 0, (HINGE_Z + 4) / 2);
  const post = new THREE.Mesh(postGeo, new THREE.MeshStandardMaterial({ color: "#243045", roughness: 0.55 }));
  post.userData.kind = "post";
  root.add(post);

  const capGeo = new THREE.CylinderGeometry(5, 5, 4, 24);
  capGeo.rotateX(Math.PI / 2);
  const cap = new THREE.Mesh(capGeo, new THREE.MeshStandardMaterial({ color: "#243045", roughness: 0.45 }));
  cap.position.set(0, 0, HINGE_Z + 2);
  cap.userData.kind = "post";
  root.add(cap);

  const hubGeo = new THREE.CylinderGeometry(9, 9, 8, 28);
  hubGeo.rotateX(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, new THREE.MeshStandardMaterial({ color: "#1f7a6b", roughness: 0.4 }));
  hub.position.set(0, 0, COLLAR_Z);
  hub.userData.kind = "hub";
  root.add(hub);

  const yToZ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);

  for (let i = 0; i < N; i++) {
    const th = (i / N) * Math.PI * 2;
    const c = Math.cos(th);
    const s = Math.sin(th);
    const ax = -s;
    const ay = c;
    const dx = Math.sin(LEAN) * c;
    const dy = Math.sin(LEAN) * s;
    const dz = -Math.cos(LEAN);
    const q = basis(dx, dy, dz, ax, ay);
    const hx = HINGE_R * c;
    const hy = HINGE_R * s;

    const armGeo = new THREE.BoxGeometry(ARM_LEN, 5.6, 3.2);
    armGeo.translate(ARM_LEN / 2, 0, 0);
    armGeo.applyQuaternion(q);
    const arm = new THREE.Mesh(armGeo, new THREE.MeshStandardMaterial({ color: i % 2 ? "#e85d4c" : "#f08a4b", roughness: 0.45 }));
    arm.position.set(hx, hy, HINGE_Z);
    arm.userData.kind = "arm";
    arm.userData.tip = new THREE.Vector3(ARM_LEN, 0, 0).applyQuaternion(q);
    root.add(arm);

    const kLocal = new THREE.Vector3(KNUCKLE, 0, 0).applyQuaternion(q);
    const kWorld = new THREE.Vector3(hx, hy, HINGE_Z).add(kLocal);
    const pin = new THREE.Vector3(PIN_R * c, PIN_R * s, COLLAR_Z);
    const delta = kWorld.clone().sub(pin);
    const len = delta.length();
    const mid = pin.clone().add(kWorld).multiplyScalar(0.5);
    const rodQ = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), delta.clone().normalize());
    const rodGeo = new THREE.BoxGeometry(Math.max(4, len - 4), 1.6, 1.6);
    rodGeo.applyQuaternion(rodQ);
    const rod = new THREE.Mesh(rodGeo, new THREE.MeshStandardMaterial({ color: "#f3e2c4", roughness: 0.5 }));
    rod.position.copy(mid);
    rod.userData.kind = "rod";
    root.add(rod);

    arms.push({
      mesh: arm,
      hinge: {
        parent: post,
        anchor1: { x: hx, y: hy, z: HINGE_Z },
        anchor2: { x: 0, y: 0, z: 0 },
        axis: { x: ax, y: ay, z: 0 },
        min: -0.35,
        max: 1.25,
      },
      colliders: [{
        half: [ARM_LEN / 2, 2.8, 1.6],
        pos: [kLocal.x * (ARM_LEN / 2) / KNUCKLE, kLocal.y * (ARM_LEN / 2) / KNUCKLE, kLocal.z * (ARM_LEN / 2) / KNUCKLE],
        rot: quatOf(q),
        density: 0.001,
        friction: 0.45,
        restitution: 0.04,
        groups: ARM_GROUP,
      }],
      balls: null,
      kLocal,
    });
    // The arm collider center is halfway along the arm, which is (ARM_LEN/2) / KNUCKLE times the knuckle local vector.
    rods.push({
      mesh: rod,
      len,
      rodQ,
      kLocal,
      arm: arm,
      pinLocal: { x: pin.x, y: pin.y, z: 0 },
      rodToArm: { x: (kWorld.x - mid.x), y: (kWorld.y - mid.y), z: (kWorld.z - mid.z) },
      rodToPin: { x: pin.x - mid.x, y: pin.y - mid.y, z: pin.z - mid.z },
    });
  }

  const items = [
    {
      mesh: post,
      fixed: true,
      gravity: 0,
      colliders: [{ kind: "cylinder", half: (HINGE_Z + 4) / 2, radius: 3.2, pos: [0, 0, (HINGE_Z + 4) / 2], rot: quatOf(yToZ), groups: 0x00040000 }],
    },
    {
      mesh: hub,
      gravity: 0,
      linearDamping: 0.4,
      angularDamping: 0.9,
      slide: { axis: [0, 0, 1], travel: TRAVEL, home: [0, 0, COLLAR_Z], coast: true },
      colliders: [{
        kind: "cylinder", half: 4, radius: 9, rot: quatOf(yToZ), density: 0.003, friction: 0.3,
      }],
    },
  ];

  for (const arm of arms) {
    const mid = new THREE.Vector3(ARM_LEN / 2, 0, 0).applyQuaternion(
      new THREE.Quaternion(arm.colliders[0].rot.x, arm.colliders[0].rot.y, arm.colliders[0].rot.z, arm.colliders[0].rot.w)
    );
    arm.colliders[0].pos = [mid.x, mid.y, mid.z];
    items.push({
      mesh: arm.mesh,
      hinge: arm.hinge,
      colliders: arm.colliders,
      angularDamping: 0.35,
      linearDamping: 0.15,
    });
  }
  for (const rod of rods) {
    items.push({
      mesh: rod.mesh,
      gravity: 0,
      angularDamping: 1.5,
      linearDamping: 0.2,
      colliders: [{ half: [2, 0.7, 0.7], density: 0.001, groups: ROD_GROUP }],
      balls: [
        { parent: rod.arm, anchor1: { x: rod.kLocal.x, y: rod.kLocal.y, z: rod.kLocal.z }, anchor2: rod.rodToArm },
        { parent: hub, anchor1: rod.pinLocal, anchor2: rod.rodToPin },
      ],
    });
  }

  function stats() {
    const radii = arms.map((arm) => {
      const p = arm.mesh.userData.tip.clone().applyQuaternion(arm.mesh.quaternion).add(arm.mesh.position);
      return Math.hypot(p.x, p.y);
    });
    const mean = radii.reduce((s, v) => s + v, 0) / radii.length;
    return {
      hub: hub.position.z,
      reach: mean,
      spread: Math.max(...radii) - Math.min(...radii),
    };
  }

  return {
    root,
    items,
    meshes: [hub, ...arms.map((a) => a.mesh)],
    stats,
  };
}
