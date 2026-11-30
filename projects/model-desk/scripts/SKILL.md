---
name: bambu-build
description: Designs, iterates, and ships 3D prints for Alex's Bambu Lab X2D by prompting - parametric OpenSCAD model, STL export, mesh and fit checks, and print-ready Bambu Studio plate projects (.3mf) with lean, optimized settings, support filament rules, and print-failure diagnosis. Use when Alex asks to design, modify, rebuild, slim down, or print a 3D model, reports a print result, mentions Bambu, X2D, STL, 3MF, OpenSCAD, plates, supports, infill, or runs /bambu-build.
---

# Bambu Build

Alex is a designer (SketchUp/AutoCAD), not a CAD operator. He directs with prompts and marked-up screenshots; the agent owns the model, the checks, and the slicer setup. Keep replies short, lead with the result, show renders inline.

Skill folder: `C:\Users\Alex\.cursor\skills\alex-shorts\bambu-build` (`$sk` below).

## Machine and print defaults

| Item | Value |
|---|---|
| Printer | Bambu Lab X2D, dual nozzle, bed **256 x 256 mm**, height 261; left 20.5 mm is main-nozzle-only |
| Nozzle | **0.4 mm** on both. Never slice for 0.2 unless he swaps (0.2 turned a 7 h print into 32 h) |
| Main nozzle | AMS, part filament. Set `part_filament` to what is loaded (last seen: **PLA Matte**, slot A2) |
| Auxiliary nozzle | no AMS, external spool: **Bambu Support For PLA/PETG** (only when a plate needs support) |
| Process | `0.20mm Standard @BBL X2D` + **lean** profile: 8% gyroid infill, 4 top layers, 2 walls |
| Always | no brim, elephant foot 0.15, supports **off** |
| Tools | Bambu Studio `C:\Program Files\Bambu Studio\bambu-studio.exe`; OpenSCAD Nightly `C:\Program Files\OpenSCAD (Nightly)\openscad.com` with `--backend=manifold` |

Alex wants parts "no more robust than needed": default to `lean`; use `standard`/`strong` per plate only for load-bearing parts.

## Workflow: idea to print

```
- [ ] 1. Intake       size limits, device/object it holds, what is ALREADY PRINTED, look references
- [ ] 2. Model        parametric .scad, parameters at top, part=N selector, 45 deg rule (below)
- [ ] 3. Version      every shipped change is vN+1 in all file names
- [ ] 4. Export       & "$sk\scripts\export_parts.ps1" -Scad model.scad -Version N -Parts @{0='base';1='lid'}
- [ ] 5. Check        python "$sk\scripts\check_mesh.py" out\*vN.stl
- [ ] 6. Fit check    python "$sk\scripts\compare_parts.py" "PRINT vN-1" out   (if anything is printed)
- [ ] 7. Render       openscad -D "part=9" --render --camera=... -o out\vN_view.png  -> embed in chat
- [ ] 8. Plates       layout.json + python "$sk\scripts\make_3mf.py" layout.json --check
- [ ] 9. Deliver      "<Project> vN" folder, file:/// link, open the next plate in Bambu Studio, slice
- [ ] 10. Feedback    ask how it printed; diagnose with the table below; record lessons here
```

**Step 1** - If parts are already printed, mating dimensions are frozen (wall thickness, slot positions, clearances, lid size). Ask before changing them; offer the change as "for a future reprint of everything".

**Step 4** - parts are chosen by integer (`-D "part=3"`); PowerShell mangles quoted string `-D` values.

**Step 5** - pass = `manifold NoError`, expected `bodies`, `fits 256 bed`, `min z 0.00`, `bare regions: none`. Rows repeating every 0.5 mm at one height band are a 45 deg stair-step ledge: harmless. Real bare regions = floating material: fix the model (chamfer to 45 deg, put a flat face on the bed) before considering supports.

**Step 6** - "all parts interchangeable" or a deliberate, agreed size change. Never ship a mating part that silently changed size.

**Step 8** - one plate per bed-load; see [examples/charging-station-layout.json](examples/charging-station-layout.json). Objects as a list auto-stack along y (script errors if they do not fit). `--check` reloads each 3MF through the CLI; `load 0` = opens cleanly.

**Step 9** - deliverable folder (copy; the working folder keeps history). Rename the previous `<Project> vN-1` instead of creating another.
```
<Project> vN\
  1 Print - open in Bambu Studio\   plate *.3mf
  2 STL parts\
  3 Design source\                  .scad, layout.json, skill scripts
  4 3D viewer\                      viewer.html + out\*.stl (serve: python -m http.server 8765 --bind 127.0.0.1)
  5 Renders\
```

## Supports: decide from the mesh, not the slicer

1. `check_mesh.py` shows no real bare regions -> supports off. Bambu's 30 deg threshold will still want trees under 45 deg slopes; they are unnecessary.
2. Real overhang that cannot be redesigned -> `"supports": true` on that plate: tree(auto), build-plate only, **whole support in the support filament** (default), top Z 0, interface spacing 0, prime tower at `"tower": [x, y]` clear of the part (~60 mm wide).
3. Never `"support_material": "interface"` on trees: the support-filament contact layer is made not to bond to PLA, so it detached from the PLA tree tips and never touched the part.

## Bambu Studio handling

- Close running instances first (`Stop-Process -Name bambu-studio`); a second instance shows "Restore" -> **Cancel**.
- Open: `Start-Process $exe -ArgumentList '"<folder>\plate 1 - x.3mf"'`, wait ~20 s, screenshot.
- **Slice plate** (top right). "Nozzle/AMS not synced" -> **Sync now** (reads the printer; Alex wants this).
- Read time and grams from the Slicing Result panel (move the mouse off the grouping popover). CLI `--slice` fails on the X2D (exit -50).
- "Partial purging volume set to 0": harmless when the two filaments are on different nozzles.
- Filament sync dialog shows a filament **Unmapped** when the printer does not report that spool. For the support filament: load it on the auxiliary nozzle's external holder, set its type on the printer (or Device tab), press **Sync info** again. Do not put support filament in the AMS (shares the main nozzle; purge volumes are zero in these files).
- Save renders/screenshots to real files before embedding them in chat.

## After the print: diagnosis

| Symptom | Likely cause | Fix |
|---|---|---|
| Support contact layer loose, not touching the part | interface-only support on PLA trees | whole support in support filament, or no support if the slope is 45 deg |
| Support filament stringy, popping | wet filament | dry ~60 C for 8 h |
| Wrong/no support material printed | filament 2 unmapped at send | map external spool (above) |
| Print-in-place parts fused | first-layer squish or support in gaps | elephant foot 0.15, supports off, or print separately |
| Lid/insert too tight/loose | clearance | 0.3 mm/side for drop-in lids, 0.4 mm for sliding parts; change only the new part |
| Part "more robust than needed" | defaults | lean profile; then thinner walls only if all mating parts are reprinted |

## Design rules that worked

- Clearance: 0.4 mm sliding/print-in-place, 0.3 mm per side for drop-in lids, 0.2 mm slot over tongue.
- Overhangs 45 deg max: sloped seams, lips, ledges as 0.5 mm stair steps, V-grooves for decoration.
- Every part has a flat face at z = 0; nothing starts above the bed.
- Hidden joints: tabs end at the mating surface so no ledge shows.
- Decor: even top/bottom margins on flutes; `$fn` 72 for flute spheres, 48 for wall posts.
- Bed limit 256: shrink, split, or let the held object overhang.
- Filament savings that keep outside dimensions: lean infill first (free); thinner walls (4.5 -> 3.2 mm saved 14% on the base) change inner sizes, so only with a full reprint. Floor thickness is often locked by cavity height.

Model patterns (perimeter walls, flutes, drawers, lid/divider slots, viewer): [reference.md](reference.md).

## Bambu 3MF internals (why make_3mf.py exists)

- CLI `--load-settings` applies only the leaf preset; the script flattens `inherits` + `include` chains.
- CLI `--arrange` overflows one plate and drops objects off-bed; the script places objects itself.
- Filament keys: one value per filament (Direct Drive Standard variant). Adding filament keys the CLI omitted crashes Bambu Studio on load ("invalid config, load geometry only").
- Preset names come from the json `name` field, not the file name (`Support For PLA/PETG` vs `...PLA-PETG.json`).
