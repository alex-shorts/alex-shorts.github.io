# How to Win Friends & Proverbs

Dale Carnegie's *How to Win Friends and Influence People*, one chapter at a time, beside the Proverbs that teach the same idea.

Open [index.html](index.html) from the site root:

```bash
npx --yes serve .
```

Then visit `/projects/how-to-win-friends/`.

## Add the next chapter

Edit only `data/chapters.json`. Find the next chapter with `"status": "coming"` and set `"status": "live"`. Add:

- `principle` — the principle in one line
- `summary` — two or three sentences in your own words
- `proverbs` — 3–8 items, each `{ "ref", "kind", "note", "text" }`. `kind` is `"direct"` or `"indirect"`. `note` is one line on why it fits.
- `differs` — optional `{ "ref", "text", "note" }` when Proverbs pushes back on or qualifies the principle
- `notes` — optional, for a line in the chapter that is not a Proverb

Copy `text` from `projects/proverbs-link/data` (CJB) when that verse is already there. If it is not, omit `text`. The page will link the reference and will not quote it. Do not type verse wording from memory, and do not invent a reference.

Do not paste Carnegie's prose. A chapter title and the one-line principle are enough of his wording.

The page reads this file. A new chapter does not need an HTML edit.
