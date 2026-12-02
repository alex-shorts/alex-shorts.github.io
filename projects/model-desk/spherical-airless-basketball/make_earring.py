#!/usr/bin/env python3
"""Scale the spherical airless basketball to earring size and add a hang bail.

MakerWorld mesh edit. Source of truth stays the exported STL; this script
is how the edit is rebuilt. Target: ~28 mm ball (matches the desk's other
basketball earrings), 2.4 mm loop hole, flat foot on the bed, lean / 0.4 mm
nozzle. The lattice stays open so the earring stays light.

v4: raise the ball on a taller pedestal so tree supports break off cleaner,
and replace the bolted-on cap with a flared, fluted bail that reads as part
of the sphere.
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
SRC_NAME = "airless basketball v1 v2.stl"
OUT_NAME = "airless basketball v1 v4.stl"
VERSION = 4
COMMENT_ID = "mx5k0tep-2j660m4s"
PREV_COMMENT_ID = "mx5f9tmr-4c045p27"

# Match basketball-earrings / airless-basketball-earings.
BALL_D = 28.0
LOOP_HOLE = 2.4
LOOP_WIRE = 1.9

# Fancy integrated bail — wide crown sunk into the lattice, petal collar,
# sculpted stem into an elegant torus.
CROWN_R = 6.6
CROWN_TOP_R = 2.4
CROWN_H = 4.0
CROWN_SINK = 2.6
PETAL_N = 6
PETAL_LEN = 3.2
PETAL_W = 1.55
PETAL_H = 2.4
STEM_R0 = 2.45
STEM_R1 = 1.5
STEM_H = 3.4
STEM_OVERLAP = 0.55
BAIL_MAJOR_EXTRA = 0.4  # slightly taller oval feel via raised center

# Raise the ball: tall pedestal so supports under the lattice snap cleanly.
PEDESTAL_H = 5.2
PEDESTAL_TOP_R = 3.4
PEDESTAL_MID_R = 2.6
FOOT_R = 4.0
FOOT_H = 1.0
N = 48


def to_trimesh(man: m3d.Manifold) -> trimesh.Trimesh:
    raw = man.to_mesh()
    verts = np.asarray(raw.vert_properties, dtype=np.float64)[:, :3]
    faces = np.asarray(raw.tri_verts, dtype=np.int64)
    return trimesh.Trimesh(vertices=verts, faces=faces, process=False)


def torus(major: float, minor: float, seg: int = N) -> m3d.Manifold:
    """Torus in the XZ plane (hole along +Y), centered at origin."""
    parts = []
    for i in range(seg):
        a0 = 360.0 * i / seg
        a1 = 360.0 * (i + 1) / seg
        pts = []
        for a in (a0, a1):
            rad = np.deg2rad(a)
            cx, cz = major * np.cos(rad), major * np.sin(rad)
            for s in range(10):
                th = 2 * np.pi * s / 10
                pts.append([
                    cx + minor * np.cos(th),
                    minor * np.sin(th),
                    cz,
                ])
        parts.append(m3d.Manifold.hull_points(np.array(pts, dtype=np.float64)))
    return m3d.Manifold.batch_boolean(parts, m3d.OpType.Add)


def petal(ang: float, z0: float) -> m3d.Manifold:
    """Elongated lobe that flares from the crown down into the lattice."""
    # Hull of three spheres: root on the crown, tip lower and outward.
    c = np.cos(ang)
    s = np.sin(ang)
    root_r = CROWN_R - 1.1
    tip_r = CROWN_R + PETAL_LEN * 0.55
    pts = [
        [root_r * c, root_r * s, z0 + CROWN_H * 0.55],
        [(root_r + tip_r) / 2 * c, (root_r + tip_r) / 2 * s, z0 + CROWN_H * 0.22],
        [tip_r * c, tip_r * s, z0 - 0.4],
    ]
    blobs = []
    radii = [PETAL_W * 0.95, PETAL_W, PETAL_W * 0.7]
    for (x, y, z), r in zip(pts, radii):
        blobs.append(
            m3d.Manifold.sphere(r, max(N // 2, 24))
            .scale([1.15, 1.15, PETAL_H / (2 * r)])
            .translate([x, y, z])
        )
    return m3d.Manifold.batch_boolean(blobs, m3d.OpType.Add)


def loop_solid(north_z: float) -> m3d.Manifold:
    """Flared petal crown + sculpted stem + bail growing from the north pole."""
    major = LOOP_HOLE / 2 + LOOP_WIRE / 2 + BAIL_MAJOR_EXTRA
    minor = LOOP_WIRE / 2
    crown_z = north_z - CROWN_SINK

    # Soft cone sunk into the ball so the bail reads as part of the sphere.
    crown = (
        m3d.Manifold.cylinder(CROWN_H, CROWN_R, CROWN_TOP_R, N)
        .translate([0.0, 0.0, crown_z])
    )
    # Inner dome that fills the crown so the transition feels solid, not a hat.
    dome = (
        m3d.Manifold.sphere(CROWN_TOP_R + 0.9, N)
        .scale([1.35, 1.35, 0.85])
        .translate([0.0, 0.0, crown_z + CROWN_H * 0.55])
    )

    petals = [petal(2 * np.pi * i / PETAL_N, crown_z) for i in range(PETAL_N)]

    # Tapered stem that flares from the crown into the bail.
    stem_z = crown_z + CROWN_H - STEM_OVERLAP
    stem = (
        m3d.Manifold.cylinder(STEM_H, STEM_R0, STEM_R1, N)
        .translate([0.0, 0.0, stem_z])
    )
    # Beaded shoulder so the torus meets a finished jewelry edge.
    shoulder = (
        m3d.Manifold.sphere(STEM_R1 + 0.65, N)
        .scale([1.05, 1.05, 0.72])
        .translate([0.0, 0.0, stem_z + STEM_H - 0.15])
    )
    # Small decorative collar ring under the shoulder.
    collar = (
        m3d.Manifold.cylinder(0.7, STEM_R0 * 0.95, STEM_R1 + 0.35, N)
        .translate([0.0, 0.0, stem_z + STEM_H * 0.35])
    )

    loop_z = stem_z + STEM_H + major * 0.5
    loop = torus(major, minor).translate([0.0, 0.0, loop_z])

    parts = [crown, dome, stem, shoulder, collar, loop, *petals]
    return m3d.Manifold.batch_boolean(parts, m3d.OpType.Add)


def foot_solid() -> m3d.Manifold:
    """Tall pedestal + flat bed disk. Raises the ball so supports snap cleanly."""
    foot = m3d.Manifold.cylinder(FOOT_H, FOOT_R, FOOT_R * 0.95, N)
    # Two-step taper: mid waist then flare into the south pole.
    mid = (
        m3d.Manifold.cylinder(PEDESTAL_H * 0.55, FOOT_R * 0.72, PEDESTAL_MID_R, N)
        .translate([0.0, 0.0, FOOT_H - 0.15])
    )
    top = (
        m3d.Manifold.cylinder(PEDESTAL_H * 0.55, PEDESTAL_MID_R, PEDESTAL_TOP_R, N)
        .translate([0.0, 0.0, FOOT_H + PEDESTAL_H * 0.45])
    )
    return m3d.Manifold.batch_boolean([foot, mid, top], m3d.OpType.Add)


def scale_ball(mesh: trimesh.Trimesh, target_d: float):
    extents = mesh.extents
    scale = target_d / float(max(extents))
    verts = np.asarray(mesh.vertices, dtype=np.float64) * scale
    out = trimesh.Trimesh(vertices=verts, faces=mesh.faces.copy(), process=False)
    # Center XY on origin; sit flat on z = 0 for now (pedestal lifts later).
    bounds = out.bounds
    center_xy = (bounds[0, :2] + bounds[1, :2]) / 2
    out.vertices[:, 0] -= center_xy[0]
    out.vertices[:, 1] -= center_xy[1]
    out.vertices[:, 2] -= out.vertices[:, 2].min()
    return out, scale


def paint_previews(mesh: trimesh.Trimesh, color: str = "#e07a3d") -> None:
    """Shaded PNG previews (same painter as MakerWorld import)."""
    width, height = 960, 640
    points = np.asarray(mesh.vertices, dtype=np.float64)
    faces = np.asarray(mesh.faces, dtype=np.int64)
    # Keep every face that touches the hang bail / pedestal so the earring
    # attachment stays visible after the lattice is thinned for the PNG.
    z = points[:, 2]
    zmax = float(z.max())
    keep = (z[faces].max(axis=1) > zmax - 12.0) | (z[faces].min(axis=1) < 7.0)
    if len(faces) > 18000:
        stride = int(np.ceil((~keep).sum() / max(18000 - int(keep.sum()), 1)))
        body = np.where(~keep)[0][:: max(stride, 1)]
        faces = faces[np.unique(np.concatenate([body, np.where(keep)[0]]))]

    def paint(view: str) -> Image.Image:
        image = Image.new("RGB", (width, height), (243, 236, 223))
        draw = ImageDraw.Draw(image)
        light = np.array([0.2, -0.35, 0.91]) if view == "top" else np.array([0.35, -0.45, 0.82])
        light = light / np.linalg.norm(light)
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
        minimum = screen.min(axis=0)
        maximum = screen.max(axis=0)
        span = np.maximum(maximum - minimum, 1e-6)
        scale = min((width - 56) / span[0], (height - 56) / span[1])
        origin = np.array([(width - span[0] * scale) / 2, (height - span[1] * scale) / 2])
        pixels = (screen - minimum) * scale + origin
        rgb = tuple(int(color.lstrip("#")[i:i + 2], 16) for i in (0, 2, 4))
        tris = points[faces]
        normals = np.cross(tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0])
        lengths = np.linalg.norm(normals, axis=1)
        normals = normals / np.maximum(lengths[:, None], 1e-12)
        tone = 0.42 + 0.58 * np.abs(normals @ light)
        flat = pixels[faces]
        mean_depth = depth[faces].mean(axis=1)
        batch = []
        for i in range(len(faces)):
            shade = tone[i]
            fill = tuple(int(channel * shade) for channel in rgb)
            poly = [(float(flat[i, k, 0]), float(flat[i, k, 1])) for k in range(3)]
            batch.append((float(mean_depth[i]), fill, poly))
        batch.sort(key=lambda item: item[0])
        for _, fill, poly in batch:
            draw.polygon(poly, fill=fill)
        return image

    dest = HERE / "renders"
    dest.mkdir(parents=True, exist_ok=True)
    paint("iso").save(dest / "assembled.png", "PNG")
    paint("top").save(dest / "top.png", "PNG")
    cover = paint("iso").resize((640, 427), Image.Resampling.LANCZOS)
    cover.convert("RGB").save(dest / "cover.jpg", "JPEG", quality=85)


def update_manifest(ball_r: float, height: float, span: list[float]) -> None:
    path = HERE / "manifest.json"
    manifest = json.loads(path.read_text())
    manifest["version"] = VERSION
    manifest["updated"] = "2026-12-02"
    manifest["summary"] = (
        "Earring-size spherical airless basketball on a raised pedestal with a "
        "flared fluted hang bail. Personal-use mesh from 3DXAV's MakerWorld model."
    )
    manifest["parts"] = [
        {
            "id": "airless-basketball-v1",
            "name": "AIRLESS BASKETBALL V1",
            "file": f"stl/{OUT_NAME}",
            "color": "#e07a3d",
            "pos": [0, 0, 0],
            "rot": [0, 0, 0],
            "explode": [0, 0, 28],
        }
    ]
    manifest["plates"] = [
        "plates/NBA+Ball_V1.3mf",
        f"plates/earring v{VERSION}.3mf",
    ]
    manifest["renders"] = [
        "renders/cover.jpg",
        "renders/assembled.png",
        "renders/top.png",
    ]
    manifest["camera"] = {
        "target": [0.0, 0.0, round(height / 2, 3)],
        "span": [round(s * 1.35, 3) for s in span],
    }
    history = manifest.get("history") or []
    if not any(h.get("version") == VERSION for h in history):
        history.append({
            "version": VERSION,
            "date": "2026-12-02",
            "note": (
                f"Raised the ball on a {PEDESTAL_H + FOOT_H:.1f} mm pedestal for "
                f"cleaner support breakoff, and replaced the plain loop with a "
                f"flared fluted bail that sinks into the sphere."
            ),
        })
    manifest["history"] = history
    manifest["dims"] = [
        {
            "a": [-ball_r, -ball_r - 4, ball_r + PEDESTAL_H],
            "b": [ball_r, -ball_r - 4, ball_r + PEDESTAL_H],
            "tick": [0, 1, 0],
            "text": f"Ball {BALL_D:.0f} mm",
        },
        {
            "a": [-ball_r - 4, 0, 0],
            "b": [-ball_r - 4, 0, height],
            "tick": [1, 0, 0],
            "text": f"Height {height:.1f} mm",
        },
    ]
    path.write_text(json.dumps(manifest, indent=2) + "\n")


def write_layout(stl_name: str) -> Path:
    layout = {
        "folder": "stl",
        "out": "plates",
        "nozzle": "0.4",
        "part_filament": "Bambu PLA Matte",
        "strength": "lean",
        "plates": [
            {
                "name": f"earring v{VERSION}",
                "objects": {
                    stl_name: [128.0, 128.0],
                },
            }
        ],
    }
    path = HERE / "layout.json"
    path.write_text(json.dumps(layout, indent=2) + "\n")
    return path


def write_comments() -> None:
    path = HERE / "comments.json"
    entries = [
        {
            "id": PREV_COMMENT_ID,
            "author": "",
            "comment": "Shrink this down and make it into an earing",
            "status": "applied",
            "summary": (
                f"Scaled to a {BALL_D:.0f} mm earring with a {LOOP_HOLE} mm hang "
                "loop and a flat bed foot; lattice kept for weight."
            ),
            "version": 3,
            "date": "2026-12-02",
        },
        {
            "id": COMMENT_ID,
            "author": "",
            "comment": (
                "Raise it up higher so that the supports break off easier. "
                "The hook on top needs to feel more fancy and more integrated "
                "into the ball."
            ),
            "status": "applied",
            "summary": (
                f"Raised the ball on a {PEDESTAL_H + FOOT_H:.1f} mm pedestal and "
                "replaced the plain loop with a flared fluted bail sunk into the sphere."
            ),
            "version": VERSION,
            "date": "2026-12-02",
        },
    ]
    existing = []
    if path.is_file():
        existing = json.loads(path.read_text())
    by_id = {c.get("id"): c for c in existing}
    for entry in entries:
        by_id[entry["id"]] = entry
    # Stable order: previous first, then this comment, then any others.
    ordered = []
    for key in (PREV_COMMENT_ID, COMMENT_ID):
        if key in by_id:
            ordered.append(by_id.pop(key))
    ordered.extend(by_id.values())
    path.write_text(json.dumps(ordered, indent=2) + "\n")


def main() -> int:
    src = STL / SRC_NAME
    if not src.is_file():
        sys.exit(f"missing source mesh {src}")
    print(f"load {src.name}", flush=True)
    raw = trimesh.load(src, force="mesh")
    ball, scale = scale_ball(raw, BALL_D)
    # Lift the ball onto the pedestal before attaching the bail.
    lift = PEDESTAL_H + FOOT_H - 0.35  # slight sink into pedestal top
    ball.vertices[:, 2] += lift
    ball_r = float(ball.extents.max()) / 2
    north_z = float(ball.bounds[1][2])
    print(
        f"scale {scale:.5f}  ball_r {ball_r:.3f}  lift {lift:.3f}  "
        f"north_z {north_z:.3f}  extents {ball.extents}",
        flush=True,
    )

    loop = to_trimesh(loop_solid(north_z))
    foot = to_trimesh(foot_solid())
    # Keep the lattice open: append the solid bail and pedestal (no boolean subtract).
    combined = trimesh.util.concatenate([ball, loop, foot])
    verts = np.asarray(combined.vertices, dtype=np.float64)
    verts[:, 2] -= verts[:, 2].min()
    combined = trimesh.Trimesh(vertices=verts, faces=combined.faces, process=False)

    out = STL / OUT_NAME
    combined.export(out)
    print(f"wrote {out.name}  extents {combined.extents}  faces {len(combined.faces)}", flush=True)

    # Drop the previous earring STL so the plate only ships the current cut.
    old = STL / "airless basketball v1 v3.stl"
    if old.is_file() and old != out:
        old.unlink()
        print(f"removed {old.name}", flush=True)

    paint_previews(combined)
    print("wrote renders", flush=True)

    update_manifest(
        ball_r,
        float(combined.extents[2]),
        [float(x) for x in combined.extents],
    )
    write_comments()
    layout = write_layout(OUT_NAME)

    sys.path.insert(0, str(HERE.parent / "scripts"))
    from make_3mf import build as build_3mf

    build_3mf(str(layout))
    print("wrote 3mf plate", flush=True)

    # Remove previous earring plate if present.
    old_plate = HERE / "plates" / "earring v3.3mf"
    if old_plate.is_file():
        old_plate.unlink()
        print(f"removed {old_plate.name}", flush=True)

    catalog = HERE.parent / "catalog.json"
    data = json.loads(catalog.read_text())
    for project in data.get("projects", []):
        if project.get("id") == "spherical-airless-basketball":
            project["version"] = VERSION
            project["summary"] = (
                "Earring-size spherical airless basketball on a raised pedestal "
                "with a flared fluted hang bail. Personal-use mesh from 3DXAV."
            )
            project["thumb"] = "spherical-airless-basketball/renders/cover.jpg"
            break
    catalog.write_text(json.dumps(data, indent=2) + "\n")

    readme = HERE / "README.md"
    text = readme.read_text()
    note = (
        f"\n## Raised bail pass (v{VERSION})\n\n"
        f"Raised the ball on a {PEDESTAL_H + FOOT_H:.1f} mm pedestal so supports "
        f"break off cleaner, and replaced the plain hang loop with a flared "
        f"fluted bail that sinks into the sphere. "
        "`make_earring.py` rebuilds the STL, previews, and plate. "
        "Keep the MakerWorld attribution above.\n"
    )
    if "## Raised bail pass" not in text:
        readme.write_text(text.rstrip() + "\n" + note)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
