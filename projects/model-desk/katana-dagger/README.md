# Mini tanto v1

Parametric source for the telescoping tanto. `katana-dagger.scad` is the source of truth, imported from `3d-print/lines/katana-dagger`.

Drawn, it is 508 mm tall, so it is not one print. Each part sits on its pommel or shoulder and fits the X2D bed. Collapsed, the blades end 3.7 mm inside the mouth.

## Machine

| Item | Value |
|---|---|
| Printer | Bambu Lab X2D, bed **256 × 256 mm**, height **261 mm** |
| Nozzle | **0.4 mm** |
| Process | `0.20mm Standard @BBL X2D`, **lean** |
| Always | no brim, elephant foot 0.15, flat face on the bed, supports off |

## Frozen mating sizes

| Name | mm | Why it is frozen |
|---|---|---|
| `gap` | 0.40 | Sliding fit, blade in bore, per side |
| `lip` | 0.85 | Mouth is this much tighter than the bore, so the shoulder stops |
| `ax` | 0.30 | Shoulder face stops short of the ramp |
| `plug_gap` | 0.25 | Pommel plug in the handle bore, per side |
| `pin_d` | 2.15 | Hole for a scrap of 1.75 mm filament |
| `blade_w` | 48 | Outer blade, edge to spine at the root |
| `grip_rx` / `grip_ry` | 31 / 19 | Round oval grip. No edge and no point |
| `handle_len` | 136 | Handle along the arc, above the cap |

## Part selector

| `part` | Piece |
|---|---|
| 0 | Handle |
| 1 | Outer blade |
| 2 | Blade 2 |
| 3 | Blade 3 |
| 4 | Tip |
| 5 | Pommel cap |
| 9 | Drawn preview. Not a print. It is taller than the bed |

The lip is a 45° ramp plus a short land, so it prints upward with no bridge. The next shipped change is v2.
