# 209 W 1st St Dollhouse (v9)

Alex Shorts’s Polly Pocket-style toy of the front half of a 1931 painted gray brick Tudor at 209 W 1st St, Tyler, TX. Built for the Bambu Lab X2D (256 × 256 × 261 mm).

Finished STLs, renders, and the Bambu Studio project in this folder are **published as-is**. Do not regenerate or edit the geometry for this publish. SHA-256 digests are in `SHA256SUMS.txt`.

## What it is

| Item | Value |
|---|---|
| Style | Front-half dollhouse; opens down the middle |
| Scale | 4.11 mm/ft (~1:74) |
| Rooms | 80 mm tall; eave 85 mm; ridge 131 mm; chimney 156 mm |
| Base hinge | Rear vertical 3-knuckle hinge with push-in barbed pin |
| Roof hinges | Each half rotates open 135° on two 3-knuckle hinges (8.4 mm barrel, 4.4 mm teardrop bore, 3.6 mm pins with split barb) |
| Colors | Warm gray `#B8B0A4` bases, charcoal `#3A3F45` roofs, cream `#F2ECE1` trim / doors / furniture |

## Machine

| Item | Value |
|---|---|
| Printer | Bambu Lab X2D |
| Bed | **256 × 256 mm**, height **261 mm** |
| Nozzle | **0.4 mm** |
| Process | lean |

## Plates (print coupons first)

Main download: `plates/209-w-1st-dollhouse-v9-X2D.3mf` (7 plates).

| Plate | Contents |
|---|---|
| 1 | West base (warm gray) |
| 2 | East base (warm gray) |
| 3 | West roof (charcoal) |
| 4 | East roof (charcoal) |
| 5 | Cream trim (20 pieces) + 5 snap-in interior doors |
| 6 | Furniture (16 pieces) + rear hinge pin + 4 roof hinge pins |
| 7 | Test coupons — **print first** |

## Assembly notes

- Interior doors snap in on 2.4 mm D-profile pegs (2.96 mm holes): tilt 8–12°, drop the bottom peg in, straighten.
- Windows are fixed; trim snaps in with crush ribs.
- Furniture snaps in permanently on pegs.

## Parts (viewer / individual STL)

Each file under `stl/` is downloadable and loadable in the Model Desk 3D viewer:

- `209-w-1st-v9-west-base.stl`
- `209-w-1st-v9-east-base.stl`
- `209-w-1st-v9-roof-west.stl`
- `209-w-1st-v9-roof-east.stl`
- `209-w-1st-v9-roof-hinge-pins.stl`
- `209-w-1st-v9-base-hinge-pin.stl`
- `209-w-1st-v9-trim-plate-cream.stl`
- `209-w-1st-v9-furniture-cream.stl`
- `209-w-1st-v9-furniture-accent.stl`
- `209-w-1st-v9-test-coupons-wall.stl`
- `209-w-1st-v9-test-coupons-cream.stl`

West and east bases are in assembly XY so they read as one house in the viewer. Roofs, trim, furniture, pins, and coupons stay in plate / print layouts offset beside the house for inspection. The east-base STL AABB is longer than 256 mm in world Y; print that part from the 3MF (print pose fits the X2D bed).

## Source

Parametric builder: `src/build_toy_house_v9.py` (manifold3d + trimesh). Render helper: `src/render_v9_views.py`.

These scripts still contain absolute `/workspace/...` paths from the author’s machine. They are kept for reference; this publish does not re-run them. To rebuild elsewhere, point `OUT_DIR` and the render imports at your local tree and install `requirements.txt`.

## Engine

manifold3d + trimesh (+ numpy, Pillow for renders). Not OpenSCAD / build123d.
