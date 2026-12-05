/** Numbered 3D comment pins on the model (mm, model coordinates). */

import * as THREE from "three";
export { emptyPins, pinSummary, readPins } from "./pins-data.js?v=12";

const PIN_COLOR = 0xe10600;
const STEM = 10;
const HEAD = 3.2;

export function createPinLayer(scene) {
  const group = new THREE.Group();
  group.name = "comment-pins";
  scene.add(group);
  return {
    group,
    set(pins) {
      while (group.children.length) {
        const child = group.children.pop();
        disposeObject(child);
      }
      for (const pin of pins || []) group.add(makePinMesh(pin));
    },
    clear() {
      this.set([]);
    },
    dispose() {
      this.clear();
      scene.remove(group);
    },
  };
}

function makePinMesh(pin) {
  const root = new THREE.Group();
  root.name = `pin-${pin.n}`;
  root.position.set(pin.pos[0], pin.pos[1], pin.pos[2]);
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.55, STEM, 10),
    new THREE.MeshStandardMaterial({ color: PIN_COLOR, metalness: 0.05, roughness: 0.45 })
  );
  stem.rotation.x = Math.PI / 2;
  stem.position.z = STEM / 2;
  stem.raycast = () => {};
  root.add(stem);
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(HEAD, 16, 12),
    new THREE.MeshStandardMaterial({ color: PIN_COLOR, metalness: 0.1, roughness: 0.35 })
  );
  head.position.z = STEM + HEAD * 0.35;
  head.raycast = () => {};
  root.add(head);
  const label = spriteLabel(String(pin.n));
  label.position.z = STEM + HEAD + 2.5;
  root.add(label);
  return root;
}

function spriteLabel(text) {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, size, size);
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.42, 0, Math.PI * 2);
  ctx.fillStyle = "#fff8f3";
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = "#e10600";
  ctx.stroke();
  ctx.fillStyle = "#241c16";
  ctx.font = "bold 72px Source Sans 3, Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, size / 2, size / 2 + 4);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(8, 8, 1);
  sprite.raycast = () => {};
  return sprite;
}

function disposeObject(obj) {
  obj.traverse((node) => {
    if (node.geometry) node.geometry.dispose();
    if (node.material) {
      if (node.material.map) node.material.map.dispose();
      node.material.dispose();
    }
  });
}
