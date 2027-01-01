# Model Desk

Designs for the Bambu Lab X2D. The gallery is `index.html`.

## Catalog handoff

**Load in Model Desk** on `../3d-prints/` opens this gallery with a reference card for that print. The card uses the query string plus `localStorage` key `model-desk.catalog-handoff.v1`. MakerWorld links fill the import box. Dismiss clears the card. Existing designs, comments, and the mold box stay as they were.

## Silicone mold box

Open `#/mold` (or **Mold box** in the nav). Pick a desk part or drop an STL to get a printable base, contour walls, and clips in the browser — no login. See `mold-box/README.md`.

## MakerWorld imports

Creator files are the default for every import. The public preview mesh is a fallback, and the gallery flags it.

```bash
python3 scripts/import_makerworld.py "https://makerworld.com/en/models/13849" \
  --files-dir /path/to/makerworld-13849
```

`--files-dir` is the folder of creator 3MF, STL, and STEP files from a signed-in MakerWorld download. The script does not log in. It prefers the 3MF objects, keeps each object or loose shell as its own part, and copies the original 3MF in as the project's downloadable plate. `import.json` records `filesSource` `creator`.

If `--files-dir` is left out, or those files do not parse, the script uses the public preview GLB and records `filesSource` `preview` with a reason. The gallery card and the project page then say the mesh is only a preview.

Keep the author, the license, and the personal-use note on the project.

```bash
python3 -m unittest tests/test_import_makerworld.py
node --test tests/files-source.test.mjs
```
