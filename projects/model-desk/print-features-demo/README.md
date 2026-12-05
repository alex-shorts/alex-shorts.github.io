# Print Features Demo

Parametric source for ready-made printable bits on Alex's Bambu Lab X2D. `features.scad` is the source of truth.

## What it shows

- **Box + drop-in lid** — 0.3 mm gap per side, 45° bed chamfer, finger scoop on the lid.
- **Filament-pin hinge** — interleaved knuckles, 0.3 mm knuckle gap, teardrop holes for 1.75 mm filament.
- **Screw panel** — M3 clearance holes, an M3 heat-set insert pocket, and a 6×2 mm magnet seat.

No brim. Lean profile. Flat on the bed. No supports needed for these parts.

## Frozen mating sizes

| Name | Value |
| --- | --- |
| Lid gap per side | 0.3 mm |
| Hinge knuckle gap | 0.3 mm |
| Filament pin | 1.75 mm + 0.35 mm radial clearance |
| M3 clearance | 3.4 mm |
| M3 insert pocket | 5.0 mm OD × 6 mm deep |
| Magnet pocket | 6.2 mm × 2.2 mm (6×2 magnet + 0.2 mm) |

## Part selector

| `part` | Name |
| --- | --- |
| 0 | Box |
| 1 | Lid |
| 2 | Hinge left |
| 3 | Hinge right |
| 4 | Screw panel |
| 8 | Plate layout |
| 9 | Assembled preview |

Print both hinge leaves, then slide a short piece of 1.75 mm filament through the teardrop holes.

## Rebuild

From `projects/model-desk`:

```bash
python3 scripts/build_projects.py print-features-demo
```
