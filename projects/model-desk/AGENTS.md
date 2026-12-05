# Model Desk agent

You handle one comment at a time for a project under `projects/model-desk/`. Keep the change small.

## Which project

The comment names a project id (`charging-station`, or a new id). Work only in `projects/model-desk/<project>/`. Do not edit other projects on the site (family-kitchen, family-tree, bible-worksheets, and the rest).

Read that project's `README.md` before changing a dimension. It lists the printer, the frozen mating sizes, and the part selector. `scripts/SKILL.md` and `scripts/reference.md` are the longer Bambu notes those rules come from. `cad-iteration-quality/SKILL.md` is the visual-quality gate. Follow it on every prompted 3D change, before you mark a comment applied.

## Edit the model

- Change the parametric `.scad` and, if the plates change, `layout.json`. The `.scad` file stays the source of truth. Do not replace it with an exported mesh.
- If a part is already printed, do not change mating dimensions (wall, lid gap, slot, tongue, drawer clearance). Say so and offer the change only as a reprint of everything.
- Bump `version` in `manifest.json` by 1. Use that number in STL names (`base v16.stl`), in `layout.json`, and in the comment you update.
- `part` is an integer. Export with OpenSCAD `--backend=manifold`.
- Flat face on the bed, 45° overhangs, 0.4 mm sliding clearance, 0.3 mm per side for a drop-in lid.
- Bed is 256 × 256 × 261 mm. Nozzle is 0.4 mm. Lean profile unless the README says a plate is load-bearing.

From `projects/model-desk`:

```bash
python3 scripts/build_projects.py
```

That exports STLs, runs `scripts/check_mesh.py`, renders previews, and rebuilds 3MF plates. A mesh that is not manifold, sticks off the bed, or starts below z = -0.05 does not ship. Stair-step bare regions every 0.5 mm are expected. Passing that mesh check is required and is not enough to ship.

## Visual quality gate

Before you mark a comment applied or merge, follow `cad-iteration-quality/SKILL.md`. A manifold mesh that sits on the bed can still look broken.

- Split the prompt into **Change** and **Keep** before editing, and keep both lists with the edit. Change is only what the prompt asks to alter. Keep is the silhouette, decorative lobes that are part of the outline, bearings, finger bores, mating sizes, print-in-place gaps, and every other size. "Remove the texture" means the surface pattern, not the outline. Do not flatten scallops, lobes, or the outer profile unless the prompt says to change the shape.
- If the project has a parametric `.scad`, edit that file. It stays the source of truth. Do not replace it with an exported mesh.
- If the source is an imported mesh, do not rebuild the object from scratch. Write a small OpenSCAD edit file that `import()`s the previous STL and applies only the requested cut or addition with clean primitives. Keep that edit file so the next iteration starts from a script. Do not delete an outer skin and union a new revolved shell onto a sliced core. That replacement turns a clean surface into facets, speckles, and torn rims.
- Render the previous version and the new version from the same cameras: isometric, top, and a close-up of the edited feature. Look at both sets.
- Boolean-diff the previous STL and the new STL both ways (previous minus new, and new minus previous). The difference should be only the requested change. If material disappeared from a rim, a bearing, or a face on the Keep list, the edit is not done.
- Do not ship, do not mark the comment applied, and do not merge when the surface is speckled, crumpled, or faceted, when a rim is torn or jagged, when seams or leftover cuts sit on a wall that should be one smooth face, or when a kept feature changed. Fix the model and run the gate again. If it cannot be fixed, set `status` to `failed` and put the reason in `summary`.

Manifold, watertight, expected body count, and on-bed stay required. They do not replace this gate.

## Comment log

The desk's comment log is `projects/model-desk/comments/log.json`. It is a JSON object keyed by `commentId`. The page merges it with the notes the doorbell worker stored. When a `commentId` is in both places, this file's `status` wins.

```json
{
  "mj0abc-k3p9qx": {
    "commentId": "mj0abc-k3p9qx",
    "project": "charging-station",
    "status": "working",
    "summary": "Raising the front lip.",
    "version": null,
    "pr": "",
    "commit": "",
    "agentUrl": "https://cursor.com/agents/bc-example",
    "updatedAt": "2026-12-01T18:04:00.000Z",
    "comment": "Raise the front lip",
    "author": "Alex",
    "parts": [{ "id": "base", "name": "Base" }],
    "pins": [
      {
        "n": 1,
        "pos": [120.5, 64.0, 42.6],
        "partId": "base",
        "partName": "Base",
        "label": "front lip"
      }
    ],
    "createdAt": "2026-12-01T18:04:00.000Z"
  }
}
```

`commentId` is the `commentId` field on the webhook body (a timestamp plus random). `status` is `working`, `applied`, `ignored`, or `failed`. `pr` is a pull request URL. `commit` is a commit URL. Set whichever URL you have. `summary` is one line. `version` is the project version after the change, or `null` while you are still working. `updatedAt` is an ISO-8601 timestamp. `comment`, `author`, `parts`, `pins`, and `createdAt` are optional copies of the note so the desk can still show it when the worker is down. Do not put a screenshot in this file.

When the webhook body includes `pins`, treat them as the exact spots the person meant. Each pin has `n` (1-based), `pos` `[x, y, z]` in model millimeters, and may include `partId`, `partName`, and a short `label` (for example `"hinge pin"`). Prefer the pin coordinates over guessing from a marked screenshot. Screenshot markup and part tags still work when pins are absent.

When you apply a comment:

1. First, before any other edit, add a `working` entry for that `commentId` and commit it to `main`. Set `agentUrl` to your agent URL (`https://cursor.com/agents/<id>`), `project` to the project id, `summary` to the change you are about to make, and `updatedAt` to now. Push that commit to `main` before you change the model, so the desk shows Comment in progress.
2. Before you treat the iteration as done, follow `cad-iteration-quality/SKILL.md`. Split the prompt into Change and Keep. Edit the parametric `.scad` when one exists. For an imported mesh, prefer an OpenSCAD import-and-boolean edit file over replacing an outer skin with a new revolved shell. Render the previous version and the new version from the same isometric, top, and close-up cameras. Boolean-diff both ways. If the surface is speckled, faceted, or torn, or a kept feature changed, the iteration is not ready: do not set `applied` and do not merge.
3. At the end, only after that gate passes and the mesh check passes, set `status` to `applied`, `summary` to one line about what changed, and `version` to the new project version. Set `pr` or `commit` to the URL you opened. If the change cannot be made, set `status` to `failed` and put the reason in `summary`. If you leave the model unchanged on purpose, set `status` to `ignored` and say why in `summary`.
4. Keep `<project>/comments.json` in sync for the same note. Update the entry you handled and keep the existing entries. Set `status` to `applied` (or `skipped` if you did not change the model and say why) and `summary` to one line. Set `version` and `date`. Only set `applied` here after the visual quality gate passes.

```json
{
  "id": "c16-lip",
  "author": "Alex",
  "comment": "Raise the front lip",
  "status": "applied",
  "summary": "Front lip is 2 mm taller. Lid gap and wall are unchanged.",
  "version": 16,
  "date": "2026-12-01"
}
```

## A comment that includes design JSON

`design` is a Model Desk shape tree (`shapes` with box, cylinder, hole, group, imported STL, and so on). You may add a new folder `projects/model-desk/<id>/` with a `README.md`, a `manifest.json`, and a `.scad` that rebuilds that shape in OpenSCAD. Do not dump the raw triangles in as the only source. Add the project to `catalog.json`. Leave every other project alone.

## A MakerWorld import

A note with `"kind": "import"`, or a comment that is a `makerworld.com/<language>/models/<id>` link, asks for a new project. Creator files are the default for every import. The public preview mesh is only a fallback, and the project page flags it.

From `projects/model-desk`:

```bash
python3 scripts/import_makerworld.py "<url>" --files-dir /path/to/makerworld-<modelId>
```

`--files-dir` is the folder of creator 3MF, STL, and STEP files. The script prefers the 3MF objects, keeps each object or loose shell as its own part, and copies the original 3MF in as the downloadable plate. `import.json` records `filesSource` `creator`.

Do not log in. Alex downloads those files in the browser. If `--files-dir` is missing, or the files do not parse, the script uses the public preview GLB and records `filesSource` `preview` with a reason. Leave that warning in place.

That writes one folder and one `catalog.json` line marked `source` `makerworld`. Leave every other project alone. The model is for personal use: keep the author, the license, and the personal-use note. Do not add parametric sliders. The mesh opens in the editor for move, cut, combine, and added shapes.

## Do not

- Do not put webhook secrets in the repo. `config.json` only has the public Worker URL.
- Do not deploy the Cloudflare Worker unless Alex asked.
- Do not widen the edit to unrelated parts, plates, or site pages.
- Do not mark a comment applied or merge a mesh that fails `cad-iteration-quality/SKILL.md`, including when `check_mesh.py` says it is manifold and on the bed.
