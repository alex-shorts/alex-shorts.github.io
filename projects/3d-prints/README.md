# 3D Prints catalog

Categorized list of print designs, with a Favorites list and a **Load in Model Desk** handoff.

Open `index.html`. The page reads `data/prints.json` only, so a later routine can append new prints without touching the UI.

## Add a print

Append an object to `items` in `data/prints.json`. Keep `id` unique.

```json
{
  "id": "short-slug",
  "title": "Print name",
  "category": "Fidgets, Toys & Flexi Animals",
  "subcategory": "Flexi",
  "url": "https://makerworld.com/en/models/123",
  "imageUrl": "https://…",
  "localImage": null,
  "image": "https://…",
  "description": "One or two sentences.",
  "printTime": "2 hours 10 minutes",
  "commercialUse": false,
  "license": "Standard Digital File License",
  "sourceList": ["Best of the best (Dec 20, 2026)"],
  "tags": ["bambu-x2d"],
  "addedDate": "2026-12-20",
  "featured": true
}
```

- `image` is what the card shows. Use `imageUrl`, or `images/<file>` after dropping a photo in `images/`.
- `sourceList` is always an array.
- `commercialUse` is `true`, `false`, or `null`.
- If a category is new, also add it to the `categories` array.

## Favorites

Stars, notes, and To Print / Printed marks stay in this browser (`localStorage` key `3d-prints.favorites.v1`). Export or import JSON from the Favorites panel.

## Model Desk

**Load in Model Desk** writes `model-desk.catalog-handoff.v1` and opens `../model-desk/` with the print title, source URL, and category. Model Desk shows a reference card and, for MakerWorld links, fills the import box.
