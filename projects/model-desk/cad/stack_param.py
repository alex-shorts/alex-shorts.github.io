"""Generic 2.5D 'band stack' rebuild: one build123d extrusion per measured Z band (profiles JSON from
stack_extract.py), fused into one B-rep solid. Named parameters: Z0 (base), EXTRA_H (added to the stretch
band), HOLE_D/HOLE_X/HOLE_Y (optional vertical through-hole).

Usage:
  python projects/model-desk/cad/stack_param.py profiles.json out_prefix [EXTRA_H=..] [HOLE_D=.. HOLE_X=.. HOLE_Y=..]
"""
from __future__ import annotations

import json
import sys

from build123d import *

P = json.load(open(sys.argv[1]))
prefix = sys.argv[2]
B = P["bands"]
PARAMS = dict(Z0=B[0]["z0"], EXTRA_H=0.0, HOLE_D=0.0, HOLE_X=0.0, HOLE_Y=0.0)
for a in sys.argv[3:]:
    k, v = a.split("=")
    assert k in PARAMS, k
    PARAMS[k] = float(v)
solids, z = [], PARAMS["Z0"]
for i, b in enumerate(B):
    h = b["z1"] - b["z0"] + (PARAMS["EXTRA_H"] if i == P["stretch_band"] else 0)
    for poly in b["polys"]:
        outer = Wire.make_polygon([Vector(x, y, 0) for x, y in poly["outer"]], close=True)
        holes = [Wire.make_polygon([Vector(x, y, 0) for x, y in hh], close=True) for hh in poly["holes"]]
        solids.append(Pos(0, 0, z) * extrude(Face(outer, holes), h, dir=(0, 0, 1)))
    z += h
part = solids[0].fuse(*solids[1:]).clean() if len(solids) > 1 else solids[0]
if PARAMS["HOLE_D"] > 0:
    part = part - Pos(PARAMS["HOLE_X"], PARAMS["HOLE_Y"], PARAMS["Z0"] - 1) * Cylinder(
        PARAMS["HOLE_D"] / 2, z + 2, align=(Align.CENTER, Align.CENTER, Align.MIN)
    )
print(PARAMS, "top z %.3f" % z, "valid", part.is_valid, "solids", len(part.solids()), "faces", len(part.faces()), "vol %.1f" % part.volume)
export_stl(part, prefix + ".stl", tolerance=0.01, angular_tolerance=0.1)
export_step(part, prefix + ".step")
mm = Mesher()
mm.add_shape(part, linear_deflection=0.01, angular_deflection=0.1)
mm.write(prefix + ".3mf")
