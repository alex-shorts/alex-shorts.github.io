"""Print rules for build123d parts on Alex's Bambu Lab X2D (0.4 mm nozzle, no brim).

Use these named constants and helpers for NEW parts. OpenSCAD kid blocks keep their
own values in print-features-demo; do not rewrite those.
"""
from __future__ import annotations

from math import sqrt

from build123d import (
    Align,
    Axis,
    BuildLine,
    BuildSketch,
    Circle,
    Plane,
    Polyline,
    extrude,
    make_face,
)

# Clearances (mm)
LID_GAP = 0.3  # drop-in lid gap per side
HINGE_KNUCKLE_GAP = 0.3  # knuckle-to-knuckle axial gap
PRINT_IN_PLACE_GAP = 0.4  # sliding / print-in-place XY clearance
BED_CHAMFER = 0.5  # 45° foot on bed-contact outer edges (prefer over fillet)
NO_BRIM = True  # always: elephant foot compensation in the slicer instead

# Common hole sizes
M3_CLEARANCE = 3.4


def teardrop(d: float, depth: float, plane: Plane):
    """Horizontal bore that prints without a drooping roof.

    Tip points toward +local-Y on the sketch plane (build123d extrudes both ways
    from the plane). For a hole through a wall, pass Plane.XZ or Plane.YZ and
    position the result on the wall mid-plane.
    """
    r = d / 2
    tip = r * sqrt(2)
    with BuildSketch(plane) as sk:
        Circle(r)
        with BuildLine():
            Polyline((0, tip), (r / sqrt(2), r / sqrt(2)), (-r / sqrt(2), r / sqrt(2)), close=True)
        make_face()
    return extrude(sk.sketch, amount=depth, both=True)


def bed_edge_edges(part, z: float = 0.0):
    """Outer edges sitting on the bed (z ≈ 0) for a 45° chamfer."""
    return part.edges().filter_by_position(Axis.Z, z, z)


__all__ = [
    "LID_GAP",
    "HINGE_KNUCKLE_GAP",
    "PRINT_IN_PLACE_GAP",
    "BED_CHAMFER",
    "NO_BRIM",
    "M3_CLEARANCE",
    "teardrop",
    "bed_edge_edges",
    "Align",
]
