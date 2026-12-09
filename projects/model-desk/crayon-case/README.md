# Crayon case v1

Parametric source for the Crayola 24-count snap case. `crayon-case.scad` is the source of truth, imported from `3d-print/lines/crayon-case`.

The desk shows the folded case (`part` 9). The one-piece print is the flat net (`part` 7): every outside face is on the bed, joined by V-groove living hinges. The folded mesh measures 105.1 × 79.2 × 33.7 mm.

## Machine

| Item | Value |
|---|---|
| Printer | Bambu Lab X2D, bed **256 × 256 mm**, height **261 mm** |
| Nozzle | **0.4 mm** |
| Process | `0.20mm Standard @BBL X2D`, **lean** |
| Always | no brim, elephant foot 0.15, supports off |

## Frozen mating sizes

The carton is a Crayola 24-count tuck box. Clearance is what the case was built around.

| Name | mm | Why it is frozen |
|---|---|---|
| `carton_l` / `carton_w` / `carton_h` | 97 / 71 / 28 | The box it holds |
| `fit_xy` | 1.5 | Side clearance, per side |
| `fit_z` | 2.5 | Height clearance |
| `wall` / `floor_t` | 1.2 / 1.2 | Skin. An outside ridge still leaves 0.8 mm |
| `lid_t` | 2.0 | Lid, thickened so the maze cut leaves a skin |
| `tab_clear` | 0.3 | Arrow-tab neck clearance, per side |
| `tab_hook` | 0.7 | Hook past the wall |
| `ligament_t` / `ligament_w` | 0.2 / 0.4 | Living hinge. One 0.2 mm layer, twice as wide as it is thick |

## Part selector

| `part` | Piece |
|---|---|
| 0 | Floor |
| 1 | Lid, flat |
| 2 | Front, flat |
| 3 | Back, flat |
| 4 | Left, flat |
| 5 | Right, flat |
| 7 | One-piece flat net. This is the print |
| 9 | Folded case. Desk preview |

Ridges are 2 mm on a 6 mm grid and stand 1.2 mm proud. The hinge groove is 45° each side so a panel can fold 90°. The next shipped change is v2.

## build123d rebuild demo (Dec 9 2026)

Path A band-stack rebuild lives next to these files (originals kept):

| File | Role |
|---|---|
| `crayon_case_param.py` | Named-parameter build123d script |
| `crayon_profiles.json` | Measured bands from `closed case v1.stl` |
| `rebuild/crayon_case_rebuild.{stl,3mf,step}` | Exports |
| `rebuild/crayon_case_rebuild_overlay_heatmap_iso.png` | Same-camera overlay + deviation heatmap |
| `rebuild/crayon_case_rebuild_deviation.json` | Metrics |

Two-way Hausdorff ≈ **0.32 mm** (latch 45° faces become band steps; ≥99.99 % within 0.1 mm). The rebuild **gate is not passed**, so the OpenSCAD STL stays the print file. See `../cad/REBUILD_PLAYBOOK.md`.
