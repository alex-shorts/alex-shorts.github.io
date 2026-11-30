# Basketball earrings v1

Parametric source for the hollow basketball earrings. `basketball-earrings.scad` is the source of truth, imported from `3d-print/lines/basketball-earrings`.

Two meshes: orange ribs and black seams. The pair is 62 mm wide and 35.8 mm tall. The fishhook is a finding, not part of the print. The loop is 2.4 mm.

## Machine

| Item | Value |
|---|---|
| Printer | Bambu Lab X2D, bed **256 × 256 mm**, height **261 mm** |
| Nozzle | **0.4 mm** |
| Process | `0.20mm Standard @BBL X2D`, **lean** |
| Always | no brim, elephant foot 0.15, supports off |

## Sizes

| Name | mm | |
|---|---|---|
| `ball_r` | 14 | 28 mm ball |
| `spacing` | 34 | Center to center of the pair |
| `loop_hole` | 2.4 | Finding hole |
| `loop_wire` | 1.8 | Loop stock |
| `rib_r` | 1.55 | Rounded rib |
| `seam_r` | 0.7 | Black seam |

## Part selector

| `part` | Piece |
|---|---|
| 0 | Orange balls |
| 1 | Black seams |
| 9 | Assembled preview |

Each ball has a small flat on the bottom. The next shipped change is v2.
