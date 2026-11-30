# Bambu Build - OpenSCAD patterns

Proven in the charging station project (`C:\Users\Alex\Projects\3d-print\charging-station\station.scad`). Read that file for full working code.

## Model skeleton

```openscad
part = 9;   // 0..N single parts, 8 = combined print, 9 = assembled preview (colored)
// all dimensions as named parameters at the top, derived values below them
if (part == 0) base();
if (part == 9) { color("SteelBlue") base(); color("Orange") translate([...]) lid(); }
```

## Rounded walls from a perimeter function

- `perim(u)` returns `[x, y, nx, ny]` at distance `u` along the outer rounded-rectangle outline (straights + quarter arcs).
- Wall = hull chain of "posts" every 2.5 mm: cylinder (chamfered foot) + sphere cap -> bullnose top for free.
- Variable wall height: `top_at(u)` with a cosine ease, e.g. a raised front lip only on the straight run:
  `d >= ease ? lip_z : top_z + (lip_z - top_z) * (1 - cos(180 * d / ease)) / 2`.
- Floor = `linear_extrude` of the footprint offset `-wall/2` (avoids coplanar slivers with the posts).

## Flutes

- Capsule = `hull()` of two spheres at `z0` and `top_at(u) - gap`, centred `flute_r - depth` outside the wall, subtracted.
- Space by perimeter length (`n = round(P / pitch)`), so flutes run through corners evenly; put one on a centre line.
- Balanced: `gap == z0` so top and bottom margins match; `$fn = 72` for smooth grooves.
- Skip flutes near openings with a predicate on `perim(u)`.

## Lid, slots, dividers

- Drop-in lid rests on a stepped 45 deg ledge (0.5 mm steps); 0.3 mm gap per side.
- Divider slots in the lid: slot 6.2 for a 6.0 tongue; tongue height = slot depth so it hides.
- Dividers modelled lying flat, z = 0 face on the bed; rounded top corners via `minkowski` with r1 sphere.
- Panel definition: stepped 45 deg V-groove (2.4 wide, 1.2 deep) inset 8 mm, both faces.
- Cable notches: U-shapes from the lid edge (8 wide x 10 deep); plug holes as slots (14 x 8.5).

## Drawers in a fluted wall

- Drawer front = `intersection()` of the fluted wall with a seam block; side seams sit in flute grooves -> nearly invisible.
- Seam above the front slopes 45 deg (`z <= top + y`) so the wall above prints without support.
- Rails: plain rectangle embedded in the wall + 45 deg lip over a 45 deg wing tab on the drawer side; back stop wall.
- Gaps 0.4 mm everywhere; no floor under drawer bays (drawer slides on the desk).
- Overlap unions 0.01-0.5 mm (never coplanar) to avoid sliver bodies; verify body count with manifold3d `decompose()`.

## Viewer

`viewer.html` (three.js 0.170 via unpkg importmap, STLLoader + OrbitControls + CSS2DRenderer) shows parts with checkboxes, explode, and dimension labels. Serve with `python -m http.server 8765 --bind 127.0.0.1` from its folder; part positions and dims are hard-coded, update them with the model.
