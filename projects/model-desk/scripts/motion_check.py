"""Sweep a moving part along a straight axis and report where it collides with fixed parts.

    python motion_check.py moving.stl --fixed base.stl [lid.stl ...] --axis 0 -1 0 --travel 50 [--step 1]

Both STLs must be in their assembled pose (same coordinates as the model's part=9 preview).
Prints the travel ranges with overlap volume > --tol mm^3; "clear" means it moves the whole way.
"""
import argparse
import numpy as np
import trimesh
import manifold3d as m3d


def to_manifold(path):
    m = trimesh.load(path, force="mesh")
    return m3d.Manifold(m3d.Mesh(vert_properties=np.asarray(m.vertices, np.float32),
                                 tri_verts=np.asarray(m.faces, np.uint32)))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("moving")
    ap.add_argument("--fixed", nargs="+", required=True)
    ap.add_argument("--axis", nargs=3, type=float, required=True)
    ap.add_argument("--travel", type=float, required=True)
    ap.add_argument("--step", type=float, default=1.0)
    ap.add_argument("--tol", type=float, default=0.01)
    a = ap.parse_args()

    axis = np.array(a.axis) / np.linalg.norm(a.axis)
    moving = to_manifold(a.moving)
    fixed = [(f, to_manifold(f)) for f in a.fixed]
    hits = []
    for t in np.arange(0, a.travel + 1e-9, a.step):
        moved = moving.translate(list(axis * t))
        for name, f in fixed:
            v = (moved ^ f).volume()
            if v > a.tol:
                hits.append((t, name, v))

    print(f"{a.moving}: travel 0-{a.travel} mm along {a.axis}")
    if not hits:
        print("  clear")
        return
    for name, _ in fixed:
        ts = [(t, v) for t, n, v in hits if n == name]
        if ts:
            print(f"  hits {name}: {ts[0][0]:.1f}-{ts[-1][0]:.1f} mm, max overlap {max(v for _, v in ts):.1f} mm^3")


if __name__ == "__main__":
    main()
