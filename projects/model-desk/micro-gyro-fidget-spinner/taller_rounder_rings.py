#!/usr/bin/env python3
"""Rebuild micro-gyro rings taller + rounder, nested print-in-place (v2).

MakerWorld mesh edit. Source of truth is the exported STL; this script rebuilds
it. Keeps the spool-style undercut so nested rings stay trapped and spin with
~0.4 mm sliding clearance. Rings sit concentric and flat on the bed (same pose
as the creator 3MF).
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import manifold3d as m3d
import numpy as np
import trimesh
from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
STL = HERE / "stl"
VERSION = 2

# Taller than the creator's 6 mm rings; capsule ends read rounder than the
# flat-topped original. High segment counts keep the circle smooth.
H = 9.5
WALL = 2.4          # radial wall thickness
CORNER_R = 2.35     # nearly full capsule ends
BOW = 1.85          # rim shifts toward axis → interlocking lip
GAP = 0.4           # sliding clearance between rings
N_REV = 128
N_PROF = 64
OUTER_C0 = 11.9     # mid-plane centerline of outermost ring

COLORS = ["#3f7fbf", "#e07a3d", "#3aa36b", "#d05a5a"]
PART_NAMES = ["object_1", "object_1 2", "object_1 3", "object_1 4"]


def centerlines() -> list[float]:
    step = WALL + GAP
    return [OUTER_C0 - i * step for i in range(4)]


def capsule_profile(c0: float) -> np.ndarray:
    """CCW vertical stadium in the (radial, height) plane, centered on c0."""
    rx = WALL / 2
    ry = H / 2
    cr = min(CORNER_R, rx, ry)
    straight = ry - cr
    n_arc = max(N_PROF // 2, 12)
    n_side = max(N_PROF // 8, 2)
    pts: list[list[float]] = []
    # Right flat (bottom → top).
    for i in range(n_side):
        t = -straight + (2 * straight) * i / max(n_side - 1, 1)
        pts.append([c0 + rx, t])
    # Top semicircle (right → left), center (c0, +straight).
    for i in range(n_arc):
        a = 0.0 + np.pi * i / max(n_arc - 1, 1)
        pts.append([c0 + cr * np.cos(a), straight + cr * np.sin(a)])
    # Left flat (top → bottom).
    for i in range(n_side):
        t = straight - (2 * straight) * i / max(n_side - 1, 1)
        pts.append([c0 - rx, t])
    # Bottom semicircle (left → right), center (c0, -straight).
    for i in range(n_arc):
        a = np.pi + np.pi * i / max(n_arc - 1, 1)
        pts.append([c0 + cr * np.cos(a), -straight + cr * np.sin(a)])
    coords = np.asarray(pts, dtype=np.float64)
    keep = [0]
    for i in range(1, len(coords)):
        if np.linalg.norm(coords[i] - coords[keep[-1]]) > 1e-6:
            keep.append(i)
    coords = coords[keep]
    if np.linalg.norm(coords[0] - coords[-1]) < 1e-6:
        coords = coords[:-1]
    area = np.sum(
        coords[:, 0] * np.roll(coords[:, 1], -1)
        - np.roll(coords[:, 0], -1) * coords[:, 1]
    )
    if area < 0:
        coords = coords[::-1].copy()
    return coords.astype(np.float32)


def bow_delta(z: np.ndarray) -> np.ndarray:
    """Radial shift toward the axis; 0 at mid-height, BOW at the rims."""
    half = H / 2
    s = np.clip(z / half, -1.0, 1.0)
    return BOW * (1.0 - np.cos(np.pi * s)) / 2.0


def ring_manifold(c0: float) -> m3d.Manifold:
    cs = m3d.CrossSection([capsule_profile(c0)])
    solid = cs.revolve(N_REV)
    if solid.status().name != "NoError" or solid.is_empty():
        raise RuntimeError(f"revolve failed for c0={c0}: {solid.status().name}")

    def warp(v: list[float]) -> list[float]:
        # One vertex [x, y, z]. CrossSection revolve keeps 2D y as +Z height;
        # the ring lies in XY. Bow rims toward the axis for the spool lock.
        x, y, z = float(v[0]), float(v[1]), float(v[2])
        r = float(np.hypot(x, y))
        delta = float(bow_delta(np.array([z]))[0])
        if r > 1e-9:
            scale = max(r - delta, 0.05) / r
            x *= scale
            y *= scale
        return [x, y, z]

    solid = solid.warp(warp)
    raw = solid.to_mesh()
    verts = np.asarray(raw.vert_properties, dtype=np.float64)[:, :3]
    zmin = float(verts[:, 2].min())
    solid = solid.translate([0.0, 0.0, -zmin])
    if solid.status().name != "NoError" or solid.is_empty():
        raise RuntimeError(f"warp/orient failed for c0={c0}")
    return solid


def to_trimesh(man: m3d.Manifold) -> trimesh.Trimesh:
    raw = man.to_mesh()
    verts = np.asarray(raw.vert_properties, dtype=np.float64)[:, :3]
    faces = np.asarray(raw.tri_verts, dtype=np.int64)
    return trimesh.Trimesh(vertices=verts, faces=faces, process=False)


def write_mesh(path: Path, mesh: trimesh.Trimesh) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    mesh.export(path)


def paint_previews(meshes: list[trimesh.Trimesh]) -> None:
    width, height = 960, 640

    def paint(view: str) -> Image.Image:
        image = Image.new("RGB", (width, height), (243, 236, 223))
        draw = ImageDraw.Draw(image)
        light = np.array([0.2, -0.35, 0.91]) if view == "top" else np.array([0.35, -0.45, 0.82])
        light = light / np.linalg.norm(light)
        clouds = []
        for mesh in meshes:
            points = np.asarray(mesh.vertices, dtype=np.float64)
            faces = np.asarray(mesh.faces, dtype=np.int64)
            if len(faces) > 18000:
                faces = faces[:: int(np.ceil(len(faces) / 18000))]
            if view == "top":
                screen = np.column_stack([points[:, 0], -points[:, 1]])
                depth = points[:, 2]
            else:
                yaw, pitch = np.deg2rad(32), np.deg2rad(28)
                cy, sy, cp, sp = np.cos(yaw), np.sin(yaw), np.cos(pitch), np.sin(pitch)
                x, y, z = points[:, 0], points[:, 1], points[:, 2]
                xr = cy * x + sy * y
                yr = -sy * x + cy * y
                screen = np.column_stack([xr, -(cp * yr - sp * z)])
                depth = sp * yr + cp * z
            clouds.append((screen, depth, faces, points))
        stacked = np.concatenate([c[0] for c in clouds], axis=0)
        minimum = stacked.min(axis=0)
        maximum = stacked.max(axis=0)
        span = np.maximum(maximum - minimum, 1e-6)
        scale = min((width - 56) / span[0], (height - 56) / span[1])
        origin = np.array([(width - span[0] * scale) / 2, (height - span[1] * scale) / 2])
        batch = []
        for index, (screen, depth, faces, points) in enumerate(clouds):
            pixels = (screen - minimum) * scale + origin
            color = tuple(int(COLORS[index].lstrip("#")[i:i + 2], 16) for i in (0, 2, 4))
            tris = points[faces]
            normals = np.cross(tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0])
            lengths = np.linalg.norm(normals, axis=1)
            normals = normals / np.maximum(lengths[:, None], 1e-12)
            tone = 0.42 + 0.58 * np.abs(normals @ light)
            flat = pixels[faces]
            mean_depth = depth[faces].mean(axis=1)
            for i in range(len(faces)):
                shade = tone[i]
                rgb = tuple(int(channel * shade) for channel in color)
                poly = [(float(flat[i, k, 0]), float(flat[i, k, 1])) for k in range(3)]
                batch.append((float(mean_depth[i]), rgb, poly))
        batch.sort(key=lambda item: item[0])
        for _, rgb, poly in batch:
            draw.polygon(poly, fill=rgb)
        return image

    dest = HERE / "renders"
    dest.mkdir(parents=True, exist_ok=True)
    paint("iso").save(dest / "assembled.png", "PNG")
    paint("top").save(dest / "top.png", "PNG")
    cover = paint("iso").resize((640, 427), Image.Resampling.LANCZOS)
    cover.convert("RGB").save(dest / "cover.jpg", "JPEG", quality=85)


def update_manifest(meshes: list[trimesh.Trimesh]) -> None:
    path = HERE / "manifest.json"
    manifest = json.loads(path.read_text())
    lo = np.min([m.bounds[0] for m in meshes], axis=0)
    hi = np.max([m.bounds[1] for m in meshes], axis=0)
    span = (hi - lo).tolist()
    center = ((lo + hi) / 2).tolist()
    parts = []
    for i, name in enumerate(PART_NAMES):
        parts.append({
            "id": name.lower().replace(" ", "-"),
            "name": name,
            "file": f"stl/{name} v{VERSION}.stl",
            "color": COLORS[i],
            "pos": [0, 0, 0],
            "rot": [0, 0, 0],
            "explode": [0, 0, 10 + 8 * i],
        })
    manifest["version"] = VERSION
    manifest["updated"] = "2026-12-02"
    manifest["summary"] = (
        "Print-in-place micro gyro with taller, rounder nested rings and "
        "0.4 mm sliding clearances. Personal-use mesh from Ghost Wolff Lab."
    )
    manifest["parts"] = parts
    manifest["plates"] = [
        "plates/gyro.3mf",
        f"plates/gyro nested v{VERSION}.3mf",
    ]
    manifest["renders"] = [
        "renders/cover.jpg",
        "renders/assembled.png",
        "renders/top.png",
    ]
    manifest["camera"] = {
        "target": [round(center[0], 3), round(center[1], 3), round(center[2], 3)],
        "span": [round(s * 1.2, 3) for s in span],
    }
    history = manifest.get("history") or []
    if not any(h.get("version") == VERSION for h in history):
        history.append({
            "version": VERSION,
            "date": "2026-12-02",
            "note": (
                f"Rings rebuilt {H} mm tall with rounder capsule profiles, "
                f"{GAP} mm clearances, nested print-in-place pose."
            ),
        })
    manifest["history"] = history
    path.write_text(json.dumps(manifest, indent=2) + "\n")


def write_layout(names: list[str]) -> Path:
    # Nested on the bed center; one printable unit.
    layout = {
        "folder": "stl",
        "out": "plates",
        "nozzle": "0.4",
        "part_filament": "Bambu PLA Matte",
        "strength": "lean",
        "plates": [
            {
                "name": f"gyro nested v{VERSION}",
                "objects": {name: [128.0, 128.0] for name in names},
            }
        ],
    }
    path = HERE / "layout.json"
    path.write_text(json.dumps(layout, indent=2) + "\n")
    return path


def write_comments() -> None:
    path = HERE / "comments.json"
    entry = {
        "id": "mx5k2jq4-6y16592a",
        "author": "",
        "comment": "Rings should be taller and rounder. Still keep its function. Show them printed in place",
        "status": "applied",
        "summary": (
            f"Rings are {H} mm tall with rounder capsule profiles, nested "
            f"print-in-place, {GAP} mm sliding clearance kept."
        ),
        "version": VERSION,
        "date": "2026-12-02",
    }
    existing = []
    if path.is_file():
        existing = json.loads(path.read_text())
    by_id = {c.get("id"): c for c in existing}
    by_id[entry["id"]] = entry
    path.write_text(json.dumps(list(by_id.values()), indent=2) + "\n")


def verify_clearances(meshes: list[trimesh.Trimesh]) -> None:
    """Sanity-check mid-plane radial gaps and interlocking lips."""
    mids = []
    for mesh in meshes:
        c = mesh.centroid
        zmid = (mesh.bounds[0, 2] + mesh.bounds[1, 2]) / 2
        band = np.abs(mesh.vertices[:, 2] - zmid) < 0.6
        v = mesh.vertices[band]
        if len(v) < 8:
            raise RuntimeError("mid-plane band found no ring vertices")
        r = np.linalg.norm(v[:, :2] - c[:2], axis=1)
        z_edge = mesh.bounds[0, 2]
        band_e = np.abs(mesh.vertices[:, 2] - z_edge) < 0.35
        if band_e.sum() < 8:
            band_e = mesh.vertices[:, 2] < z_edge + 0.5
        re = np.linalg.norm(mesh.vertices[band_e][:, :2] - c[:2], axis=1)
        mids.append((float(r.min()), float(r.max()), float(re.min()), float(re.max())))
        print(
            f"  mid r[{r.min():.3f},{r.max():.3f}]  "
            f"rim r[{re.min():.3f},{re.max():.3f}]  h={mesh.extents[2]:.3f}"
        )
    # Sorted outer to inner by mid outer radius.
    order = sorted(range(4), key=lambda i: -mids[i][1])
    for a, b in zip(order, order[1:]):
        outer_in_mid = mids[a][0]
        inner_out_mid = mids[b][1]
        gap = outer_in_mid - inner_out_mid
        # Interlock: inner mid outer > outer rim inner
        lock = mids[b][1] - mids[a][2]
        print(f"  pair {a}->{b}: mid gap={gap:.3f} mm  lock overlap={lock:.3f} mm")
        if gap < 0.25:
            raise RuntimeError(f"clearance too tight between rings ({gap:.3f})")
        if gap > 0.7:
            raise RuntimeError(f"clearance too loose between rings ({gap:.3f})")
        if lock < 0.3:
            raise RuntimeError(f"rings not interlocked (overlap {lock:.3f})")


def main() -> int:
    c0s = centerlines()
    print("centerlines", [round(c, 3) for c in c0s])
    meshes: list[trimesh.Trimesh] = []
    for c0 in c0s:
        man = ring_manifold(c0)
        mesh = to_trimesh(man)
        meshes.append(mesh)

    print("clearance / interlock checks:")
    verify_clearances(meshes)

    # Drop old versioned STLs; keep nothing stale.
    STL.mkdir(parents=True, exist_ok=True)
    for old in STL.glob("*.stl"):
        old.unlink()

    stl_names = []
    for name, mesh in zip(PART_NAMES, meshes):
        dest = STL / f"{name} v{VERSION}.stl"
        write_mesh(dest, mesh)
        stl_names.append(dest.name)
        b = mesh.bounds
        print(f"wrote {dest.name}  ext={(b[1]-b[0]).round(2).tolist()}  "
              f"c={((b[0]+b[1])/2).round(2).tolist()}  "
              f"watertight={mesh.is_watertight}")

    # Combined print-in-place mesh for a single-object plate option.
    combined = trimesh.util.concatenate(meshes)
    pip_name = f"print in place v{VERSION}.stl"
    write_mesh(STL / pip_name, combined)
    print(f"wrote {pip_name}  bodies={len(combined.split(only_watertight=False))}")

    paint_previews(meshes)
    update_manifest(meshes)
    # Plate places the four nested shells (and not the combined duplicate).
    layout = write_layout(stl_names)
    write_comments()

    # Mesh check + 3MF.
    root = HERE.parent
    check = [
        sys.executable,
        str(root / "scripts" / "check_mesh.py"),
        *[str(STL / n) for n in stl_names],
    ]
    print("running", " ".join(check[-5:]), "...")
    import subprocess
    proc = subprocess.run(check, capture_output=True, text=True)
    print(proc.stdout)
    if proc.returncode != 0:
        print(proc.stderr, file=sys.stderr)
        return proc.returncode

    sys.path.insert(0, str(root / "scripts"))
    from make_3mf import build as build_3mf
    build_3mf(str(layout), check=True)
    print("done v2 taller/rounder nested gyro")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:  # noqa: BLE001
        print(f"failed: {exc}", file=sys.stderr)
        raise
