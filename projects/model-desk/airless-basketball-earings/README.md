# Airless basketball earrings v1

Parametric source for the airless basketball earrings. `airless-basketball-earings.scad` is the source of truth, imported from `3d-print/lines/airless-basketball-earings`. The folder name keeps the local spelling.

Two meshes: an orange honeycomb shell and black seams, plus the HEAT wordmark on the side. The pair is 64 mm wide and 36.9 mm tall. The loop is 2.4 mm. Ribs are sized for a 0.4 mm nozzle.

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
| `spacing` | 36 | Center to center of the pair |
| `wall` / `rib` | 1.05 / 1.05 | Shell and shared hex rib |
| `hex_flat` | 2.25 | Hex opening |
| `loop_hole` | 2.4 | Finding hole |
| `loop_wire` | 1.8 | Loop stock |
| `bead_r` | 0.65 | Black seam bead |
| `seam_channel` | 0.95 | Solid border where the hexes stop |

## Part selector

| `part` | Piece |
|---|---|
| 0 | Orange shells |
| 1 | Black lines |
| 9 | Assembled preview |

The black seams sit in the channels, so that mesh starts above the bed. The shells have the flat. The next shipped change is v2.
