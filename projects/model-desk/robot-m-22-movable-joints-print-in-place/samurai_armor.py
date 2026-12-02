#!/usr/bin/env python3
"""Assembled print-in-place robotic-samurai pass for Robot M (v5).

Restores the creator's nested bed pose from plates/robot+M.3mf, then unions
clean blocky samurai armor onto the head, torso, limb, foot, and chest shells
so the print-in-place joint gaps stay open. Armor is solid boxes and full
45-degree wedges only — no knife-edge hulls or floating scraps.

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
VERSION = 5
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


def box(size, center):
    return m3d.Manifold.cube(list(size), True).translate(list(center))


def batch_add(parts):
    parts = [p for p in parts if p is not None and not p.is_empty()]
    return m3d.Manifold.batch_boolean(parts, m3d.OpType.Add)


def wedge45(x0, x1, y0, y1, z0, z1, flare_y=0.0, flare_x=0.0):
    """Solid 45° flare with a full rectangular top face (never a knife edge)."""
    top_y0 = y0 - flare_y
    top_y1 = y1 + flare_y
    top_x0 = x0 - flare_x
    top_x1 = x1 + flare_x
    return m3d.Manifold.hull_points(np.array([
        [x0, y0, z0], [x1, y0, z0], [x0, y1, z0], [x1, y1, z0],
        [top_x0, top_y0, z1], [top_x1, top_y0, z1],
        [top_x0, top_y1, z1], [top_x1, top_y1, z1],
    ], dtype=np.float64))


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
    """Kabuto: bold kuwagata crest, menpo, fukigaeshi, stepped shikoro."""
    (x0, y0, _z0), (x1, y1, z1) = bounds
    cx = (x0 + x1) / 2
    cy = (y0 + y1) / 2
    w = x1 - x0

    crown = box([w + 2.5, y1 - y0 + 0.5, 4.0], [cx, cy, z1 - 0.2])
    brow = box([w + 0.5, 3.6, 3.4], [cx, y0 + 1.8, z1 - 0.6])
    face = box([w - 2.0, 2.8, 5.5], [cx, y0 + 1.2, 5.5])
    visor = box([9.0, 1.8, 2.0], [cx, y0 + 0.6, 6.5])

    # Bold kuwagata: stair out ≤ rise so overhangs stay ≤45°.
    post = box([3.0, 3.0, 9.0], [cx, y0 + 1.6, z1 + 3.2])
    horns = []
    for sign in (-1.0, 1.0):
        for ox, oz, h in [
            (2.2, 0.8, 4.0),
            (4.4, 3.3, 4.0),
            (6.6, 5.8, 4.0),
            (8.4, 8.3, 3.5),
        ]:
            horns.append(box([2.6, 2.8, h], [cx + sign * ox, y0 + 1.6, z1 + oz + h / 2]))
        horns.append(m3d.Manifold.hull_points(np.array([
            [cx + sign * 7.1, y0 + 0.2, z1 + 11.0], [cx + sign * 9.7, y0 + 0.2, z1 + 11.0],
            [cx + sign * 7.1, y0 + 3.0, z1 + 11.0], [cx + sign * 9.7, y0 + 3.0, z1 + 11.0],
            [cx + sign * 8.0, y0 - 1.5, z1 + 13.5], [cx + sign * 10.6, y0 - 1.5, z1 + 13.5],
            [cx + sign * 8.0, y0 + 1.5, z1 + 13.5], [cx + sign * 10.6, y0 + 1.5, z1 + 13.5],
        ], dtype=np.float64)))

    flaps = []
    for sign in (-1.0, 1.0):
        sx = cx + sign * ((w / 2) + 1.5)
        flaps.append(box([3.6, 8.0, 7.0], [sx, cy + 0.2, z1 - 1.5]))
        flaps.append(box([2.8, 4.5, 3.5], [sx, cy + 2.2, z1 + 2.0]))
        fx0 = sx - 1.8 if sign < 0 else sx + 0.2
        fx1 = sx - 0.2 if sign < 0 else sx + 1.8
        flaps.append(wedge45(fx0, fx1, cy - 3.5, cy + 3.5, z1 - 5.0, z1 - 1.5, flare_x=1.5))

    shikoro = []
    for dy, h, dw in [
        (y1 - 0.8, 4.5, 1.0),
        (y1 + 1.0, 3.6, 3.0),
        (y1 + 2.6, 2.8, 5.0),
    ]:
        ww = w + dw
        shikoro.append(box([ww, 2.8, h], [cx, dy, h / 2]))
        shikoro.append(wedge45(
            cx - ww / 2, cx + ww / 2,
            dy - 1.4, dy + 1.4,
            h, h + 1.6,
            flare_x=1.5,
        ))
    shikoro.append(box([w + 0.5, 4.5, 5.5], [cx, y1 - 1.2, z1 - 2.0]))

    return batch_add([crown, brow, face, visor, post, *horns, *flaps, *shikoro])


def torso_extras(bounds) -> m3d.Manifold:
    """Do chest ridges, shoulder shelf, and kusazuri skirt plates."""
    (x0, y0, _z0), (x1, y1, z1) = bounds
    cx = (x0 + x1) / 2
    w = x1 - x0

    ridges = [box([w - 2.5, 2.2, 1.5], [cx, y0 + 1.2, z]) for z in (2.5, 4.8, 7.1, 9.4)]
    shoulders = box([w + 3.0, 8.0, 4.0], [cx, y0 + 3.5, z1 + 0.2])
    shoulders_brace = wedge45(
        cx - (w + 3.0) / 2, cx + (w + 3.0) / 2,
        y0 - 0.2, y0 + 7.0,
        z1 - 3.5, z1 - 0.5,
    )

    skirts = []
    span = w - 1.0
    for x in [cx + span * t for t in (-0.40, -0.20, 0.0, 0.20, 0.40)]:
        pw = 4.2
        skirts.append(box([pw, 4.5, 7.0], [x, y1 - 1.2, 3.5]))
        skirts.append(wedge45(
            x - pw / 2, x + pw / 2,
            y1 - 3.4, y1 + 1.0,
            7.0, 8.8,
            flare_y=1.6,
        ))

    return batch_add([*ridges, shoulders, shoulders_brace, *skirts])


def sode_extras(bounds, outward: str) -> m3d.Manifold:
    """Large rectangular sode — stair-stepped ≤45°, no knife tips."""
    (x0, y0, _z0), (x1, y1, z1) = bounds
    cy = (y0 + y1) / 2
    depth = y1 - y0
    plates = []
    steps = [(0.0, 0.0, 5.0), (2.2, 2.5, 5.0), (4.4, 5.0, 5.5)]

    if outward == "+x":
        plates.append(box([3.5, depth - 0.4, 5.5], [x1 - 0.4, cy, 3.5]))
        for i, (dx, z, h) in enumerate(steps):
            ww = depth - 0.2 - i * 0.4
            plates.append(box([2.6, ww, h], [x1 + 1.2 + dx, cy, z + h / 2]))
            plates.append(wedge45(
                x1 + 0.2 + dx, x1 + 2.5 + dx,
                cy - ww / 2, cy + ww / 2,
                max(0.0, z - 2.2), z + 0.2,
            ))
        plates.append(wedge45(
            x1 + 4.5, x1 + 7.0,
            cy - 3.2, cy + 3.2,
            9.5, z1 + 2.0,
        ))
    else:
        plates.append(box([3.5, depth - 0.4, 5.5], [x0 + 0.4, cy, 3.5]))
        for i, (dx, z, h) in enumerate(steps):
            ww = depth - 0.2 - i * 0.4
            plates.append(box([2.6, ww, h], [x0 - 1.2 - dx, cy, z + h / 2]))
            plates.append(wedge45(
                x0 - 2.5 - dx, x0 - 0.2 - dx,
                cy - ww / 2, cy + ww / 2,
                max(0.0, z - 2.2), z + 0.2,
            ))
        plates.append(wedge45(
            x0 - 7.0, x0 - 4.5,
            cy - 3.2, cy + 3.2,
            9.5, z1 + 2.0,
        ))
    return batch_add(plates)


def foot_extras(bounds, mirror: bool) -> m3d.Manifold:
    """Tabi-style toe and side plates — solid, overlapping the foot shell."""
    (x0, y0, _z0), (x1, y1, _z1) = bounds
    cx = (x0 + x1) / 2
    cy = (y0 + y1) / 2
    toe_y = y1 - 1.4 if not mirror else y0 + 1.4
    toe = box([x1 - x0 - 3.5, 3.2, 3.6], [cx, toe_y, 2.8])
    sides = batch_add([
        box([2.0, y1 - y0 - 5.0, 4.8], [x0 + 1.2, cy, 4.0]),
        box([2.0, y1 - y0 - 5.0, 4.8], [x1 - 1.2, cy, 4.0]),
    ])
    ridge = box([x1 - x0 - 2.5, 1.6, 1.6], [cx, cy, 3.4])
    return batch_add([toe, sides, ridge])


def chest_extras(bounds) -> m3d.Manifold:
    """Do plate and solid pauldron blocks — no tapering tips."""
    (x0, y0, _z0), (x1, y1, z1) = bounds
    cx = (x0 + x1) / 2
    cy = (y0 + y1) / 2
    return batch_add([
        box([12.5, 2.4, 8.0], [cx, y0 + 1.0, 5.0]),
        box([3.6, 5.0, 4.0], [x0 + 2.0, cy, z1 - 0.2]),
        box([3.6, 5.0, 4.0], [x1 - 2.0, cy, z1 - 0.2]),
        box([3.6, 5.0, 2.8], [x0 + 2.0, cy, z1 + 2.0]),
        box([3.6, 5.0, 2.8], [x1 - 2.0, cy, z1 + 2.0]),
    ])


def katana_blade(x0, y0) -> m3d.Manifold:
    """Katana with a clear square tsuba, thicker blade, and clean tip."""
    length = 46.0
    thick = 2.0
    body = box([36.0, thick, 3.4], [x0 + 18.0, y0 + thick / 2, 1.7])
    tip = m3d.Manifold.hull_points(np.array([
        [x0 + 36.0, y0, 0.0], [x0 + 36.0, y0 + thick, 0.0],
        [x0 + 36.0, y0, 3.4], [x0 + 36.0, y0 + thick, 3.4],
        [x0 + length, y0, 0.0], [x0 + length, y0 + thick, 0.0],
        [x0 + length, y0, 1.2], [x0 + length, y0 + thick, 1.2],
    ], dtype=np.float64))
    spine = box([34.0, 0.8, 0.9], [x0 + 18.0, y0 + thick / 2, 3.4])
    tsuba = box([2.8, 7.0, 6.0], [x0 + 3.4, y0 + thick / 2, 3.0])
    hilt = box([7.0, thick + 0.8, 2.8], [x0 + 3.4, y0 + thick / 2, 1.4])
    pommel = box([2.0, thick + 1.2, 3.2], [x0 + 0.6, y0 + thick / 2, 1.6])
    return batch_add([body, tip, spine, tsuba, hilt, pommel])


def drop_scraps(mesh: trimesh.Trimesh, min_volume: float = 20.0) -> trimesh.Trimesh:
    """Remove boolean dust so the plate has no floating plastic flecks.

    Keep the mesh manifold: do not strip near-zero faces (that breaks
    manifold3d). Drop only separate components with negligible volume.
    """
    parts = list(mesh.split(only_watertight=False))
    if len(parts) <= 1:
        return mesh
    keep = []
    for part in parts:
        try:
            volume = float(part.volume) if part.is_volume else 0.0
        except Exception:  # noqa: BLE001
            volume = 0.0
        if volume >= min_volume:
            keep.append(part)
    if not keep:
        keep = [max(parts, key=lambda part: len(part.faces))]
    if len(keep) == 1:
        return keep[0]
    return trimesh.util.concatenate(keep)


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
        armored[name] = drop_scraps(to_trimesh(man))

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
        print(f"wrote {dest.name}  ext={(b[1]-b[0]).round(2).tolist()}  "
              f"c={((b[0]+b[1])/2).round(2).tolist()}")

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
