"""Validate STLs before slicing: size, bed fit, manifold status, body count, and bare (floating) regions.

    python check_mesh.py part.stl [more.stl ...] [--layer 0.2] [--bed 256]

trimesh reports degenerate triangles as "not watertight"; manifold3d's status is the reliable check.
Bare regions = areas with nothing in the layer below (wider than a 45 deg step). Short bridges such as
small recess ceilings are fine; large ones need a design change or support.
"""
import argparse
import numpy as np
import trimesh
import manifold3d as m3d
from shapely.ops import unary_union


def bare_regions(mesh, layer, min_area=1.0):
    zs = np.arange(layer / 2, mesh.bounds[1][2], layer)
    prev, found = None, []
    for z, sec in zip(zs, mesh.section_multiplane([0, 0, 0], [0, 0, 1], zs)):
        if sec is None:
            prev = None
            continue
        cur = unary_union([p.buffer(0) for p in sec.polygons_full])
        if prev is not None:
            bare = cur.difference(prev.buffer(layer * 1.5))
            for g in getattr(bare, "geoms", [bare]):
                if g.area > min_area:
                    x0, y0, x1, y1 = g.bounds
                    found.append(f"z={z:6.2f}  x {x0:6.1f}-{x1:6.1f}  y {y0:6.1f}-{y1:6.1f}  {g.area:7.1f} mm2")
        prev = cur
    return found


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("stl", nargs="+")
    ap.add_argument("--layer", type=float, default=0.2)
    ap.add_argument("--bed", type=float, default=256)
    a = ap.parse_args()
    for f in a.stl:
        t = trimesh.load(f)
        man = m3d.Manifold(m3d.Mesh(t.vertices.astype("float32"), t.faces.astype("uint32")))
        ext = [round(float(v), 1) for v in t.extents]
        fits = "fits" if max(ext[:2]) <= a.bed and min(ext[:2]) <= a.bed and ext[2] <= 261 else "TOO BIG"
        print(f"{f}\n  size {ext} mm ({fits} {a.bed:.0f} bed)  min z {t.bounds[0][2]:.2f}"
              f"  manifold {man.status().name}  bodies {len(man.decompose())}  volume {man.volume():.0f} mm3")
        bare = bare_regions(t, a.layer)
        print("  bare regions: none" if not bare else "  bare regions:\n    " + "\n    ".join(bare[:30]))


if __name__ == "__main__":
    main()
