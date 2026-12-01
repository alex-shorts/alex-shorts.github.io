# Stainless Katana Sword (Print in Place)

Imported from MakerWorld for personal use. The blades are the creator's files from a signed-in download, not the public preview mesh. Version 3 changes only the pommel joint.

- Maker: Mr_Andre
- License: Standard Digital File License
- Link: https://makerworld.com/en/models/1033319-stainless-katana-sword-print-in-place

Keep this attribution with the model. Do not drop the author or the license.

## Machine

| Item | Value |
|---|---|
| Printer | Bambu Lab X2D, bed **256 × 256 mm**, height **261 mm** |
| Nozzle | **0.4 mm** |
| Process | `0.20mm Standard @BBL X2D`, **lean** (8% gyroid, 2 walls) |
| Always | no brim, flat face on the bed, supports off |

The handle stands on the guard. The cap prints mouth-up beside it. The plate is `plates/plate 1 - screw pommel v3.3mf`. `stl/print in place v3.stl` is that same nest packed as one mesh so the blades stay inside the handle. It is not an extra part.

## Pommel thread (v3)

The old cap snapped on with four bumps. That joint is now a screw.

| Name | mm | Why |
|---|---|---|
| Pitch | 4.6 | Coarse enough for a 0.4 mm nozzle |
| Depth | 1.5 | Thread height |
| Crest / root | 0.8 | Flat land, two nozzle widths |
| Clearance | 0.40 radial | Sliding fit, per side |
| Flanks | 45° | Prints without supports |
| Turns | 12 mm of thread | About two and a half |

The male thread is on the pommel, above the blades. The bore closes on a 45° roof so there is no bridge. The cap screws on and stops on the round shoulder. Twelve shallow grooves are for fingers.

## Left alone

The telescoping blades, the handle insert, the blade fitting, and the pin are the imported meshes. Their nesting and clearances are unchanged. Do not resize them to "match" the new cap.

`screw_cap.py` is the joint. It reads `stl/handle v2.stl` from git history if the pommel has to be rebuilt.
