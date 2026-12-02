#!/usr/bin/env python3
"""Screw-on pommel cap for the imported print-in-place katana.

The v2 cap is a snap lid: four bumps in an oval skirt. This replaces that
joint with a coarse 45-degree thread so the cap screws onto the handle and
holds the blade stack in. The telescoping blades, pin, fitting, and handle
insert are not resized.

v4 keeps that screw joint and opens a through-bore in the stud so the
blades can pass with the cap off. v3 closed the bore on a 45-degree roof.

Print rules (Bambu Lab X2D, 0.4 mm nozzle):
  flat face on the bed, supports off, overhangs at 45 degrees,
  0.4 mm radial clearance on the thread (sliding fit).

The handle stands on the guard. The thread is at the pommel, pointing up.
The cap prints mouth-up, floor on the bed, and is turned over to screw on.
"""

import math
import os
import shutil
from collections import defaultdict

import numpy as np
import trimesh
import manifold3d as m3d

VERSION = 4

HERE = os.path.dirname(os.path.abspath(__file__))
STL = os.path.join(HERE, "stl")
SRC = os.path.join(STL, "handle v2.stl")

# Pommel neck, measured from the imported handle shell.
CX, CY = 90.0, 89.4
OUTER_R = 12.95          # stadium cap radius, narrow axis
OUTER_SPAN = 6.10        # half the straight run between the end caps
INNER_R = 11.25
WALL = OUTER_R - INNER_R  # 1.70

# Bite into the existing wall so the union fuses, without opening the bore.
BITE = 0.45
R0 = OUTER_R - BITE
SPAN0 = OUTER_SPAN
VOID_R = INNER_R + 0.15
VOID_SPAN = OUTER_SPAN

# Shoulder must clear the oval tips (half-length 19.05) and the cap.
R_SHOULDER = 21.00
Z_FLARE0 = 171.20        # grip shells end at 171.0
FLARE_H = R_SHOULDER - R0  # 45 degrees on the narrow sides
Z_FLARE1 = Z_FLARE0 + FLARE_H
LAND = 1.0
Z_SEAT = Z_FLARE1 + LAND

# Thread. 45-degree flanks, crest and root wide enough for a 0.4 mm nozzle.
R_MINOR = 15.40
DEPTH = 1.50
R_MAJOR = R_MINOR + DEPTH
CREST = 0.80
ROOT = 0.80
PITCH = CREST + 2 * DEPTH + ROOT  # 4.60
CLEAR = 0.40         # radial, per side, sliding fit
R_MINOR_F = R_MINOR + CLEAR
R_MAJOR_F = R_MAJOR + CLEAR

FLOOR = 2.4
TIP_CLEAR = 2.6
THREAD_LEN = 12.0
FUNNEL = 1.6
RIM_H = 1.2
CHAMFER = 1.5
CAP_H = FLOOR + TIP_CLEAR + THREAD_LEN + FUNNEL + RIM_H
CAP_WALL = 2.6
CAP_OUTER = R_MAJOR_F + CAP_WALL
RIM_R = R_MAJOR + 0.70   # mouth clears the male crest

# Cap sits beside the guard, floor on the bed. Guard outer x starts at 62.
CAP_POS = (36.0, 89.4, 0.0)

Z_THREAD0 = FLOOR + TIP_CLEAR
Z_THREAD1 = Z_THREAD0 + THREAD_LEN
# Installed, a 180-degree turn about X maps print z to the handle:
#   world_z = Z_SEAT + (CAP_H - print_z)
MALE_Z0 = Z_SEAT + (CAP_H - Z_THREAD1)
MALE_Z1 = Z_SEAT + (CAP_H - Z_THREAD0)
Z_TIP = MALE_Z1 + CHAMFER

N_CIRCLE = 96
N_STADIUM = 40
N_THREAD = 84


def studio_points(r, span, n=N_STADIUM):
    """Stadium outline. Caps lie on Y so the long axis matches the handle."""
    if r < 0.04 and span < 0.04:
        return np.array([[CX, CY]])
    r = max(r, 0.04)
    pts = []
    for i in range(n):
        a = math.pi * i / n
        pts.append((CX + r * math.cos(a), CY + span + r * math.sin(a)))
    for i in range(n):
        a = math.pi + math.pi * i / n
        pts.append((CX + r * math.cos(a), CY - span + r * math.sin(a)))
    return np.array(pts)


def circle_points(r, n=N_CIRCLE):
    a = np.linspace(0, 2 * math.pi, n, endpoint=False)
    return np.column_stack([CX + r * np.cos(a), CY + r * np.sin(a)])


def ring_points(r, z, n=N_CIRCLE):
    xy = circle_points(r, n)
    return np.column_stack([xy, np.full(len(xy), z)])


def hull_pts(pts):
    man = m3d.Manifold.hull_points(np.asarray(pts, dtype=np.float64))
    if man.is_empty():
        raise RuntimeError("empty hull")
    return man


def batch_add(parts):
    parts = [p for p in parts if p is not None and not p.is_empty()]
    if not parts:
        raise RuntimeError("nothing to union")
    return m3d.Manifold.batch_boolean(parts, m3d.OpType.Add)


def extrude_poly(pts, z0, z1):
    cs = m3d.CrossSection([np.asarray(pts, dtype=np.float64)])
    return m3d.Manifold.extrude(cs, z1 - z0).translate([0, 0, z0])


def flare_land_void():
    """45-degree flare up to a round shoulder. Through-bore stays open past the tip.

    v3 closed this on a 45-degree roof so the stud was solid. That blocked the
    blades with the cap off. v4 cuts the same stadium void straight through the
    stud so the stack can pass; the screwed-on cap is what closes the end.
    """
    bottom = np.column_stack([studio_points(R0, SPAN0), np.full(N_STADIUM * 2, Z_FLARE0)])
    top = ring_points(R_SHOULDER, Z_FLARE1)
    flare = hull_pts(np.vstack([bottom, top]))
    land = m3d.Manifold.cylinder(LAND, R_SHOULDER, R_SHOULDER, N_CIRCLE).translate([CX, CY, Z_FLARE1])
    # Open stadium from below the flare through past the tip. No roof.
    void = extrude_poly(studio_points(VOID_R, VOID_SPAN), 170.0, Z_TIP + 1.0)
    return flare, land, void


def thread_ridge(z0, z1, r_root, r_crest, inward=False):
    """Helical ridge with 45-degree flanks. Depth fades in and out so no shelf is left."""
    turns = (z1 - z0) / PITCH
    steps = max(8, int(round(turns * N_THREAD)))
    chunks = []
    prev = None
    for i in range(steps + 1):
        u = i / steps
        z = z0 + (z1 - z0) * u
        theta = 2 * math.pi * (z - z0) / PITCH
        fade = min(1.0, (z - z0) / DEPTH, (z1 - z) / DEPTH)
        fade = max(0.0, fade)
        depth = DEPTH * fade
        if depth < 0.05:
            prev = None
            continue
        crest = min(CREST, depth)
        if inward:
            r_tip = r_crest + (DEPTH - depth)  # fades out to the groove wall
            # r_crest is the inner crest (smaller radius). At full depth r_tip = r_crest.
            r_tip = r_root - depth
            profile = [
                (r_root, z - crest / 2 - depth),
                (r_tip, z - crest / 2),
                (r_tip, z + crest / 2),
                (r_root, z + crest / 2 + depth),
            ]
        else:
            profile = [
                (r_root, z - crest / 2 - depth),
                (r_root + depth, z - crest / 2),
                (r_root + depth, z + crest / 2),
                (r_root, z + crest / 2 + depth),
            ]
        c, s = math.cos(theta), math.sin(theta)
        pts = [(CX + r * c, CY + r * s, zz) for r, zz in profile]
        if prev is not None:
            chunks.append(hull_pts(prev + pts))
        prev = pts
    return batch_add(chunks)


def male_stud():
    core_h = (MALE_Z1 - Z_SEAT)
    core = m3d.Manifold.cylinder(core_h, R_MINOR, R_MINOR, N_CIRCLE).translate([CX, CY, Z_SEAT])
    tip = m3d.Manifold.cylinder(CHAMFER, R_MINOR, R_MINOR - CHAMFER, N_CIRCLE).translate([CX, CY, MALE_Z1])
    ridge = thread_ridge(MALE_Z0, MALE_Z1, R_MINOR, R_MAJOR, inward=False)
    return batch_add([core, tip, ridge])


def cap_solid():
    """Mouth up, floor on z = 0. Turn over to screw onto the pommel."""
    chamfer = m3d.Manifold.cylinder(0.8, CAP_OUTER - 0.8, CAP_OUTER, N_CIRCLE)
    upper = m3d.Manifold.cylinder(CAP_H - 0.8, CAP_OUTER, CAP_OUTER, N_CIRCLE).translate([0, 0, 0.8])
    body = batch_add([chamfer, upper])
    # Shift the construction onto the handle axis, then move it to the bed spot later.
    body = body.translate([CX, CY, 0])
    hole_parts = [
        m3d.Manifold.cylinder(Z_THREAD1 - FLOOR + 0.05, R_MAJOR_F, R_MAJOR_F, N_CIRCLE).translate([CX, CY, FLOOR]),
        m3d.Manifold.cylinder(FUNNEL, R_MAJOR_F, RIM_R, N_CIRCLE).translate([CX, CY, Z_THREAD1]),
        m3d.Manifold.cylinder(RIM_H + 0.05, RIM_R, RIM_R, N_CIRCLE).translate([CX, CY, Z_THREAD1 + FUNNEL]),
    ]
    body = body - batch_add(hole_parts)
    ridge = thread_ridge(Z_THREAD0, Z_THREAD1, R_MAJOR_F, R_MINOR_F, inward=True)
    # Grooves so the cap can be turned. They stop short of the thread root.
    grooves = []
    groove_r = 2.2
    depth = 0.8
    center_r = CAP_OUTER + groove_r - depth
    for i in range(12):
        a = 2 * math.pi * i / 12
        grooves.append(
            m3d.Manifold.cylinder(CAP_H + 1, groove_r, groove_r, 28).translate([
                CX + center_r * math.cos(a),
                CY + center_r * math.sin(a),
                -0.5,
            ])
        )
    cap = batch_add([body, ridge]) - batch_add(grooves)
    # Park it beside the guard, floor still on the bed.
    cap = cap.translate([CAP_POS[0] - CX, CAP_POS[1] - CY, 0])
    return cap


def to_trimesh(man):
    if man.status().name != "NoError":
        raise RuntimeError(f"manifold status {man.status().name}")
    mesh = man.to_mesh()
    verts = np.asarray(mesh.vert_properties[:, :3], dtype=np.float64)
    faces = np.asarray(mesh.tri_verts, dtype=np.int64)
    # Leave the vertex weld alone. Merging shells that only touch at a
    # print-in-place gap turns a good mesh into a non-manifold one.
    return trimesh.Trimesh(verts, faces, process=False)


def boundary_loops(mesh):
    """Directed boundary loops. Each loop follows the existing face winding."""
    dirs = defaultdict(int)
    for a, b, c in mesh.faces:
        for u, v in ((int(a), int(b)), (int(b), int(c)), (int(c), int(a))):
            dirs[(u, v)] += 1
    adj = defaultdict(list)
    for (u, v), count in dirs.items():
        if count == 1 and dirs.get((v, u), 0) == 0:
            adj[u].append(v)
    seen = set()
    loops = []
    for u0, vs in adj.items():
        for v0 in vs:
            if (u0, v0) in seen:
                continue
            loop = [u0]
            u, v = u0, v0
            seen.add((u, v))
            while v != u0:
                loop.append(v)
                nxts = [n for n in adj[v] if (v, n) not in seen]
                if not nxts:
                    break
                seen.add((v, nxts[0]))
                u, v = v, nxts[0]
            if v == u0 and len(loop) >= 3:
                loops.append(loop)
    return loops


def close_holes(mesh):
    loops = boundary_loops(mesh)
    if not loops:
        return mesh
    verts = list(mesh.vertices)
    faces = [list(face) for face in mesh.faces]
    for loop in loops:
        center = mesh.vertices[loop].mean(axis=0)
        ci = len(verts)
        verts.append(center)
        # The boundary runs with the old faces, so the cap walks backward.
        for i in range(len(loop)):
            a = loop[i]
            b = loop[(i + 1) % len(loop)]
            faces.append([b, a, ci])
    return trimesh.Trimesh(np.asarray(verts), np.asarray(faces), process=False)


def as_manifold(mesh):
    man = m3d.Manifold(m3d.Mesh(
        np.asarray(mesh.vertices, dtype=np.float32),
        np.asarray(mesh.faces, dtype=np.uint32),
    ))
    if man.status().name != "NoError":
        return None
    return man


def repair_handle(path):
    """Close the import's tiny cracks so the handle ships as a manifold mesh.

    Shells stay separate. The print-in-place gaps are not fused.
    """
    src = trimesh.load(path, force="mesh")
    parts = src.split(only_watertight=False)
    kept = []
    for part in parts:
        if len(part.faces) < 20:
            continue
        if not part.is_watertight:
            part = close_holes(part)
        man = as_manifold(part)
        if man is None:
            raise RuntimeError(
                f"handle shell still open: {len(part.faces)} faces, z {part.bounds[0][2]:.1f}-{part.bounds[1][2]:.1f}"
            )
        kept.append((part, man))
    return kept


def rebuild_handle(shells):
    pommel = None
    others = []
    for mesh, man in shells:
        if mesh.bounds[1][2] > 176 and len(mesh.faces) > 1000:
            if pommel is not None:
                raise RuntimeError("two tall shells")
            pommel = man
        else:
            others.append(man)
    if pommel is None:
        raise RuntimeError("pommel shell not found")
    flare, land, void = flare_land_void()
    added = batch_add([flare, land, male_stud()]) - void
    # The new solid must not eat the blades. Checked by the caller via intersection.
    # repair_handle() closes the import's open top so the shell is manifold; cut
    # the same through-void out of the union so that cap does not block the bore.
    pommel = (pommel + added) - void
    if pommel.status().name != "NoError":
        raise RuntimeError(f"pommel union {pommel.status().name}")
    whole = batch_add([pommel, *others])
    if whole.status().name != "NoError":
        raise RuntimeError(f"handle union {whole.status().name}")
    return to_trimesh(whole), to_trimesh(added)


def placed_cap_on_stud(cap_mesh):
    """Return the cap rotated onto the pommel, for the fit check only."""
    v = cap_mesh.vertices.copy()
    # Undo the bed offset, spin 180 degrees about X, plant the rim on the seat.
    v[:, 0] -= CAP_POS[0]
    v[:, 1] -= CAP_POS[1]
    v[:, 0] += CX
    v[:, 1] += CY
    x, y, z = v[:, 0] - CX, v[:, 1] - CY, v[:, 2]
    # 180 about X: (x, y, z) -> (x, -y, -z), then lift so print z = CAP_H lands on Z_SEAT.
    v[:, 0] = CX + x
    v[:, 1] = CY - y
    v[:, 2] = Z_SEAT + (CAP_H - z)
    return trimesh.Trimesh(v, cap_mesh.faces, process=False)


def intersection_volume(a, b):
    ma, mb = as_manifold(a), as_manifold(b)
    if ma is None or mb is None:
        raise RuntimeError("intersection got a non-manifold mesh")
    both = m3d.Manifold.batch_boolean([ma, mb], m3d.OpType.Intersect)
    if both.status().name != "NoError":
        raise RuntimeError(f"intersection {both.status().name}")
    return float(both.volume())


def through_bore_blocked_volume(handle_mesh):
    """Probe the new stud bore (above the old rim). Near-zero means it is open."""
    # Stay inside the void and above the import's old top so wall bite is ignored.
    probe = extrude_poly(studio_points(VOID_R - 1.0, VOID_SPAN - 0.5), 178.0, Z_TIP + 0.5)
    man = as_manifold(handle_mesh)
    if man is None:
        raise RuntimeError("handle not manifold for bore check")
    both = m3d.Manifold.batch_boolean([man, probe], m3d.OpType.Intersect)
    if both.status().name != "NoError":
        raise RuntimeError(f"bore probe {both.status().name}")
    return float(both.volume())


def pack_print_in_place(names, dest):
    """Nest the handle + internal parts as one mesh for the plate object."""
    meshes = [trimesh.load(os.path.join(STL, name), force="mesh") for name in names]
    packed = trimesh.util.concatenate(meshes)
    packed.export(dest)
    return packed


def main():
    print("flare", round(Z_FLARE0, 2), "->", round(Z_FLARE1, 2),
          "seat", round(Z_SEAT, 2),
          "male thread", round(MALE_Z0, 2), "->", round(MALE_Z1, 2),
          "tip", round(Z_TIP, 2))
    print("cap height", round(CAP_H, 2), "outer r", round(CAP_OUTER, 2),
          "pitch", PITCH, "clear", CLEAR, "version", VERSION)
    if not os.path.isfile(SRC):
        raise RuntimeError(f"missing {SRC}; restore handle v2.stl from git history")
    shells = repair_handle(SRC)
    print(f"handle shells kept {len(shells)}")
    handle, added = rebuild_handle(shells)
    cap = to_trimesh(cap_solid())
    print("handle", handle.bounds[1][2], "faces", len(handle.faces), "vol", round(handle.volume))
    print("cap", cap.extents.round(2), "vol", round(cap.volume))

    # Blades must not meet the new pommel solid (the void is open around them).
    for name in ["blade 1 v2.stl", "blade 2 v2.stl", "blade 3 v2.stl", "blade 4 v2.stl",
                 "handle insert v2.stl", "blade fitting v2.stl", "blade pin v2.stl"]:
        other = trimesh.load(os.path.join(STL, name), force="mesh")
        vol = intersection_volume(added, other)
        print(f"  intersect {name}: {vol:.2f} mm3")
        if vol > 1.0:
            raise RuntimeError(f"new pommel hits {name}")

    blocked = through_bore_blocked_volume(handle)
    print(f"through-bore probe intersection {blocked:.2f} mm3")
    if blocked > 5.0:
        raise RuntimeError("pommel bore is still blocked")

    # Fit: spin the seated cap until the thread flanks clear.
    seated = placed_cap_on_stud(cap)
    best = None
    for step in range(24):
        trial = seated.copy()
        angle = 2 * math.pi * step / 24
        c, s = math.cos(angle), math.sin(angle)
        x = trial.vertices[:, 0] - CX
        y = trial.vertices[:, 1] - CY
        trial.vertices[:, 0] = CX + c * x - s * y
        trial.vertices[:, 1] = CY + s * x + c * y
        vol = intersection_volume(handle, trial)
        if best is None or vol < best[0]:
            best = (vol, step)
    print(f"tightest seat intersection {best[0]:.1f} mm3 at step {best[1]}/24")
    if best[0] > 30:
        raise RuntimeError("cap does not clear the male thread")

    # Version the files. Unchanged parts are copied from the v2 sources.
    v = VERSION
    mapping = {
        "handle v2.stl": None,
        "cap v2.stl": None,
        "blade 1 v2.stl": f"blade 1 v{v}.stl",
        "blade 2 v2.stl": f"blade 2 v{v}.stl",
        "blade 3 v2.stl": f"blade 3 v{v}.stl",
        "blade 4 v2.stl": f"blade 4 v{v}.stl",
        "blade fitting v2.stl": f"blade fitting v{v}.stl",
        "blade pin v2.stl": f"blade pin v{v}.stl",
        "handle insert v2.stl": f"handle insert v{v}.stl",
    }
    handle_name = f"handle v{v}.stl"
    cap_name = f"cap v{v}.stl"
    handle.export(os.path.join(STL, handle_name))
    cap.export(os.path.join(STL, cap_name))
    for old, new in mapping.items():
        src = os.path.join(STL, old)
        if new:
            shutil.copyfile(src, os.path.join(STL, new))
        if os.path.exists(src):
            os.remove(src)
    nest = [
        handle_name,
        f"handle insert v{v}.stl",
        f"blade 1 v{v}.stl",
        f"blade 2 v{v}.stl",
        f"blade 3 v{v}.stl",
        f"blade 4 v{v}.stl",
        f"blade fitting v{v}.stl",
        f"blade pin v{v}.stl",
    ]
    pack_print_in_place(nest, os.path.join(STL, f"print in place v{v}.stl"))
    print(f"wrote v{v} STLs")


if __name__ == "__main__":
    main()
