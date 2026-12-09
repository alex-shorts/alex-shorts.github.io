"""Crayon case rebuilt as a build123d B-rep from measured band profiles (crayon_profiles.json).
Named parameters below drive the model; plan-view profiles (maze ribs, walls, latches) are measured data.

Usage (from repo root):
  python projects/model-desk/cad/examples/crayon_case_param.py [out_prefix] [KEY=VALUE ...]
  e.g. WALL_H=39.58 LID_HOLE_D=5

Profiles JSON lives next to this script by default. For the desk demo, prefer the copy under
projects/model-desk/crayon-case/ (same script + profiles + exports).
"""
from __future__ import annotations

import json
import os
import sys

from build123d import *

_HERE = os.path.dirname(os.path.abspath(__file__))
_PROFILES = os.environ.get(
    "CRAYON_PROFILES",
    os.path.join(_HERE, "crayon_profiles.json"),
)
P = json.load(open(_PROFILES))
B = P["bands"]


def zone_h(z):
    bs = [b for b in B if b["zone"] == z]
    return round(bs[-1]["z1"] - bs[0]["z0"], 3)


# ---- named parameters (defaults = measured from the source STL) ----------------------------
PARAMS = dict(
    BOTTOM_RIB_H=zone_h("bottom_ribs"),  # 1.2  maze ribs under the floor
    FLOOR_T=zone_h("floor"),  # 0.8
    WALL_H=zone_h("wall"),  # 29.58 floor top -> lid underside
    LID_T=zone_h("lid"),  # 0.92
    TOP_RIB_H=zone_h("top_ribs"),  # 1.2  maze ribs on the lid
    LID_HOLE_D=0.0,  # optional through-hole in lid+ribs (0 = none)
    LID_HOLE_X=50.0,
    LID_HOLE_Y=37.0,
)
args = [a for a in sys.argv[1:] if "=" in a]
for a in args:
    k, v = a.split("=")
    assert k in PARAMS, k
    PARAMS[k] = float(v)
prefix = next((a for a in sys.argv[1:] if "=" not in a), "crayon_case_rebuild")


# ---- band heights: each zone is scaled to its parameter; the WALL zone keeps every feature band
# at its measured height and absorbs the change in its tallest plain band (the "stretch band").
def heights():
    hs = []
    for i, b in enumerate(B):
        h = b["z1"] - b["z0"]
        zone = b["zone"]
        key = {
            "bottom_ribs": "BOTTOM_RIB_H",
            "floor": "FLOOR_T",
            "lid": "LID_T",
            "top_ribs": "TOP_RIB_H",
        }.get(zone)
        if key:
            h *= PARAMS[key] / zone_h(zone)
        if i == P["stretch_band"]:
            h += PARAMS["WALL_H"] - zone_h("wall")
        assert h > 0, f"band {i} collapsed"
        hs.append(h)
    return hs


def band_solid(b, z0, h):
    sol = []
    for poly in b["polys"]:
        outer = Wire.make_polygon([Vector(x, y, 0) for x, y in poly["outer"]], close=True)
        holes = [Wire.make_polygon([Vector(x, y, 0) for x, y in hh], close=True) for hh in poly["holes"]]
        sol.append(Pos(0, 0, z0) * extrude(Face(outer, holes), h, dir=(0, 0, 1)))
    return sol


solids, z = [], 0.0
for b, h in zip(B, heights()):
    solids += band_solid(b, z, h)
    z += h
part = solids[0].fuse(*solids[1:]).clean()
if PARAMS["LID_HOLE_D"] > 0:
    part = part - Pos(PARAMS["LID_HOLE_X"], PARAMS["LID_HOLE_Y"], z) * Cylinder(
        PARAMS["LID_HOLE_D"] / 2, 10, align=(Align.CENTER, Align.CENTER, Align.MAX)
    )
part = Solid(part) if not isinstance(part, Solid) and len(part.solids()) == 1 else part

if __name__ == "__main__":
    print(
        "params",
        PARAMS,
        "height %.3f" % z,
        "valid",
        part.is_valid,
        "solids",
        len(part.solids()),
        "faces",
        len(part.faces()),
        "vol %.1f" % part.volume,
    )
    export_stl(part, prefix + ".stl", tolerance=0.01, angular_tolerance=0.1)
    export_step(part, prefix + ".step")
    mm = Mesher()
    mm.add_shape(part, linear_deflection=0.01, angular_deflection=0.1)
    mm.write(prefix + ".3mf")
