"""Measure an orthogonal (2.5D-stackable) STL: find every horizontal face level, slice the mesh
(manifold3d) in each band, and write the band table + plan profiles to JSON for the build123d script.
Also reports RANSAC planes (pyransac3d) as an independent check of the plane levels.

Usage (from repo root or any cwd):
  python projects/model-desk/cad/stack_extract.py source.stl profiles.json
"""
from __future__ import annotations

import json
import sys

import manifold3d as m3
import numpy as np
import pyransac3d as pyrsc
import trimesh
from shapely.geometry import Polygon
from shapely.ops import unary_union

SRC = sys.argv[1]
OUT = sys.argv[2]
m = trimesh.load(SRC, process=True)
M = m3.Manifold(m3.Mesh(np.asarray(m.vertices, np.float32), np.asarray(m.faces, np.uint32)))
assert M.status().name == "NoError", M.status()
# 1. plane levels from face normals (exact for CAD-exported STL)
hz = np.abs(m.face_normals[:, 2]) > 0.999
levels = sorted(set(np.round(m.triangles_center[hz][:, 2], 2)))
# merge levels closer than 0.03 mm (mesh noise / coincident-face slivers)
lv = [levels[0]]
for z in levels[1:]:
    if z - lv[-1] > 0.03:
        lv.append(z)
    else:
        lv[-1] = round((lv[-1] + z) / 2, 3) if z != levels[-1] else z
slanted = (np.abs(m.face_normals[:, 2]) < 0.999) & (np.abs(m.face_normals[:, 2]) > 0.001)
slanted_area = float(m.area_faces[slanted].sum())
# 2. RANSAC check: fit planes to a sampled point cloud, peel inliers
pts, _ = trimesh.sample.sample_surface(m, 60000, seed=0)
ransac = []
rest = pts.copy()
for _ in range(12):
    if len(rest) < 500:
        break
    eq, inl = pyrsc.Plane().fit(rest, thresh=0.02, maxIteration=400)
    if len(inl) < 300:
        break
    ransac.append(dict(eq=[round(float(v), 4) for v in eq], inliers=int(len(inl))))
    rest = np.delete(rest, inl, axis=0)


def to_shape(cs):
    P = [Polygon(p) for p in cs.to_polygons() if len(p) > 2]
    pos = unary_union([p.buffer(0) for p in P if p.exterior.is_ccw])
    neg = unary_union([p.buffer(0) for p in P if not p.exterior.is_ccw])
    s = pos.difference(neg).buffer(0)
    s = s.simplify(0.002, preserve_topology=True)
    geoms = [g for g in getattr(s, "geoms", [s]) if g.area > 0.01]
    clean = []
    for g in geoms:
        holes = [h for h in g.interiors if Polygon(h).area > 0.01]
        clean.append(Polygon(g.exterior, holes))
    return clean


bands = []
for a, b in zip(lv[:-1], lv[1:]):
    polys = to_shape(M.slice((a + b) / 2))
    bands.append(
        dict(
            z0=float(a),
            z1=float(b),
            area=round(sum(p.area for p in polys), 2),
            polys=[
                dict(
                    outer=[[round(x, 3), round(y, 3)] for x, y in p.exterior.coords[:-1]],
                    holes=[[[round(x, 3), round(y, 3)] for x, y in h.coords[:-1]] for h in p.interiors],
                )
                for p in polys
            ],
        )
    )
# 3. label zones (box-like parts): floor = largest-area band in lower half, lid = largest in upper half.
#    Parts that are not closed boxes just get zone 'body'.
H = lv[-1]
try:
    lower = [i for i, bd in enumerate(bands) if bd["z1"] <= H / 2]
    upper = [i for i, bd in enumerate(bands) if bd["z0"] >= H / 2]
    floor = max(lower, key=lambda i: bands[i]["area"])
    lid = max(upper, key=lambda i: bands[i]["area"])
    lid_bands = [i for i in upper if bands[i]["area"] > 0.9 * bands[lid]["area"]]
    for i, bd in enumerate(bands):
        bd["zone"] = (
            "bottom_ribs"
            if i < floor
            else "floor"
            if i == floor
            else "wall"
            if i < min(lid_bands)
            else "lid"
            if i in lid_bands
            else "top_ribs"
        )
except ValueError:
    for bd in bands:
        bd["zone"] = "body"
wall = [i for i, bd in enumerate(bands) if bd["zone"] in ("wall", "body")] or list(range(len(bands)))
stretch = max(wall, key=lambda i: bands[i]["z1"] - bands[i]["z0"])  # tallest band: absorbs height edits
json.dump(
    dict(
        source=SRC,
        levels=lv,
        slanted_face_area_mm2=slanted_area,
        ransac_planes=ransac,
        stretch_band=stretch,
        bands=bands,
    ),
    open(OUT, "w"),
)
print(
    "levels",
    len(lv),
    "bands",
    len(bands),
    "stretch band",
    stretch,
    bands[stretch]["z0"],
    bands[stretch]["z1"],
    "slanted face area %.2f mm2" % slanted_area,
)
for z in sorted(set(bd["zone"] for bd in bands)):
    zb = [bd for bd in bands if bd["zone"] == z]
    print(z, round(zb[0]["z0"], 3), round(zb[-1]["z1"], 3), len(zb), "bands")
print("RANSAC planes (a,b,c,d / inliers):")
for r in ransac:
    print(" ", r)
