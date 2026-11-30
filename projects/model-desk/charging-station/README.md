# Charging Station v15

Parametric source for the phone and tablet station that prints on Alex's Bambu Lab X2D. `station.scad` is the source of truth. The editor can import the STLs to try an idea; ship changes by editing this file, not by overwriting it with a mesh.

## Machine

| Item | Value |
|---|---|
| Printer | Bambu Lab X2D, bed **256 × 256 mm**, height **261 mm** |
| Nozzle | **0.4 mm** both nozzles. Do not slice for 0.2 mm |
| Part filament | PLA Matte on the main nozzle (AMS) |
| Support filament | Bambu Support for PLA/PETG on the auxiliary nozzle, and only on a plate that really needs it |
| Process | `0.20mm Standard @BBL X2D`, **lean**: 8% gyroid, 4 top layers, 2 walls |
| Always | no brim, elephant foot 0.15, flat face on the bed |

The base plate still wants tree supports (`layout.json`, threshold 15°) because the wall above the drawer seam bridges. Other plates are support-free. Do not put support filament in the AMS.

## Frozen mating sizes

These match parts Alex has already printed (v13 base and the v15 parts that fit it). Do not change them to make a new single part fit. A change means reprinting every mating part; ask first and call that out in the comment summary.

| Name | mm | Why it is frozen |
|---|---|---|
| `L` | 250 | Outside length. The tablet overhangs the bed; the part itself fits 256 |
| `D` | 152.4 | Outside depth (6 in) |
| `wall` | 4.5 | Printed base wall. 3.2 mm is only for a fresh reprint of everything |
| `floor_t` | 4.5 | Floor, locked by the cavity height |
| `cavity` | 38.1 | Clear height under the lid (1.5 in) |
| `lid_t` | 7 | Lid thickness |
| `lid_gap` | 0.3 | Drop-in lid clearance **per side** |
| `g` | 0.4 | Drawer / print-in-place sliding clearance |
| `slot_w` | 6.2 | Lid slot for a 6.0 mm tongue (0.2 mm over the tongue) |
| `tongue_t` | 6 | Divider tongue |
| `tongue_h` | 5 | Equals `slot_depth`, so the tongue hides in the slot |
| `divider_t` | 5 | Divider plate |
| `small_h` / `mid_h` / `short_h` | 114.3 / 88.9 / 76.2 | 4.5 in, 3.5 in, 3 in dividers |

## Part selector

`part` is an integer. Export with OpenSCAD `--backend=manifold` and `-D part=N`.

| `part` | Piece |
|---|---|
| 0 | Base |
| 1 | Lid |
| 2 | Small divider (4.5 in) |
| 3 | Short divider (3 in) |
| 4 | Mid divider (3.5 in) |
| 5 | Drawer left |
| 6 | Drawer right |
| 8 | Base + both drawers, one print-in-place job |
| 9 | Assembled preview (colored). Use this for renders |

File names carry the version: `base v15.stl`. The next shipped change is v16 in the manifest, the STL names, `layout.json`, and `comments.json`.

## Design rules

- Overhangs **45° max**. Sloped seams, lips, and ledges are 0.5 mm stair steps. V-grooves are decoration, not shelves.
- Every part has a flat face at **z = 0**. Nothing starts above the bed. Dividers are modeled lying flat.
- Clearance: **0.4 mm** sliding or print-in-place, **0.3 mm per side** for a drop-in lid, **0.2 mm** slot over tongue.
- Hidden joints: tabs end at the mating surface so no ledge shows.
- Overlap unions by 0.01–0.5 mm. Never leave faces exactly coplanar if a boolean can split into a sliver.
- `$fn = 48` on walls and posts, `$fn = 72` on flute spheres.
- Bed limit is 256 mm. Shrink, split, or let the object being held overhang. The part itself stays on the bed.
- Default strength is **lean**. Use standard or strong on a plate only when that part is load-bearing.
- Supports come from `scripts/check_mesh.py`, not from the slicer's 30° default. Repeating bare rows every 0.5 mm at one height are the stair-step ledges and are fine. A real floating region gets a model fix (45° chamfer, flat on the bed) before a support checkbox.

## Files

- `station.scad` — the model
- `drawer_preview.scad` — drawers pulled open, for a quick look
- `layout.json` — four plates. `folder` is `stl/`, plates are written to `plates/`
- `manifest.json` — what the desk page reads (parts, poses, renders, history)
- `comments.json` — applied comment log
- `source/` — earlier helper scripts. Several import STLs from an `original/` folder that is not in this repo; they are history, not the build
- `stl/`, `renders/`, `plates/` — generated. Rebuild with `python ../scripts/build_projects.py`

## Plates

1. Base, centered at (128, 100), supports on, prime tower at (110, 195)
2. Both drawers, auto-stacked
3. Lid and 3 in divider
4. 4.5 in and 3.5 in dividers

Open a plate in Bambu Studio, sync the nozzle, and slice there. The Linux 3MF has correct millimeters, placement, and the lean values. Studio may still ask to confirm the printer preset because the full Bambu inherit/include chain is only flattened by `scripts/make_3mf_bambulab.py` on a machine where Bambu Studio is installed.
