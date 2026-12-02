#!/usr/bin/env python3
"""Assembled print-in-place samurai pass for Robot M (v4).

Restores the creator's nested bed pose from plates/robot+M.3mf, then unions
blocky samurai armor onto the head, torso, limb, foot, and chest shells so the
print-in-place joint gaps stay open. Writes one selectable STL per shell plus a
combined print-in-place mesh for the plate.

Print rules (Bambu Lab X2D, 0.4 mm nozzle):
    flat face on the bed, overhangs at 45 degrees, lean profile.
"""

from __future__ import annotations

import sys
from pathlib import Path

import manifold3d as m3d
import numpy as np
import trimesh

HERE = Path(__file__).resolve().parent
STL = HERE / "stl"
PLATES = HERE / "plates"
VERSION = 4
N = 48

# Creator shell index in robot+M.3mf -> part stem used by the desk.
SHELL_NAMES = {
    11: "m",
    13: "m 2",
    0: "m 3",
    14: "m 4",
    17: "m 5",
    3: "m 6",
    4: "m 7",
    18: "m 8",
    15: "m 9",
    1: "m 10",
    6: "m 11",
    20: "m 12",
    9: "m 13",
    7: "m 14",
    21: "m 15",
    2: "m 16",
    16: "m 17",
    5: "m 18",
    19: "m 19",
    22: "m 20",
    8: "m 21",
    10: "m 22",
    12: "m 23",
}

COLORS = ["#3f7fbf", "#e07a3d", "#3aa36b", "#d05a5a", "#8a6fd0", "#c9a227", "#8a9096"]


def box(size, center):
    return m3d.Manifold.cube(list(size), True).translate(list(center))


def batch_add(parts):
    parts = [p for p in parts if p is not None and not p.is_empty()]
    return m3d.Manifold.batch_boolean(parts, m3d.OpType.Add)


def as_manifold(mesh: trimesh.Trimesh) -> m3d.Manifold:
    man = m3d.Manifold(
        m3d.Mesh(mesh.vertices.astype("float32"), mesh.faces.astype("uint32"))
    )
    if man.status().name != "NoError" or man.is_empty():
        raise RuntimeError(f"shell is not a usable manifold ({man.status().name})")
    return man


def to_trimesh(man: m3d.Manifold) -> trimesh.Trimesh:
    raw = man.to_mesh()
    verts = np.asarray(raw.vert_properties, dtype=np.float64)[:, :3]
    faces = np.asarray(raw.tri_verts, dtype=np.int64)
    return trimesh.Trimesh(vertices=verts, faces=faces, process=False)


def write_mesh(path: Path, mesh: trimesh.Trimesh) -> None:
    verts = np.asarray(mesh.vertices, dtype=np.float64)
    faces = np.asarray(mesh.faces, dtype=np.int64)
    zmin = float(verts[:, 2].min())
    if abs(zmin) > 1e-6:
        verts = verts.copy()
        verts[:, 2] -= zmin
    trimesh.Trimesh(vertices=verts, faces=faces, process=False).export(path)


def kabuto_extras(bounds) -> m3d.Manifold:
    """Crest, brow, and shikoro grown off the original head shell."""
    (x0, y0, _z0), (x1, y1, z1) = bounds
    cx = (x0 + x1) / 2
    cy = (y0 + y1) / 2
    brow = box([x1 - x0 - 2.0, 3.0, 2.6], [cx, y0 + 2.2, z1 - 1.4])
    crest = []
    for sign in (-1.0, 1.0):
        crest.append(m3d.Manifold.hull_points(np.array([
            [cx + sign * 0.2, y0 + 0.8, z1 - 1.0], [cx + sign * 1.4, y0 + 0.8, z1 - 1.0],
            [cx + sign * 0.2, y0 + 2.4, z1 - 1.0], [cx + sign * 1.4, y0 + 2.4, z1 - 1.0],
            [cx + sign * 4.2, y0 + 0.8, z1 + 5.0], [cx + sign * 5.4, y0 + 0.8, z1 + 5.0],
            [cx + sign * 4.2, y0 + 2.4, z1 + 5.0], [cx + sign * 5.4, y0 + 2.4, z1 + 5.0],
        ], dtype=np.float64)))
    crest.append(box([2.0, 2.0, 5.5], [cx, y0 + 1.6, z1 + 2.0]))
    flaps = []
    for sx in (x0 - 1.2, x1 - 1.8):
        flaps.append(box([3.0, 6.5, 5.5], [sx + 1.5, cy + 0.8, z1 - 2.0]))
    shikoro = []
    for i, (dy, h) in enumerate([(y1 + 0.2, 3.6), (y1 + 1.6, 2.8), (y1 + 3.0, 2.0)]):
        w = (x1 - x0) + i * 2.0
        shikoro.append(box([w, 1.8, h], [cx, dy, h / 2]))
        shikoro.append(m3d.Manifold.hull_points(np.array([
            [cx - w / 2, dy - 0.9, h], [cx + w / 2, dy - 0.9, h],
            [cx - w / 2, dy + 0.9, h], [cx + w / 2, dy + 0.9, h],
            [cx - w / 2 - 1.2, dy - 0.9, h + 1.2], [cx + w / 2 + 1.2, dy - 0.9, h + 1.2],
            [cx - w / 2 - 1.2, dy + 0.9, h + 1.2], [cx + w / 2 + 1.2, dy + 0.9, h + 1.2],
        ], dtype=np.float64)))
    return batch_add([brow, *crest, *flaps, *shikoro])


def torso_extras(bounds) -> m3d.Manifold:
    (x0, y0, _z0), (x1, y1, z1) = bounds
    cx = (x0 + x1) / 2
    cy = (y0 + y1) / 2
    ridges = [box([x1 - x0 - 4.0, 1.8, 1.2], [cx, y0 + 1.2, z]) for z in (3.0, 5.0, 7.0, 9.0)]
    skirts = []
    for x in (cx - 8.0, cx - 2.7, cx + 2.7, cx + 8.0):
        skirts.append(box([4.2, 3.6, 5.5], [x, y1 - 2.0, 2.8]))
        skirts.append(m3d.Manifold.hull_points(np.array([
            [x - 2.1, y1 - 4.0, 5.5], [x + 2.1, y1 - 4.0, 5.5],
            [x - 2.1, y1 - 0.4, 5.5], [x + 2.1, y1 - 0.4, 5.5],
            [x - 2.1, y1 - 4.0, 6.8], [x + 2.1, y1 - 4.0, 6.8],
            [x - 2.1, y1 + 0.8, 6.8], [x + 2.1, y1 + 0.8, 6.8],
        ], dtype=np.float64)))
    shoulders = box([x1 - x0 + 1.5, 8.0, 3.5], [cx, y0 + 4.0, z1 - 0.4])
    return batch_add([*ridges, *skirts, shoulders])


def sode_extras(bounds, outward: str) -> m3d.Manifold:
    (x0, y0, _z0), (x1, y1, z1) = bounds
    cy = (y0 + y1) / 2
    plates = []
    # Anchor a plate that overlaps the limb shell, then stack outward sode layers.
    if outward == "+x":
        plates.append(box([3.0, y1 - y0 - 1.2, 4.0], [x1 - 1.0, cy, 4.0]))
        base = x1 - 1.2
        for i, (dx, z, h) in enumerate([(0.0, 0.2, 3.8), (1.6, 3.6, 3.8), (3.2, 7.0, 4.2)]):
            w = (y1 - y0) - 1.0 - i * 0.4
            plates.append(box([2.0, w, h], [base + dx + 1.0, cy, z + h / 2]))
        # Tip overlaps the top plate (ends ~11.2) so it stays one body.
        plates.append(m3d.Manifold.hull_points(np.array([
            [base + 3.0, cy - 2.8, 10.4], [base + 5.0, cy - 2.8, 10.4],
            [base + 3.0, cy + 2.8, 10.4], [base + 5.0, cy + 2.8, 10.4],
            [base + 3.0, cy - 2.8, z1 + 1.0], [base + 3.0, cy + 2.8, z1 + 1.0],
        ], dtype=np.float64)))
    else:
        plates.append(box([3.0, y1 - y0 - 1.2, 4.0], [x0 + 1.0, cy, 4.0]))
        base = x0 + 1.2
        for i, (dx, z, h) in enumerate([(0.0, 0.2, 3.8), (-1.6, 3.6, 3.8), (-3.2, 7.0, 4.2)]):
            w = (y1 - y0) - 1.0 - i * 0.4
            plates.append(box([2.0, w, h], [base + dx - 1.0, cy, z + h / 2]))
        plates.append(m3d.Manifold.hull_points(np.array([
            [base - 5.0, cy - 2.8, 10.4], [base - 3.0, cy - 2.8, 10.4],
            [base - 5.0, cy + 2.8, 10.4], [base - 3.0, cy + 2.8, 10.4],
            [base - 3.0, cy - 2.8, z1 + 1.0], [base - 3.0, cy + 2.8, z1 + 1.0],
        ], dtype=np.float64)))
    return batch_add(plates)


def foot_extras(bounds, mirror: bool) -> m3d.Manifold:
    (x0, y0, _z0), (x1, y1, _z1) = bounds
    cx = (x0 + x1) / 2
    cy = (y0 + y1) / 2
    toe_y = y1 - 1.6 if not mirror else y0 + 1.6
    toe = box([x1 - x0 - 4.0, 3.0, 3.4], [cx, toe_y, 2.8])
    sides = batch_add([
        box([1.8, y1 - y0 - 6.0, 4.5], [x0 + 1.2, cy, 4.0]),
        box([1.8, y1 - y0 - 6.0, 4.5], [x1 - 1.2, cy, 4.0]),
    ])
    ridge = box([x1 - x0 - 3.0, 1.4, 1.4], [cx, cy, 3.2])
    return batch_add([toe, sides, ridge])


def chest_extras(bounds) -> m3d.Manifold:
    (x0, y0, _z0), (x1, y1, z1) = bounds
    cx = (x0 + x1) / 2
    cy = (y0 + y1) / 2
    return batch_add([
        box([12.0, 2.2, 7.5], [cx, y0 + 0.9, 4.8]),
        box([3.2, 4.5, 3.6], [x0 + 2.0, cy, z1 - 0.2]),
        box([3.2, 4.5, 3.6], [x1 - 2.0, cy, z1 - 0.2]),
        m3d.Manifold.hull_points(np.array([
            [x0 + 0.4, cy - 2.2, z1 + 0.8], [x0 + 3.6, cy - 2.2, z1 + 0.8],
            [x0 + 0.4, cy + 2.2, z1 + 0.8], [x0 + 3.6, cy + 2.2, z1 + 0.8],
            [x0 + 0.4, cy - 2.2, z1 + 3.0], [x0 + 0.4, cy + 2.2, z1 + 3.0],
        ], dtype=np.float64)),
        m3d.Manifold.hull_points(np.array([
            [x1 - 3.6, cy - 2.2, z1 + 0.8], [x1 - 0.4, cy - 2.2, z1 + 0.8],
            [x1 - 3.6, cy + 2.2, z1 + 0.8], [x1 - 0.4, cy + 2.2, z1 + 0.8],
            [x1 - 0.4, cy - 2.2, z1 + 3.0], [x1 - 0.4, cy + 2.2, z1 + 3.0],
        ], dtype=np.float64)),
    ])


def katana_blade(x0, y0) -> m3d.Manifold:
    length = 44.45
    thick = 1.8
    body = box([36.0, thick, 3.2], [x0 + 18.0, y0 + thick / 2, 1.6])
    tip = m3d.Manifold.hull_points(np.array([
        [x0 + 36.0, y0, 0.0], [x0 + 36.0, y0 + thick, 0.0],
        [x0 + 36.0, y0, 3.2], [x0 + 36.0, y0 + thick, 3.2],
        [x0 + length, y0, 0.0], [x0 + length, y0 + thick, 0.0],
        [x0 + length, y0 + thick / 2, 1.5],
    ], dtype=np.float64))
    spine = box([34.0, 0.7, 0.8], [x0 + 18.0, y0 + thick / 2, 3.2])
    tsuba = box([2.6, 5.2, 5.0], [x0 + 3.2, y0 + thick / 2, 2.5])
    hilt = box([6.5, thick + 0.6, 2.6], [x0 + 3.2, y0 + thick / 2, 1.3])
    return batch_add([body, tip, spine, tsuba, hilt])


def armor_union(base: m3d.Manifold, extras: m3d.Manifold, label: str) -> m3d.Manifold:
    out = base + extras
    if out.status().name != "NoError" or out.is_empty():
        raise RuntimeError(f"{label} armor union failed: {out.status().name}")
    return out


def load_creator_shells() -> list[trimesh.Trimesh]:
    path = PLATES / "robot+M.3mf"
    mesh = trimesh.load(path, force="mesh")
    if isinstance(mesh, trimesh.Scene):
        mesh = trimesh.util.concatenate(tuple(mesh.geometry.values()))
    shells = list(mesh.split(only_watertight=False))
    if len(shells) != 23:
        raise RuntimeError(f"expected 23 creator shells, got {len(shells)}")
    return shells


def main():
    shells = load_creator_shells()
    armored: dict[str, trimesh.Trimesh] = {}

    for index, name in SHELL_NAMES.items():
        mesh = shells[index]
        man = as_manifold(mesh)
        bounds = mesh.bounds
        if name == "m":
            man = armor_union(man, kabuto_extras(bounds), name)
        elif name == "m 2":
            man = armor_union(man, torso_extras(bounds), name)
        elif name == "m 7":
            man = armor_union(man, sode_extras(bounds, outward="+x"), name)
        elif name == "m 8":
            man = armor_union(man, sode_extras(bounds, outward="-x"), name)
        elif name == "m 14":
            man = armor_union(man, foot_extras(bounds, mirror=False), name)
        elif name == "m 15":
            man = armor_union(man, foot_extras(bounds, mirror=True), name)
        elif name == "m 11":
            man = armor_union(man, chest_extras(bounds), name)
        armored[name] = to_trimesh(man)

    # Katana sits beside the assembled robot, still on the bed.
    robot_hi = np.max([m.bounds[1] for m in armored.values()], axis=0)
    robot_lo = np.min([m.bounds[0] for m in armored.values()], axis=0)
    katana = to_trimesh(katana_blade(float(robot_hi[0] + 8.0), float(robot_lo[1] + 8.0)))
    armored["katana"] = katana

    STL.mkdir(parents=True, exist_ok=True)
    for old in STL.glob("*.stl"):
        old.unlink()

    order = [SHELL_NAMES[i] for i in sorted(SHELL_NAMES)] + ["katana"]
    written = []
    for name in order:
        dest = STL / f"{name} v{VERSION}.stl"
        write_mesh(dest, armored[name])
        written.append(dest)
        b = armored[name].bounds
        print(f"wrote {dest.name}  ext={(b[1]-b[0]).round(2).tolist()}  c={((b[0]+b[1])/2).round(2).tolist()}")

    # One print-in-place mesh: robot shells only (joints stay open). Katana is separate.
    robot_meshes = [armored[name] for name in order if name != "katana"]
    combined = trimesh.util.concatenate(robot_meshes)
    pip_path = STL / f"print in place v{VERSION}.stl"
    write_mesh(pip_path, combined)
    print(f"wrote {pip_path.name}  bodies={len(combined.split(only_watertight=False))}  "
          f"ext={(combined.bounds[1]-combined.bounds[0]).round(2).tolist()}")

    print(f"done v{VERSION}: {len(written)} parts + print-in-place")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:  # noqa: BLE001
        print(f"failed: {exc}", file=sys.stderr)
        sys.exit(1)
