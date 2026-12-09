"""Two-way surface deviation between an original STL and a rebuild STL + same-camera overlay/heatmap PNGs.

Usage:
  python projects/model-desk/cad/deviation.py original.stl rebuild.stl out_prefix [view=iso|top]
"""
from __future__ import annotations

import json
import os
import sys

import numpy as np
import trimesh

os.environ.setdefault("PYOPENGL_PLATFORM", "egl")
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import pyrender

N = int(os.environ.get("DEV_N", 150000))


def load(p):
    return trimesh.load(p, force="mesh", process=True)


def dist(mesh, pts, chunk=4000):
    return np.concatenate(
        [trimesh.proximity.closest_point(mesh, pts[i : i + chunk])[1] for i in range(0, len(pts), chunk)]
    )


def one_way(a, b, n, seed):
    pts, _ = trimesh.sample.sample_surface(a, n, seed=seed)
    return dist(b, pts)


def stats(d):
    return dict(
        max=float(d.max()),
        mean=float(d.mean()),
        p99=float(np.percentile(d, 99)),
        within_0_1=float((d <= 0.1).mean() * 100),
        within_0_2=float((d <= 0.2).mean() * 100),
    )


def lookat(eye, t):
    f = t - eye
    f /= np.linalg.norm(f)
    u = np.array([0, 0, 1.0])
    if abs(f @ u) > 0.99:
        u = np.array([0, 1.0, 0])
    r = np.cross(f, u)
    r /= np.linalg.norm(r)
    u2 = np.cross(r, f)
    P = np.eye(4)
    P[:3, 0] = r
    P[:3, 1] = u2
    P[:3, 2] = -f
    P[:3, 3] = eye
    return P


def render(meshes, target, d, mag, S=700):
    sc = pyrender.Scene(bg_color=(1, 1, 1, 1), ambient_light=(0.3, 0.3, 0.3))
    for m, kw in meshes:
        sc.add(pyrender.Mesh.from_trimesh(m, **kw))
    d = np.array(d, float)
    d /= np.linalg.norm(d)
    eye = target + d * 400
    sc.add(pyrender.OrthographicCamera(xmag=mag, ymag=mag, znear=1, zfar=1000), pose=lookat(eye, target))
    sc.add(
        pyrender.DirectionalLight(color=np.ones(3), intensity=1.6),
        pose=lookat(eye + np.array([-150, -80, 200]), target),
    )
    sc.add(
        pyrender.DirectionalLight(color=np.ones(3), intensity=0.6),
        pose=lookat(eye + np.array([200, 100, 50]), target),
    )
    r = pyrender.OffscreenRenderer(S, S)
    img, dep = r.render(sc)
    r.delete()
    img = img.copy()
    img[dep == 0] = 255
    return img


def mat(c):
    return pyrender.MetallicRoughnessMaterial(baseColorFactor=c, metallicFactor=0, roughnessFactor=0.8)


if __name__ == "__main__":
    orig, reb, pre = sys.argv[1], sys.argv[2], sys.argv[3]
    view = sys.argv[4] if len(sys.argv) > 4 else "iso"
    A, B = load(orig), load(reb)
    d_ab = one_way(A, B, N, 1)
    d_ba = one_way(B, A, N, 2)
    both = np.concatenate([d_ab, d_ba])
    res = dict(
        original=orig,
        rebuild=reb,
        orig_to_rebuild=stats(d_ab),
        rebuild_to_orig=stats(d_ba),
        two_way=stats(both),
        hausdorff=float(max(d_ab.max(), d_ba.max())),
        rebuild_watertight=bool(B.is_watertight),
        rebuild_zmin=float(B.bounds[0][2]),
        orig_volume=float(A.volume),
        rebuild_volume=float(B.volume),
        orig_bbox=A.extents.tolist(),
        rebuild_bbox=B.extents.tolist(),
    )
    nz = B.face_normals[:, 2]
    z0 = B.bounds[0][2]
    res["rebuild_bed_contact_mm2"] = float(
        B.area_faces[(nz < -0.999) & (B.triangles_center[:, 2] < z0 + 0.01)].sum()
    )
    nz = A.face_normals[:, 2]
    z0 = A.bounds[0][2]
    res["orig_bed_contact_mm2"] = float(
        A.area_faces[(nz < -0.999) & (A.triangles_center[:, 2] < z0 + 0.01)].sum()
    )
    gate = dict(
        hausdorff_max_mm=0.2,
        within_0_1_min_pct=99.0,
        pass_hausdorff=res["hausdorff"] <= 0.2,
        pass_within_0_1=res["two_way"]["within_0_1"] >= 99.0,
    )
    gate["pass"] = bool(gate["pass_hausdorff"] and gate["pass_within_0_1"])
    res["gate"] = gate
    json.dump(res, open(pre + "_deviation.json", "w"), indent=1)
    print(json.dumps({k: v for k, v in res.items() if k not in ("original", "rebuild")}, indent=1))
    # ---- renders (same camera for all panels)
    c = (A.bounds[0] + A.bounds[1]) / 2
    mag = max(A.extents[:2]) * 0.62
    d = (0.7, -1.1, 0.9) if view == "iso" else (0.0001, -0.0001, 1)
    # heatmap: original surface coloured by distance to rebuild (subdivided so colours resolve)
    v, f = trimesh.remesh.subdivide_to_size(A.vertices, A.faces, max_edge=1.0)
    H = trimesh.Trimesh(v, f, process=False)
    dv = dist(B, H.vertices)
    cmap = plt.get_cmap("turbo")
    vmax = 0.2
    H.visual.vertex_colors = (cmap(np.clip(dv / vmax, 0, 1)) * 255).astype(np.uint8)
    panels = [
        ("original STL", render([(A, dict(material=mat((0.85, 0.45, 0.35, 1)), smooth=False))], c, d, mag)),
        ("build123d rebuild", render([(B, dict(material=mat((0.35, 0.55, 0.85, 1)), smooth=False))], c, d, mag)),
        (
            "overlay (orange=orig, blue=rebuild;\nspeckle = surfaces coincide)",
            render(
                [
                    (A, dict(material=mat((0.9, 0.45, 0.3, 1)), smooth=False)),
                    (B, dict(material=mat((0.3, 0.5, 0.9, 1)), smooth=False)),
                ],
                c,
                d,
                mag,
            ),
        ),
        ("deviation: original -> rebuild (mm)", render([(H, dict(smooth=False))], c, d, mag)),
    ]
    fig, ax = plt.subplots(1, 4, figsize=(22, 6.2))
    for a, (t, im) in zip(ax, panels):
        a.imshow(im)
        a.set_title(t, fontsize=11)
        a.axis("off")
    sm = plt.cm.ScalarMappable(cmap=cmap, norm=plt.Normalize(0, vmax))
    fig.colorbar(sm, ax=ax[3], fraction=0.046, label="mm (clipped at 0.2)")
    tw = res["two_way"]
    fig.suptitle(
        f"{os.path.basename(orig)} vs {os.path.basename(reb)}: Hausdorff {res['hausdorff']:.3f} mm, mean {tw['mean']:.4f} mm, "
        f"{tw['within_0_1']:.3f}% <=0.1 mm, {tw['within_0_2']:.3f}% <=0.2 mm (two-way, {2 * N} samples)",
        fontsize=12,
    )
    plt.tight_layout()
    fig.savefig(pre + f"_overlay_heatmap_{view}.png", dpi=90)
    print("wrote", pre + f"_overlay_heatmap_{view}.png")
    if not gate["pass"]:
        sys.exit(2)
