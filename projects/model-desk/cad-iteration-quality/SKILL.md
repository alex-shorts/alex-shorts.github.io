---
name: cad-iteration-quality
description: >-
  Use when prompting, designing, or iterating a 3D-printable model (OpenSCAD,
  imported STL, MakerWorld, Model Desk) and before calling an iteration done or
  merging it.
---
# CAD iteration quality

Use this on every prompted 3D change, including edits to an imported mesh. A manifold check is not a quality check. Ship only when the new model looks like the request and everything the request did not touch still looks like the previous version.

## 1. Split the prompt before editing

Write two short lists and keep them with the edit:

- **Change:** only what the prompt asks to alter.
- **Keep:** silhouette, decorative lobes that are part of the outline, bearings, finger bores, mating sizes, print-in-place gaps, and every other size.

"Remove the texture" means the surface pattern, not the outline. Do not flatten scallops, lobes, or the outer profile unless the prompt says to change the shape.

## 2. Pick the edit path

- If the project has a parametric `.scad`, edit that file. Do not replace it with an exported mesh.
- If the source is an imported mesh, do not rebuild the object from scratch. Write a small OpenSCAD edit file that `import()`s the previous STL and applies only the requested cut or addition with clean primitives. Keep that edit file so the next iteration starts from a script, not from a damaged export.
- Do not delete an outer skin and union a new revolved shell onto a sliced core. That replacement is what turns a clean creator surface into facets, speckles, and torn rims. Prefer subtracting the unwanted texture, or trimming with a measured primitive, and leave the rest of the original mesh in place.
- New curved cutters and additions need a high facet count (`$fn` 128 or more on a small ring). A low segment count reads as a polygon.
- Do not remesh a body the prompt did not ask to change.

## 3. Visual gate, same cameras

Before calling the iteration done, render the previous version and the new version from the same cameras:

- isometric
- top
- close-up of the edited feature

Look at the images. Reject the iteration if any of these appear and were not requested:

- speckled, crumpled, or faceted surfaces
- torn or sawtooth rims
- seams or leftover cuts on a wall that should be one smooth face
- nested parts that now look pulled apart
- notches or grooves that look blocky when the prompt asked for rounded
- damage to a bearing, inner bore, or other functional core

Manifold, watertight, expected body count, and on-bed are still required. They are not sufficient. A mesh can pass all of them and still be unusable.

## 4. Difference against the previous version

Compare the previous STL with the new STL using a boolean difference both ways (previous minus new, and new minus previous). The difference should be only the requested change.

Also count tiny triangles (face area under 0.0001 mm²). If the previous version had none and the new version has hundreds, the boolean left slivers. Fix the operation. Do not ship the slivers.

If material disappeared from a rim, a bearing, or a face on the Keep list, the edit is not done.

## 5. Report

Show the before and after renders. Say what changed and what was left alone. If the visual check or the difference check fails, say the iteration is not ready. Do not mark the comment applied, and do not merge.

## Sources this gate is based on

Ideas only, rewritten for this workflow. Do not paste those skills in wholesale.

- [OpenSCAD Claude skill](https://github.com/andreahaku/openscad_claude_skill): Modify mode edits an existing STL with OpenSCAD booleans and checks the result against the original so the difference is only the requested change.
- [Flowful CAD skill](https://github.com/flowful-ai/cad-skill): preview, then inspect the preview, then iterate, before delivering the STL.
- [CAD and 3D printing skills](https://github.com/FabianSchurig/cad-and-3d-printing-skills): a continuous wall should be one clean face, with no seam, sliver, or leftover cut, and a finding needs evidence.
