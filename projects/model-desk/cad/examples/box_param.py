"""Parametric rebuild of a foreign storage-box STL (OpenSCAD-made mesh), written from measured
values snapped to design intent (4.999→5, 1.499→1.5). Override any parameter: KEY=VALUE.

Usage (from repo root):
  python projects/model-desk/cad/examples/box_param.py [out_prefix] [H=50] [SIDE_HOLE_D=5] ...
"""
from __future__ import annotations

import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))

from build123d import *
from print_rules import M3_CLEARANCE, teardrop

PARAMS = dict(
    W=80.0,
    D=60.0,
    H=40.0,  # outer size (measured bbox)
    WALL=2.0,
    FLOOR=2.0,  # measured by slicing
    R_VERT=5.0,  # outer vertical corner radius (circle fit, max err 0.0008 mm)
    R_TOP=0.8,  # top outer edge fillet (circle fit on x-section)
    C_BOT=1.5,  # 45 deg bed-edge chamfer (measured 44.96 deg); print_rules.BED_CHAMFER is 0.5 for new parts
    HOLE_D=M3_CLEARANCE,
    HOLE_Z=25.0,
    HOLE_X=0.0,  # front-wall teardrop hole (tip measured at d/2*sqrt2)
    SIDE_HOLE_D=0.0,
    SIDE_HOLE_Z=20.0,  # optional extra teardrop hole through the right wall (0 = none)
)
for a in sys.argv[1:]:
    if "=" in a:
        k, v = a.split("=")
        assert k in PARAMS, k
        PARAMS[k] = float(v)
prefix = next((a for a in sys.argv[1:] if "=" not in a), "box_rebuild")
p = type("P", (), PARAMS)()

outer = Box(p.W, p.D, p.H, align=(Align.CENTER, Align.CENTER, Align.MIN))
outer = fillet(outer.edges().filter_by(Axis.Z), p.R_VERT)
outer = chamfer(outer.edges().filter_by_position(Axis.Z, 0, 0), p.C_BOT)
# Top outer fillet is measured design intent; keep it small (0.8 mm) so it prints as a short bridge.
outer = fillet(outer.edges().filter_by_position(Axis.Z, p.H, p.H), p.R_TOP)
cav = Box(p.W - 2 * p.WALL, p.D - 2 * p.WALL, p.H, align=(Align.CENTER, Align.CENTER, Align.MIN))
cav = Pos(0, 0, p.FLOOR) * fillet(cav.edges().filter_by(Axis.Z), p.R_VERT - p.WALL)
part = outer - cav
part -= Pos(p.HOLE_X, -p.D / 2 + p.WALL / 2, p.HOLE_Z) * teardrop(p.HOLE_D, p.WALL * 2, Plane.XZ)
if p.SIDE_HOLE_D > 0:
    part -= Pos(p.W / 2 - p.WALL / 2, 0, p.SIDE_HOLE_Z) * teardrop(p.SIDE_HOLE_D, p.WALL * 2, Plane.YZ)

if __name__ == "__main__":
    print(PARAMS, "valid", part.is_valid, "vol %.1f" % part.volume)
    export_stl(part, prefix + ".stl", tolerance=0.01, angular_tolerance=0.1)
    export_step(part, prefix + ".step")
    mm = Mesher()
    mm.add_shape(part, linear_deflection=0.01, angular_deflection=0.1)
    mm.write(prefix + ".3mf")
