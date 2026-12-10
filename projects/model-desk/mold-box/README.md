# Silicone mold box

Browser tool on Model Desk (`#/mold`) that turns a desk part or dropped STL into a printable silicone mold box.

## What you get

- **Base** — pedestal / registration so the model sits centered, plus a seal groove for the walls
- **Contour walls** — follow the model’s top outline, offset by the silicone gap; split into 2–4 pieces
- **Clips** — separate sliding U-clips (0.4 mm clearance) that hold wall flanges together
- **Silicone estimate** — cavity − model volume × density (default 1.1 g/cm³), compared to a plain rectangular box

Runs fully in the browser with Manifold WASM. No server, no login. Idea inspired by SplitMold; no SplitMold code or assets.

## Print rules

Uses the desk’s print clearances: 0.4 mm clip gap, 0.3 mm wall-to-base seat, stepped 45° bed chamfer on the base, no brim / no supports intended.

## Verify

```bash
node scripts/verify_mold_box.mjs
node --test tests/mold-box.test.mjs
```

Outputs land in `mold-box/verify/` with `report.json`.
