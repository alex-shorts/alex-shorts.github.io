# Stainless Katana Sword (Print in Place)

Imported from MakerWorld for personal use. The blades are the creator's files from a signed-in download, not the public preview mesh. Version 5 keeps the open through-bore and enlarges the screw stud so the stadium void no longer trims the male thread.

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

The handle stands on the guard. The cap prints mouth-up beside it. The plate is `plates/plate 1 - screw pommel v5.3mf`. `stl/print in place v5.stl` is that same nest packed as one mesh so the blades stay inside the handle. It is not an extra part.

## Pommel thread (v3+)

The old cap snapped on with four bumps. That joint is a screw.

| Name | mm | Why |
|---|---|---|
| Pitch | 4.6 | Coarse enough for a 0.4 mm nozzle |
| Depth | 1.5 | Thread height |
| Crest / root | 0.8 | Flat land, two nozzle widths |
| Clearance | 0.40 radial | Sliding fit, per side |
| Flanks | 45° | Prints without supports |
| Turns | 12 mm of thread | About two and a half |
| Minor / major (v5) | 18.4 / 19.9 | Clears the stadium bore on the long axis |

The male thread is on the pommel, above the blades. The cap screws on and stops on the round shoulder. Twelve shallow grooves are for fingers.

## Through-bore (v4+)

v3 closed the stud on a 45° roof, so the blades could not pass with the cap off. v4 cuts the same stadium void straight through the stud. The screwed-on cap is what closes the end and holds the stack.

## Full threads (v5)

v4's stadium void reaches Y = 17.5 while the circular thread only lived at r = 15.4…16.9, so the long-axis tips sheared the helix. v5 grows the stud (minor 18.4, shoulder 24) so the full thread clears the bore. Pitch, depth, and 0.4 mm clearance are unchanged.

## Left alone

The telescoping blades, the handle insert, the blade fitting, and the pin are the imported meshes. Their nesting and clearances are unchanged.

`screw_cap.py` is the joint. It reads `stl/handle v2.stl` from git history if the pommel has to be rebuilt.
