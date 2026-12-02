#!/usr/bin/env python3
"""Blocky samurai armor pass for Robot M creator-file meshes (v3).

Most creator shells are not manifold (print-in-place joint gaps), so the
head, torso, limb armor, and feet are remade as clean solids in the same
bed pose. The one manifold shell (m 11) keeps its joints and gets armor
unioned on. A katana accessory is added beside the plate.

Print rules (Bambu Lab X2D, 0.4 mm nozzle):
  flat face on the bed, overhangs at 45 degrees, lean profile.
"""

from __future__ import annotations

import shutil
from pathlib import Path

import manifold3d as m3d
import numpy as np
import trimesh

HERE = Path(__file__).resolve().parent
STL = HERE / "stl"
VERSION = 3
SRC_VERSION = 2
N = 48


def box(size, center):
    return m3d.Manifold.cube(list(size), True).translate(list(center))


def batch_add(parts):
    parts = [p for p in parts if p is not None and not p.is_empty()]
    return m3d.Manifold.batch_boolean(parts, m3d.OpType.Add)


def load_manifold(path: Path) -> m3d.Manifold:
    mesh = trimesh.load(path, force="mesh")
    man = m3d.Manifold(
        m3d.Mesh(mesh.vertices.astype("float32"), mesh.faces.astype("uint32"))
    )
    if man.status().name != "NoError" or man.is_empty():
        raise RuntimeError(f"{path.name} is not a usable manifold ({man.status().name})")
    return man


def write_manifold(path: Path, man: m3d.Manifold) -> None:
    raw = man.to_mesh()
    verts = np.asarray(raw.vert_properties, dtype=np.float64)[:, :3]
    faces = np.asarray(raw.tri_verts, dtype=np.int64)
    zmin = float(verts[:, 2].min())
    if abs(zmin) > 1e-6:
        verts = verts.copy()
        verts[:, 2] -= zmin
    trimesh.Trimesh(vertices=verts, faces=faces, process=False).export(path)


def kabuto_head():
    """m v2 bed pose: x 8-24, y 8-20, z 0-12.8."""
    x0, y0 = 8.0, 8.0
    cx, cy = 16.0, 14.0
    skull = box([14.0, 10.0, 9.5], [cx, cy, 4.75])
    jaw = box([12.0, 5.0, 4.0], [cx, cy - 1.5, 2.0])
    brow = box([12.5, 3.2, 3.0], [cx, y0 + 2.0, 8.0])
    brow_ramp = m3d.Manifold.hull_points(np.array([
        [cx - 6.0, y0 + 0.4, 5.5], [cx + 6.0, y0 + 0.4, 5.5],
        [cx - 6.0, y0 + 3.6, 5.5], [cx + 6.0, y0 + 3.6, 5.5],
        [cx - 6.0, y0 + 0.4, 8.5], [cx + 6.0, y0 + 0.4, 8.5],
        [cx - 6.0, y0 + 3.6, 8.5], [cx + 6.0, y0 + 3.6, 8.5],
    ], dtype=np.float64))
    visor = box([9.5, 1.4, 2.0], [cx, y0 + 0.9, 6.2])
    hubs = batch_add([
        m3d.Manifold.cylinder(3.4, 2.3, 2.3, N).rotate([90, 0, 0]).translate([x0 + 0.4, cy, 5.0]),
        m3d.Manifold.cylinder(3.4, 2.3, 2.3, N).rotate([90, 0, 0]).translate([x0 + 15.6, cy, 5.0]),
    ])
    flaps = []
    for sx in (x0 - 1.0, x0 + 13.6):
        flaps.append(box([3.0, 7.0, 6.5], [sx + 1.5, cy + 1.0, 6.5]))
        flaps.append(box([2.0, 5.0, 3.0], [sx + 1.5, cy + 3.5, 10.5]))
    crest = []
    for sign in (-1.0, 1.0):
        crest.append(m3d.Manifold.hull_points(np.array([
            [cx + sign * 0.3, y0 + 0.6, 9.0], [cx + sign * 1.5, y0 + 0.6, 9.0],
            [cx + sign * 0.3, y0 + 2.4, 9.0], [cx + sign * 1.5, y0 + 2.4, 9.0],
            [cx + sign * 4.5, y0 + 0.6, 15.0], [cx + sign * 5.7, y0 + 0.6, 15.0],
            [cx + sign * 4.5, y0 + 2.4, 15.0], [cx + sign * 5.7, y0 + 2.4, 15.0],
        ], dtype=np.float64)))
    crest.append(box([2.0, 2.0, 6.5], [cx, y0 + 1.5, 12.5]))
    shikoro = []
    for i, (dy, h) in enumerate([(7.6, 4.0), (9.0, 3.2), (10.4, 2.4)]):
        w = 13.0 + i * 2.2
        shikoro.append(box([w, 2.0, h], [cx, y0 + dy, h / 2]))
        shikoro.append(m3d.Manifold.hull_points(np.array([
            [cx - w / 2, y0 + dy - 1.0, h], [cx + w / 2, y0 + dy - 1.0, h],
            [cx - w / 2, y0 + dy + 1.0, h], [cx + w / 2, y0 + dy + 1.0, h],
            [cx - w / 2 - 1.4, y0 + dy - 1.0, h + 1.4], [cx + w / 2 + 1.4, y0 + dy - 1.0, h + 1.4],
            [cx - w / 2 - 1.4, y0 + dy + 1.0, h + 1.4], [cx + w / 2 + 1.4, y0 + dy + 1.0, h + 1.4],
        ], dtype=np.float64)))
    return batch_add([skull, jaw, brow, brow_ramp, hubs, *flaps, *crest, *shikoro]) - visor


def armored_torso():
    """m 2 v2 bed pose: x 32-56.4, y 8-24.8, z 0-16.2."""
    x0, y0 = 32.0, 8.0
    cx, cy = x0 + 12.2, y0 + 8.4
    core = box([22.0, 14.0, 12.0], [cx, cy, 6.0])
    shoulders = box([24.0, 9.0, 4.5], [cx, y0 + 4.5, 12.0])
    ridges = [box([18.0, 2.0, 1.4], [cx, y0 + 1.4, z]) for z in (3.0, 5.0, 7.0, 9.0)]
    skirts = []
    for x in (cx - 8.0, cx - 2.7, cx + 2.7, cx + 8.0):
        skirts.append(box([4.4, 4.0, 6.0], [x, cy + 3.0, 3.0]))
        skirts.append(m3d.Manifold.hull_points(np.array([
            [x - 2.2, cy + 1.0, 6.0], [x + 2.2, cy + 1.0, 6.0],
            [x - 2.2, cy + 5.0, 6.0], [x + 2.2, cy + 5.0, 6.0],
            [x - 2.2, cy + 1.0, 7.4], [x + 2.2, cy + 1.0, 7.4],
            [x - 2.2, cy + 5.0 + 1.4, 7.4], [x + 2.2, cy + 5.0 + 1.4, 7.4],
        ], dtype=np.float64)))
    neck = m3d.Manifold.cylinder(3.2, 3.2, 3.2, N).translate([cx, cy - 1.0, 12.0])
    return batch_add([core, shoulders, *ridges, *skirts, neck])


def sode_limb(x0, y0, x1, y1, outward="+x"):
    """Blocky forearm/shoulder shell with layered sode plates."""
    cx = (x0 + x1) / 2
    cy = (y0 + y1) / 2
    core = box([x1 - x0 - 0.4, y1 - y0 - 0.4, 11.5], [cx, cy, 5.75])
    peg = m3d.Manifold.cylinder(3.0, 2.0, 2.0, N).rotate([0, 90, 0])
    plates = []
    if outward == "+x":
        peg = peg.translate([x1 - 1.5, cy, 6.0])
        base_x = x1 - 0.8
        for i, (dx, z, h) in enumerate([(0.0, 0.0, 4.0), (1.5, 3.5, 4.0), (3.0, 7.0, 4.0)]):
            w = 7.0 - i * 0.5
            plates.append(box([2.0, w, h], [base_x + dx + 1.0, cy, z + h / 2]))
        plates.append(m3d.Manifold.hull_points(np.array([
            [base_x + 3.0, cy - 3.0, 11.0], [base_x + 5.0, cy - 3.0, 11.0],
            [base_x + 3.0, cy + 3.0, 11.0], [base_x + 5.0, cy + 3.0, 11.0],
            [base_x + 3.0, cy - 3.0, 12.4], [base_x + 3.0, cy + 3.0, 12.4],
        ], dtype=np.float64)))
    else:
        peg = peg.translate([x0 - 1.5, cy, 6.0])
        base_x = x0 + 0.8
        for i, (dx, z, h) in enumerate([(0.0, 0.0, 4.0), (-1.5, 3.5, 4.0), (-3.0, 7.0, 4.0)]):
            w = 7.0 - i * 0.5
            plates.append(box([2.0, w, h], [base_x + dx - 1.0, cy, z + h / 2]))
        plates.append(m3d.Manifold.hull_points(np.array([
            [base_x - 5.0, cy - 3.0, 11.0], [base_x - 3.0, cy - 3.0, 11.0],
            [base_x - 5.0, cy + 3.0, 11.0], [base_x - 3.0, cy + 3.0, 11.0],
            [base_x - 3.0, cy - 3.0, 12.4], [base_x - 3.0, cy + 3.0, 12.4],
        ], dtype=np.float64)))
    return batch_add([core, peg, *plates])


def samurai_foot(x0, y0, mirror=False):
    cx, cy = x0 + 9.65, y0 + 9.65
    sole = box([18.0, 18.0, 3.2], [cx, cy, 1.6])
    vamp = box([14.0, 12.0, 6.0], [cx, cy + (1.5 if not mirror else -1.5), 5.5])
    ankle = box([10.0, 10.0, 5.0], [cx, cy, 9.0])
    toe_y = y0 + (16.5 if not mirror else 2.8)
    toe = box([12.0, 3.5, 4.0], [cx, toe_y, 3.5])
    sides = batch_add([
        box([2.0, 10.0, 5.0], [cx - 8.0, cy, 5.0]),
        box([2.0, 10.0, 5.0], [cx + 8.0, cy, 5.0]),
    ])
    ridge = box([16.0, 1.6, 1.6], [cx, cy, 3.5])
    return batch_add([sole, vamp, ankle, toe, sides, ridge])


def katana_blade(x0, y0):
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


def armor_chest_block(man: m3d.Manifold, bounds):
    (x0, y0, z0), (x1, y1, z1) = bounds
    cx = (x0 + x1) / 2
    cy = (y0 + y1) / 2
    extras = [
        box([12.0, 2.4, 8.0], [cx, y0 + 0.8, 5.0]),
        box([3.5, 5.0, 4.0], [x0 + 2.2, cy, z1 - 0.4]),
        box([3.5, 5.0, 4.0], [x1 - 2.2, cy, z1 - 0.4]),
        m3d.Manifold.hull_points(np.array([
            [x0 + 0.5, cy - 2.5, z1 + 1.0], [x0 + 4.0, cy - 2.5, z1 + 1.0],
            [x0 + 0.5, cy + 2.5, z1 + 1.0], [x0 + 4.0, cy + 2.5, z1 + 1.0],
            [x0 + 0.5, cy - 2.5, z1 + 3.5], [x0 + 0.5, cy + 2.5, z1 + 3.5],
        ], dtype=np.float64)),
        m3d.Manifold.hull_points(np.array([
            [x1 - 4.0, cy - 2.5, z1 + 1.0], [x1 - 0.5, cy - 2.5, z1 + 1.0],
            [x1 - 4.0, cy + 2.5, z1 + 1.0], [x1 - 0.5, cy + 2.5, z1 + 1.0],
            [x1 - 0.5, cy - 2.5, z1 + 3.5], [x1 - 0.5, cy + 2.5, z1 + 3.5],
        ], dtype=np.float64)),
    ]
    return man + batch_add(extras)


def bump_name(name: str, version: int) -> str:
    return name.rsplit(" v", 1)[0] + f" v{version}.stl"


def main():
    src_files = sorted(STL.glob(f"* v{SRC_VERSION}.stl"))
    if not src_files:
        raise SystemExit(f"no v{SRC_VERSION} STLs found")

    m7b = trimesh.load(STL / f"m 7 v{SRC_VERSION}.stl", force="mesh").bounds
    m8b = trimesh.load(STL / f"m 8 v{SRC_VERSION}.stl", force="mesh").bounds
    m14b = trimesh.load(STL / f"m 14 v{SRC_VERSION}.stl", force="mesh").bounds
    m15b = trimesh.load(STL / f"m 15 v{SRC_VERSION}.stl", force="mesh").bounds

    remade = {
        f"m v{SRC_VERSION}.stl": kabuto_head(),
        f"m 2 v{SRC_VERSION}.stl": armored_torso(),
        f"m 7 v{SRC_VERSION}.stl": sode_limb(m7b[0, 0], m7b[0, 1], m7b[1, 0], m7b[1, 1], outward="+x"),
        f"m 8 v{SRC_VERSION}.stl": sode_limb(m8b[0, 0], m8b[0, 1], m8b[1, 0], m8b[1, 1], outward="-x"),
        f"m 14 v{SRC_VERSION}.stl": samurai_foot(m14b[0, 0], m14b[0, 1], mirror=False),
        f"m 15 v{SRC_VERSION}.stl": samurai_foot(m15b[0, 0], m15b[0, 1], mirror=True),
    }

    m11 = load_manifold(STL / f"m 11 v{SRC_VERSION}.stl")
    m11b = trimesh.load(STL / f"m 11 v{SRC_VERSION}.stl", force="mesh").bounds
    remade[f"m 11 v{SRC_VERSION}.stl"] = armor_chest_block(m11, m11b)
    remade["katana NEW"] = katana_blade(40.0, 85.0)

    written = []
    for src in src_files:
        dest = STL / bump_name(src.name, VERSION)
        if src.name in remade:
            man = remade[src.name]
            if man.status().name != "NoError":
                raise RuntimeError(f"{src.name} result not manifold: {man.status().name}")
            write_manifold(dest, man)
            print(f"remade {dest.name}  vol={man.volume():.0f}")
        else:
            shutil.copy2(src, dest)
            print(f"copy   {dest.name}")
        written.append(dest)

    katana_path = STL / f"katana v{VERSION}.stl"
    write_manifold(katana_path, remade["katana NEW"])
    print(f"added  {katana_path.name}  vol={remade['katana NEW'].volume():.0f}")
    written.append(katana_path)

    for src in src_files:
        src.unlink()
    stray = STL / "robot+M.3mf"
    if stray.is_file():
        stray.unlink()

    print(f"wrote {len(written)} STLs at v{VERSION}")


if __name__ == "__main__":
    main()
