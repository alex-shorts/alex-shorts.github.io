# Web fidget v2

Parametric source for the telescoping star web. `web-fidget.scad` is the source of truth. Version 1 on the desk was an in-browser stand-in (six arms, no mesh). This is the model from `3d-print/lines/web-fidget`.

## Machine

| Item | Value |
|---|---|
| Printer | Bambu Lab X2D, bed **256 × 256 mm**, height **261 mm** |
| Nozzle | **0.4 mm** |
| Process | `0.20mm Standard @BBL X2D`, **lean** |
| Always | no brim, elephant foot 0.15, flat face on the bed, supports off |

The widest ring is 136 mm across, so each part fits the bed. There is no plate file yet.

## Frozen mating sizes

These are the clearances the rings slide on. A change means reprinting every ring.

| Name | mm | Why it is frozen |
|---|---|---|
| `gap_pt` | 1.30 | Sliding gap at the points. Valleys are 0.80 of that (1.04 mm) |
| `lip_pt` | 2.40 | Mouth is this much tighter than the bore, so the shoulder stops |
| `wall_pt` | 3.70 | Band thickness. Neck is 1.04 mm at a valley |
| `slide` | 7.6 | How far each ring is posed. The stop is 7.9 mm |
| `pin_d` | 5.0 | Handle shaft |
| `hole_d` | 5.4 | Shaft clearance (0.4 mm) |
| `socket_d` | 5.3 | Grip socket (0.3 mm over the shaft) |
| `P_out` | 68 | Outer point radius. Across the points is 136 mm |

## Part selector

`part` is an integer. Export with OpenSCAD `--backend=manifold` and `-D part=N`.

| `part` | Piece |
|---|---|
| 0 | Post |
| 1–12 | Rings, inner to outer |
| 13 | Grip |
| 14 | Medallion |
| 15 | Spider |
| 16 | Assembled preview. Not a print |

File names carry the version: `web 1 v2.stl`. The next shipped change is v3.

## Design rules

- The lip is a 45° ramp plus a straight land, so each ring prints on its base.
- Valleys are 0.80 of the point radius, so the real gap and the real overlap are 0.80 times the point values.
- The handle is the center, not a plate under the web.
