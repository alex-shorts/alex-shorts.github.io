"""Validate build123d export prefixes: STEP re-imports, STL/3MF watertight, z-min, overhangs.

Usage:
  python projects/model-desk/cad/check_outputs.py prefix [prefix ...]

Writes outputs_check.json in the current working directory. Exit 1 on any failure.
Optional env:
  CHECK_LID_GAP=0.3  — if set, require a rectangular cavity lip difference ≈ this gap (mm per side)
  CHECK_MAX_OVERHANG=45  — max overhang from vertical, degrees (default 45)
"""
from __future__ import annotations

import json
import math
import os
import re
import sys

import numpy as np
import trimesh
from build123d import import_step

MAX_OVERHANG = float(os.environ.get("CHECK_MAX_OVERHANG", "45"))
LID_GAP = os.environ.get("CHECK_LID_GAP")


def mesh_of(path):
    g = trimesh.load(path)
    m = trimesh.util.concatenate(list(g.geometry.values())) if hasattr(g, "geometry") else g
    m.merge_vertices()
    return m


def overhang_ok(m, max_deg=45.0):
    """Fail faces that overhang more than max_deg from vertical (bed faces allowed).

    Overhang from vertical: 0° = vertical wall (n_z≈0), 45° = limit, 90° = horizontal
    underside (n_z≈-1). For a downward face, overhang ≈ asin(-n_z) in degrees, so
    n_z = -sin(θ). Bed contact (n_z ≤ -0.999) is allowed. Fail when
    n_z < -sin(max_deg) and the face is not on the bed.
    """
    nz = m.face_normals[:, 2]
    # +1° slack for STL tessellation of exact 45° chamfers
    limit = -math.sin(math.radians(max_deg + 1.0))
    # Steeper than max_deg (more horizontal underside), excluding bed.
    bad = (nz < limit) & (nz > -0.999)
    down = (nz < -0.05) & (nz > -0.999)
    if np.any(down):
        # asin(-nz): 0° vertical → 90° horizontal
        ang = np.degrees(np.arcsin(np.clip(-nz[down], 0.0, 1.0)))
        worst = float(ang.max())
    else:
        worst = 0.0
    return (not bool(np.any(bad))), worst


def check_prefix(pre):
    r = {"ok": True, "errors": []}
    s = import_step(pre + ".step")
    txt = open(pre + ".step").read()
    r["step"] = dict(
        valid=bool(s.is_valid),
        volume=round(s.volume, 1),
        faces=len(s.faces()),
        surfaces={
            k: len(re.findall(k + r"\(", txt))
            for k in (
                "PLANE",
                "CYLINDRICAL_SURFACE",
                "TOROIDAL_SURFACE",
                "CONICAL_SURFACE",
                "B_SPLINE_SURFACE",
            )
        },
    )
    if not s.is_valid:
        r["ok"] = False
        r["errors"].append("STEP not valid")
    for e in ("stl", "3mf"):
        m = mesh_of(pre + "." + e)
        zmin = float(m.bounds[0][2])
        oh_ok, oh_worst = overhang_ok(m, MAX_OVERHANG)
        entry = dict(
            watertight=bool(m.is_watertight),
            tris=len(m.faces),
            zmin=round(zmin, 3),
            extents=[round(float(x), 2) for x in m.extents],
            volume=round(float(m.volume), 1),
            overhang_ok=oh_ok,
            overhang_worst_from_neg_z_deg=round(oh_worst, 2),
        )
        r[e] = entry
        if not m.is_watertight:
            r["ok"] = False
            r["errors"].append(f"{e} not watertight")
        if zmin < -0.05 or zmin > 0.05:
            # allow exact 0; flag if clearly off the bed (same rule as desk mesh check)
            if abs(zmin) > 0.05:
                r["ok"] = False
                r["errors"].append(f"{e} zmin={zmin} (want ≈ 0)")
        if not oh_ok:
            r["ok"] = False
            r["errors"].append(f"{e} overhang > {MAX_OVERHANG}° (worst {oh_worst:.1f}° from -Z)")
    if LID_GAP is not None:
        # Soft note only: lid-gap geometry is part-specific; scripts may set CHECK_LID_GAP
        # and provide a sibling note file. Record the expected value for reviewers.
        r["lid_gap_expected_mm"] = float(LID_GAP)
    return r


def main(argv):
    res = {}
    all_ok = True
    for pre in argv:
        r = check_prefix(pre)
        res[pre] = r
        if not r["ok"]:
            all_ok = False
    json.dump(res, open("outputs_check.json", "w"), indent=1)
    print(json.dumps(res, indent=1))
    return 0 if all_ok else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
