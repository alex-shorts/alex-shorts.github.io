# Silly-Face Soap Loaf Mold v1

Alex Shorts’s original design (rev 2). Printable soap-block master with eight full-bar silly faces, a one-piece-footprint silicone mold box, and a wire-cut jig. Built for platinum silicone and melt-and-pour soap. Fits the Bambu Lab X2D 256 × 256 mm bed in one piece per plate.

Rebuild from the project folder:

```bash
python3 -m pip install -r requirements.txt
# needs libegl1 / libopengl0 for offscreen renders
python3 src/build.py && python3 src/verify.py && python3 src/plates.py && python3 src/render.py
```

`SOAP_MOLD_OUT` overrides the output root (defaults to this folder). Numbers live in `report.json`, `verify.json`, and `plates.json`.

## What it is

| Item | Value |
|---|---|
| Loaf | 213.36 × 64.0 × 88.9 mm (8.40 × 2.52 × 3.50 in) |
| Bars | 8 wire-cut bars, each 88.9 × 53.34 × 32.0 mm (3.5 × 2.1 × 1.26 in) |
| Faces | Puffed cheeks, tongue out, googly eyes, buck-teeth grin, cross-eyed raspberry, fish lips, winking smirk, surprised O |
| Relief | ~8.5–12.5 mm, separate raised features (no disc) |
| Silicone | ~1346 mL → ~1.48 kg at 1.1 g/cm³, ~1.63 kg with 10% waste; ≥11 mm everywhere |
| Soap | Melt-and-pour at 130–140 °F; only silicone touches the soap |

## Machine

| Item | Value |
|---|---|
| Printer | Bambu Lab X2D, bed **256 × 256 mm**, height **261 mm** |
| Nozzle | **0.4 mm** |
| Process | lean; master 0.12–0.16 mm layers; no supports on the master |
| Always | no brim |

## Parts

| Piece | Print note |
|---|---|
| Master | Soap-bottom down. Locating sockets + M4 pilots on the soap-top face |
| Mold base | Flat down; spigot + 8 mm pins up; 2× countersunk M4×25 from under the base |
| Mold frame | Upside-down: rim on bed, seal rib up |
| Wire jig | Floor down; centre wire slots + side lips |

## Casting (kid-friendly)

1. Brush a thin coat of silicone into every face, then pour from a corner up to the fill-line groove.
2. Seal the base/frame joint with sulfur-free clay or hot glue (sulfur clay ruins platinum silicone).
3. After cure, pull the master out. Pour soap at 130–140 °F into the silicone.
4. Use the wire jig and the cut notches to slice the loaf into eight bars.

## Frozen mating sizes

Do not change these if any part is already printed — reprint the set.

| Name | mm | Why |
|---|---|---|
| loaf L / W / H | 213.36 / 64.0 / 88.9 | Soap bar count and face pitch |
| pitch | 53.34 | Face centres and wire cuts |
| sil_side / sil_top | 11.0 / 11.0 | Minimum silicone thickness |
| pin_d / pin_x | 8.0 / 70.0 | Master ↔ base location |
| screw M4×25 pilots | 3.2 pilot, 4.5 clear, 9.0 csk | Stops the master floating |
| seal rib / groove | 1.4×1.2 / 2.0×1.6 | Leak seal |
| plate | 256 | X2D bed |

## Engine

build123d 0.14.0 for the block, box, and jig; manifold3d + trimesh for face heightfields and booleans. Source under `src/`.
