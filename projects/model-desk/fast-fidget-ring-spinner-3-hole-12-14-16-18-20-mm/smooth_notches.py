#!/usr/bin/env python3
"""v3: smooth outer wall, spin notches, rounded finger-hole edges.

MakerWorld mesh edit on the Fast Fidget Ring Spinner. Keeps the print-in-place
bearing core of each size, replaces the faceted outer crust with a circular
wall, cuts rounded side notches for thumb grip, and fillets the finger-hole
rims so the ring is comfortable to wear. Flat bed face at z = 0 is preserved.
"""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

import manifold3d as m3d
import numpy as np
import trimesh
from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
STL = HERE / "stl"
VERSION = 3
SRC_VERSION = 2

H = 10.0
N_SEG = 96
NOTCH_COUNT = 10
NOTCH_DEPTH = 0.75          # how far cutter center sits inside the OD
NOTCH_RADIUS = 1.15         # groove half-width / bite
NOTCH_Z0 = 1.2
NOTCH_Z1 = 8.8
FILLET_R = 0.7
RACE_KEEP = 0.55            # keep original mesh out to (race_inner + RACE_KEEP)
SHELL_OVERLAP = 0.25        # shell starts slightly inside the core cut so union seals
WALL_AFTER_NOTCH = 0.55     # minimum solid wall left outside the race after notches

COLORS = ["#3f7fbf", "#e07a3d", "#3aa36b", "#d05a5a", "#8a6fd0"]
SIZES = [12, 14, 16, 18, 20]


def as_manifold(mesh: trimesh.Trimesh) -> m3d.Manifold:
    man = m3d.Manifold(
        m3d.Mesh(mesh.vertices.astype("float32"), mesh.faces.astype("uint32"))
    )
    if man.status().name != "NoError" or man.is_empty():
        raise RuntimeError(f"not a usable manifold ({man.status().name})")
    return man


def to_trimesh(man: m3d.Manifold) -> trimesh.Trimesh:
    raw = man.to_mesh()
    verts = np.asarray(raw.vert_properties, dtype=np.float64)[:, :3]
    faces = np.asarray(raw.tri_verts, dtype=np.int64)
    return trimesh.Trimesh(vertices=verts, faces=faces, process=False)


def write_mesh(path: Path, mesh: trimesh.Trimesh) -> None:
    verts = np.asarray(mesh.vertices, dtype=np.float64).copy()
    faces = np.asarray(mesh.faces, dtype=np.int64)
    zmin = float(verts[:, 2].min())
    if zmin < -1e-4:
        raise RuntimeError(f"{path.name} sits below bed (min z {zmin:.4f})")
    if abs(zmin) > 1e-6:
        verts[:, 2] -= zmin
    path.parent.mkdir(parents=True, exist_ok=True)
    trimesh.Trimesh(vertices=verts, faces=faces, process=False).export(path)


def cylinder(h: float, r: float, segments: int = N_SEG) -> m3d.Manifold:
    return m3d.Manifold.cylinder(h, r, r, segments)


def probe_annulus(mesh: trimesh.Trimesh, center: np.ndarray, z: float = 5.0) -> tuple[float, float]:
    """Mean inner/outer wall radii of the outer spinner at height z."""
    angles = np.linspace(0.0, 2.0 * np.pi, 72, endpoint=False)
    r0 = 6.0
    r1 = float(np.linalg.norm(mesh.extents[:2]) / 2 + 4.0)
    rs = np.linspace(r0, r1, 120)
    inner = []
    outer = []
    for a in angles:
        ca, sa = np.cos(a), np.sin(a)
        pts = np.column_stack(
            [center[0] + rs * ca, center[1] + rs * sa, np.full_like(rs, z)]
        )
        inside = mesh.contains(pts)
        if inside.any():
            hit = rs[inside]
            inner.append(float(hit.min()))
            outer.append(float(hit.max()))
    if len(outer) < 24:
        raise RuntimeError("could not probe outer radius")
    return float(np.mean(inner)), float(np.mean(outer))


def finger_radius(inner: trimesh.Trimesh, center: np.ndarray) -> float:
    r = np.linalg.norm(inner.vertices[:, :2] - center[:2], axis=1)
    return float(r.min())


def rounded_rim_profile(r_in: float, r_out: float, h: float, fillet: float) -> np.ndarray:
    """CCW (r, z) profile: flat bed, vertical outer wall, filleted top outer corner."""
    f = min(fillet, (r_out - r_in) * 0.45, h * 0.35)
    pts: list[list[float]] = [
        [r_in, 0.0],
        [r_out, 0.0],
        [r_out, h - f],
    ]
    n_arc = 12
    for i in range(1, n_arc + 1):
        a = (np.pi / 2) * i / n_arc  # 0 at +r, to +z
        pts.append([r_out - f + f * np.cos(a), h - f + f * np.sin(a)])
    pts.append([r_in, h])
    coords = np.asarray(pts, dtype=np.float64)
    # Ensure CCW positive area in (r, z).
    area = np.sum(
        coords[:, 0] * np.roll(coords[:, 1], -1)
        - np.roll(coords[:, 0], -1) * coords[:, 1]
    )
    if area < 0:
        coords = coords[::-1].copy()
    return coords.astype(np.float32)


def smooth_shell(center: np.ndarray, r_in: float, r_out: float) -> m3d.Manifold:
    profile = rounded_rim_profile(r_in, r_out, H, FILLET_R)
    solid = m3d.CrossSection([profile]).revolve(N_SEG)
    if solid.status().name != "NoError" or solid.is_empty():
        raise RuntimeError(f"shell revolve failed: {solid.status().name}")
    return solid.translate([float(center[0]), float(center[1]), 0.0])


def notch_cutters(center: np.ndarray, r_out: float, notch_radius: float) -> m3d.Manifold:
    """Vertical rounded grooves around the OD for thumb grip while spinning."""
    depth_r = r_out - NOTCH_DEPTH
    h = NOTCH_Z1 - NOTCH_Z0
    cutters = []
    for i in range(NOTCH_COUNT):
        a = 2.0 * np.pi * i / NOTCH_COUNT
        x = float(center[0] + depth_r * np.cos(a))
        y = float(center[1] + depth_r * np.sin(a))
        rod = cylinder(h, notch_radius, 48).translate([x, y, NOTCH_Z0])
        # Spherical ends so notches are comfortable, not sharp pockets.
        s0 = m3d.Manifold.sphere(notch_radius, 24).translate([x, y, NOTCH_Z0])
        s1 = m3d.Manifold.sphere(notch_radius, 24).translate([x, y, NOTCH_Z1])
        cutters.append(rod + s0 + s1)
    out = cutters[0]
    for c in cutters[1:]:
        out = out + c
    return out


def fillet_finger_hole(inner: m3d.Manifold, center: np.ndarray, finger_r: float) -> m3d.Manifold:
    """Round the top and bottom finger-hole rims (square corner minus quarter disk)."""
    f = FILLET_R
    n = 20
    for z_edge, sign in ((0.0, 1.0), (H, -1.0)):
        # Fillet center sits inside the ring material.
        cx = finger_r + f
        cz = z_edge + sign * f
        # Corner bite: along the face to the fillet tangent, arc through the
        # material, back down the hole wall.
        pts: list[list[float]] = [[finger_r, z_edge], [cx, z_edge]]
        # Bottom: angles -pi/2 -> -pi. Top: +pi/2 -> +pi.
        a0 = -sign * (np.pi / 2)
        a1 = -sign * np.pi
        for i in range(1, n + 1):
            a = a0 + (a1 - a0) * i / n
            pts.append([cx + f * np.cos(a), cz + f * np.sin(a)])
        coords = np.asarray(pts, dtype=np.float64)
        # Drop near-duplicates, ensure CCW.
        keep = [0]
        for i in range(1, len(coords)):
            if np.linalg.norm(coords[i] - coords[keep[-1]]) > 1e-6:
                keep.append(i)
        coords = coords[keep]
        area = np.sum(
            coords[:, 0] * np.roll(coords[:, 1], -1)
            - np.roll(coords[:, 0], -1) * coords[:, 1]
        )
        if area < 0:
            coords = coords[::-1].copy()
        bite = m3d.CrossSection([coords.astype(np.float32)]).revolve(N_SEG)
        if bite.status().name != "NoError" or bite.is_empty():
            raise RuntimeError(f"fillet bite failed at z={z_edge}")
        bite = bite.translate([float(center[0]), float(center[1]), 0.0])
        inner = inner - bite
        if inner.status().name != "NoError" or inner.is_empty():
            raise RuntimeError(f"fillet boolean failed at z={z_edge}: {inner.status().name}")
    return inner


def rebuild_size(path: Path) -> trimesh.Trimesh:
    mesh = trimesh.load(path, force="mesh")
    if isinstance(mesh, trimesh.Scene):
        mesh = trimesh.util.concatenate(tuple(mesh.geometry.values()))
    parts = mesh.split(only_watertight=True)
    if len(parts) != 2:
        raise RuntimeError(f"{path.name}: expected 2 bodies, got {len(parts)}")
    outer_tm, inner_tm = sorted(parts, key=lambda m: -float(m.volume))
    oc = (outer_tm.bounds[0] + outer_tm.bounds[1]) / 2.0
    ic = (inner_tm.bounds[0] + inner_tm.bounds[1]) / 2.0
    # Keep XY centers; both should match closely.
    center = (oc + ic) / 2.0

    r_race, r_out = probe_annulus(outer_tm, center)
    r_core = r_race + RACE_KEEP
    r_shell_in = r_core - SHELL_OVERLAP
    # Cap notch bite so the race wall stays thick enough to print.
    max_bite = max(r_out - (r_race + WALL_AFTER_NOTCH), 0.6)
    notch_radius = min(NOTCH_RADIUS, max_bite - NOTCH_DEPTH + 0.15)
    if notch_radius < 0.7:
        notch_radius = 0.7
    finger_r = finger_radius(inner_tm, center)
    print(
        f"  {path.name}: r_race={r_race:.3f} r_out={r_out:.3f} r_core={r_core:.3f} "
        f"notch_r={notch_radius:.3f} finger_r={finger_r:.3f} "
        f"center={center.round(2).tolist()}"
    )

    outer = as_manifold(outer_tm)
    inner = as_manifold(inner_tm)

    # Keep bearing race / print-in-place core; replace crust with smooth shell.
    keep = cylinder(H + 2.0, r_core, N_SEG).translate(
        [float(center[0]), float(center[1]), -1.0]
    )
    core = outer ^ keep  # intersection
    if core.status().name != "NoError" or core.is_empty():
        raise RuntimeError(f"core intersect failed: {core.status().name}")

    shell = smooth_shell(center, r_shell_in, r_out)
    if shell.status().name != "NoError" or shell.is_empty():
        raise RuntimeError(f"shell failed: {shell.status().name}")

    new_outer = core + shell
    if new_outer.status().name != "NoError" or new_outer.is_empty():
        raise RuntimeError(f"outer union failed: {new_outer.status().name}")

    # Cut notches from the finished outer so the core cannot refill them.
    new_outer = new_outer - notch_cutters(center, r_out, float(notch_radius))
    if new_outer.status().name != "NoError" or new_outer.is_empty():
        raise RuntimeError(f"notch cut failed: {new_outer.status().name}")

    new_inner = fillet_finger_hole(inner, center, finger_r)

    combined = m3d.Manifold.compose([new_outer, new_inner])
    out = to_trimesh(combined)
    # Preserve original XY placement; compose already uses absolute coords.
    if float(out.bounds[0, 2]) < -0.05:
        raise RuntimeError(f"result below bed: {out.bounds[0, 2]}")
    bodies = out.split(only_watertight=False)
    if len(bodies) < 2:
        raise RuntimeError(f"print-in-place bodies lost ({len(bodies)})")
    return out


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
            if len(faces) > 40000:
                faces = faces[:: int(np.ceil(len(faces) / 40000))]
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
            color = tuple(int(COLORS[index % len(COLORS)].lstrip("#")[i:i + 2], 16) for i in (0, 2, 4))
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
    # Archive previous renders once.
    before = dest / "before-v2"
    if not before.is_dir():
        before.mkdir(parents=True, exist_ok=True)
        for name in ("assembled.png", "top.png", "cover.jpg"):
            src = dest / name
            if src.is_file() and not (before / name).is_file():
                (before / name).write_bytes(src.read_bytes())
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
    for i, size in enumerate(SIZES):
        parts.append({
            "id": f"spinner-ver3-{size}mm",
            "name": f"spinner ver3 {size}mm",
            "file": f"stl/spinner ver3 {size}mm v{VERSION}.stl",
            "color": COLORS[i],
            "pos": [0, 0, 0],
            "rot": [0, 0, 0],
            "explode": [0, 0, 28 + 18 * i],
        })
    manifest["version"] = VERSION
    manifest["updated"] = "2026-12-03"
    manifest["summary"] = (
        "Fast Fidget Ring Spinner with a smooth circular outer wall, rounded "
        "spin notches for grip, and filleted finger-hole edges for comfort. "
        "Five sizes; print-in-place bearing kept. Personal-use mesh from Mr_Andre."
    )
    manifest["makerworld"]["download"] = (
        "Creator files with a smooth notched outer wall and rounded finger-hole "
        f"edges. The downloadable plate is the {SIZES[2]} mm model."
    )
    manifest["parts"] = parts
    plate_name = f"plates/Spinner ver3 16mm smooth notches v{VERSION}.3mf"
    manifest["plates"] = [plate_name]
    manifest["renders"] = [
        "renders/cover.jpg",
        "renders/assembled.png",
        "renders/top.png",
    ]
    manifest["camera"] = {
        "target": [round(center[0], 3), round(center[1], 3), round(center[2], 3)],
        "span": [round(s * 1.15, 3) for s in span],
    }
    history = manifest.get("history") or []
    if not any(h.get("version") == VERSION for h in history):
        history.append({
            "version": VERSION,
            "date": "2026-12-03",
            "note": (
                "Circular smooth outer wall with 10 rounded spin notches; "
                "finger-hole top/bottom rims filleted for wear comfort. "
                "Print-in-place bearing core unchanged. Plate is the 16 mm mesh."
            ),
        })
    manifest["history"] = history
    path.write_text(json.dumps(manifest, indent=2) + "\n")


def write_layout() -> Path:
    layout = {
        "folder": "stl",
        "out": "plates",
        "nozzle": "0.4",
        "part_filament": "Bambu PLA Matte",
        "strength": "lean",
        "plates": [
            {
                "name": f"Spinner ver3 16mm smooth notches v{VERSION}",
                "objects": {
                    f"spinner ver3 16mm v{VERSION}.stl": [128.0, 128.0],
                },
            }
        ],
    }
    path = HERE / "layout.json"
    path.write_text(json.dumps(layout, indent=2) + "\n")
    return path


def update_project_comments() -> None:
    path = HERE / "comments.json"
    existing = json.loads(path.read_text()) if path.is_file() else []
    entry = {
        "id": "mx7urwkn-1u4d0d4t",
        "author": "",
        "comment": (
            "Smooth the surface but also add notches to make it easier to spin. "
            "It should be comfortable to wear"
        ),
        "status": "applied",
        "summary": (
            "Smooth circular outer wall with 10 rounded spin notches; "
            "finger-hole rims filleted for comfort. Bearing core unchanged."
        ),
        "version": VERSION,
        "date": "2026-12-03",
    }
    by_id = {c.get("id"): c for c in existing}
    by_id[entry["id"]] = entry
    # Keep prior import note first.
    ordered = []
    for key in ("mx7pmrf9-3j2p3v63", "mx7urwkn-1u4d0d4t"):
        if key in by_id:
            ordered.append(by_id.pop(key))
    ordered.extend(by_id.values())
    path.write_text(json.dumps(ordered, indent=2) + "\n")


def update_readme() -> None:
    path = HERE / "README.md"
    path.write_text(
        "# Fast Fidget Ring Spinner: 3 hole 12/14/16/18/20 mm\n"
        "\n"
        "Imported from MakerWorld for personal use. This is a mesh, not a parametric "
        "model. Open it in the Model Desk editor to move, cut, combine, or add shapes. "
        "There are no parametric sliders.\n"
        "\n"
        "- Maker: Mr_Andre\n"
        "- License: Standard Digital File License\n"
        "- Link: https://makerworld.com/en/models/865564-fast-fidget-ring-spinner-3-hole-12-14-16-18-20-mm\n"
        "\n"
        f"v{VERSION} keeps a smooth circular outer wall, adds rounded spin notches for "
        "grip, and fillets the finger-hole edges so it is comfortable to wear. The "
        "inner bearing teeth and print-in-place spin are unchanged. The downloadable "
        "plate is the 16 mm model.\n"
        "\n"
        "Keep this attribution with the model. Do not drop the author or the license.\n"
    )


def update_import_note() -> None:
    path = HERE / "import.json"
    data = json.loads(path.read_text())
    data["updatedAt"] = "2026-12-03"
    data["note"] = (
        "Personal use only. Keep the author, license, and original link with this "
        f"model. v{VERSION}: smooth circular outer wall, rounded spin notches, "
        "filleted finger-hole edges; plate is the 16 mm mesh."
    )
    path.write_text(json.dumps(data, indent=2) + "\n")


def main() -> int:
    meshes: list[trimesh.Trimesh] = []
    stl_names: list[str] = []

    for size in SIZES:
        src = STL / f"spinner ver3 {size}mm v{SRC_VERSION}.stl"
        if not src.is_file():
            raise FileNotFoundError(src)
        print(f"rebuild {size}mm from {src.name}")
        mesh = rebuild_size(src)
        dest = STL / f"spinner ver3 {size}mm v{VERSION}.stl"
        write_mesh(dest, mesh)
        stl_names.append(dest.name)
        bodies = mesh.split(only_watertight=False)
        print(
            f"  wrote {dest.name}  ext={(mesh.bounds[1]-mesh.bounds[0]).round(2).tolist()}  "
            f"bodies={len(bodies)}  faces={len(mesh.faces)}"
        )
        meshes.append(mesh)

    # Drop previous version STLs so the folder only ships the current set.
    for old in STL.glob("*.stl"):
        if old.name not in stl_names:
            old.unlink()
            print("removed", old.name)

    # Remove prior plate so only the new one remains.
    plates = HERE / "plates"
    if plates.is_dir():
        for old in plates.glob("*.3mf"):
            old.unlink()
            print("removed", old.name)

    paint_previews(meshes)
    update_manifest(meshes)
    layout = write_layout()
    update_project_comments()
    update_readme()
    update_import_note()

    root = HERE.parent
    check = [
        sys.executable,
        str(root / "scripts" / "check_mesh.py"),
        *[str(STL / n) for n in stl_names],
    ]
    print("mesh check...")
    proc = subprocess.run(check, capture_output=True, text=True)
    print(proc.stdout)
    if proc.returncode != 0:
        print(proc.stderr, file=sys.stderr)
        return proc.returncode
    for line in (proc.stdout or "").splitlines():
        if "TOO BIG" in line:
            raise RuntimeError(line)
        if "manifold" in line and "NoError" not in line:
            raise RuntimeError(line)
        if "min z" in line:
            import re
            m = re.search(r"min z ([-0-9.]+)", line)
            if m and float(m.group(1)) < -0.05:
                raise RuntimeError(line)

    sys.path.insert(0, str(root / "scripts"))
    from make_3mf import build as build_3mf

    build_3mf(str(layout), check=True)
    print(f"done v{VERSION} smooth + notches")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:  # noqa: BLE001
        print(f"failed: {exc}", file=sys.stderr)
        raise
