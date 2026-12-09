# STL → editable parametric model: rebuild playbook (Model Desk / Alex's remix workflow)

Proven on the box (Dec 9 2026). Engine: **build123d (Apache-2.0, OpenCASCADE B-rep)**, run on the agent box or in CI. Cost: $0.

Helpers (repo-relative under `projects/model-desk/cad/`):

- `stack_extract.py`, `stack_param.py`
- `examples/box_param.py`, `examples/crayon_case_param.py`
- `deviation.py`, `check_outputs.py`
- `print_rules.py` (teardrop holes, bed chamfer, lid/hinge/PIP gaps)

Python deps: `requirements.txt` (build123d, trimesh, manifold3d, rtree, pyransac3d, pyrender, matplotlib).

## 0. Before touching geometry

1. **Check the source licence** on MakerWorld/Printables (CC BY, BY-SA, BY-NC, "standard digital file licence", no-remix).
   Record it plus the source URL and author in the part's notes. Respect no-derivatives / non-commercial terms; credit the author on any remix.
2. Download the original creator file (STEP/3MF/STL). **If the creator posted a STEP or F3D/SCAD, use that instead of the STL**: no rebuild needed.
3. Load the STL with trimesh: watertight? extents? z-min = 0? Then try `manifold3d.Manifold(...)`.
   If manifold3d says `NoError`, use it as the slicer of truth (trimesh `section()` mis-sliced the self-intersecting crayon case).

## 1. Classify the part (decides the path)

Compute the share of surface area that is horizontal (|n_z| > 0.999) or vertical (|n_z| < 0.001), plus any slanted area:

- **2.5D / prismatic** (≥ ~97 % horizontal+vertical; for example boxes with ribs, organizers, dividers, lids, drawers) → **Path A: band stack** (automatic).
- **Mechanical with curves** (fillets, round corners, holes, chamfers, cylinders) where you want true arcs and design-intent dimensions → **Path B: measure-and-redraw** (agent writes the script).
- **Organic / sculpted / textured / lattice** (earrings, figurines, knurls, text-heavy surfaces) → **Path C: keep as mesh**, edit with manifold3d booleans, and model only the new parts in build123d.

Mixed parts: use Path B for the main body and Path C for the textured insert, then mesh-boolean them at the end.

## 2. Path A: band stack (automatic)

```bash
python projects/model-desk/cad/stack_extract.py source.stl profiles.json
python projects/model-desk/cad/stack_param.py profiles.json out_prefix [EXTRA_H=..] [HOLE_D=.. HOLE_X=.. HOLE_Y=..]
```

For a box-like part, copy `examples/crayon_case_param.py`, which has named zone heights (`BOTTOM_RIB_H, FLOOR_T, WALL_H, LID_T, TOP_RIB_H`).
Height edits go into the tallest plain band (the "stretch band") so latches and hinges keep their measured heights.

Always extrude with an explicit `dir=(0,0,1)`. build123d extrudes along the face normal, and a CW profile goes **down**.

Limits: slanted or rounded edges come out as steps no taller than the band (crayon latch 45° faces → ~0.32 mm Hausdorff;
lid with tiny edge rounds → ~0.41 mm). Plan-view curves stay polylines (planar facets in STEP). If arcs matter, go to Path B for that feature.

## 3. Path B: measure-and-redraw (agent-written build123d)

1. Measure with slices, not by eye: bbox; floor and wall thickness (z/mid slices); corner radii (least-squares circle fit on the slice contour);
   edge fillets and chamfers (circle or line fit on an x- or y-section); holes (slice mid-wall; check teardrop tip = r·√2); counts and spacing of patterns.
2. RANSAC is a cross-check only. Least-squares fits on slices are the source of truth for radii.
3. Snap to design intent: round to the nearest 0.05 mm or a standard value (M3 = 3.4 clearance, wall = 2.0) when it is within the fit error.
   Note every snap in the script docstring.
4. Write the script with a `PARAMS` dict at the top (named dimensions), features in design order
   (body → vertical fillets → bottom 45° chamfer → top fillet → cavity → holes), and print rules from `print_rules.py`
   (teardrop horizontal holes, chamfer the bed edge, no brim). Template: `examples/box_param.py`.
5. Select edges by position or filter (`filter_by(Axis.Z)`, `filter_by_position(Axis.Z, 0, 0)`), never by index.

## 4. Verify (every rebuild, every edit)

```bash
python projects/model-desk/cad/deviation.py source.stl rebuild.stl prefix iso
python projects/model-desk/cad/check_outputs.py prefix
```

**Gate (required before a rebuild is used):**

- two-way Hausdorff ≤ 0.2 mm
- ≥ 99 % of the surface within 0.1 mm
- same-camera overlay + deviation heatmap PNG saved for review

Explain any hotspot (steps, faceting) before accepting. If the source is coarsely faceted, deviation partly measures the source's facets; compare the fit errors.

**Fairness check:** never verify against a mesh made by the same engine and settings as the rebuild. Use the real foreign file.

`check_outputs.py`: STEP re-imports valid; STL and 3MF watertight; z-min ≈ 0; no overhang > 45°; optional `CHECK_LID_GAP` note.

## 5. Deliver

STL plus 3MF for Bambu Studio, STEP for CAD, the script plus profiles JSON as the source of truth in the repo (OpenSCAD stays for kid blocks),
and the deviation PNG and JSON. List the licence and attribution of the original. Alex starts every print himself.

## Engine choice (Model Desk)

| Work | Engine |
|---|---|
| NEW parts (true fillets/chamfers, valid STEP) | **build123d** (default) |
| Existing OpenSCAD parts + kid-friendly editor blocks (lid, hinge, screw hole, magnet) | OpenSCAD — do not rewrite |
| Imported-STL mesh edits and mash-ups | manifold3d + trimesh booleans (build123d is slow / invalid on dirty meshes) |

## Remix import order

1. Creator STEP → import into build123d directly.
2. Else creator STL/3MF → rebuild (Path A / B / C above).
3. Preview mesh only as a flagged fallback.

Do **not** use Sculta (GPL-3.0) or CAD-Recode (non-commercial). Do not copy GPL/AGPL/FSL code. Do not rebuild the Fast Fidget Ring Spinner.

## Tools considered and why not default

- **FreeCAD**: Mesh→Shape→refine gives planar-face B-rep but **no named dimensions**. Quick "make it a STEP" fallback only.
- **Fusion Convert Mesh (Prismatic)**: commercial seat; Personal Use is Faceted only; no Linux headless.
- **QuickSurface / Mesh2Surface / Geomagic Design X**: interactive Windows GUIs; not agent-runnable.
- **CAD-Recode / Point2CAD**: non-commercial or research toys; not rebuild tools for this desk.
