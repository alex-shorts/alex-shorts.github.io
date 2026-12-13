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
- `intro` — the opening paragraph. A name listed in `intro_refs` is linked.
- `intro_refs` — optional `[{ "display", "search" }]`. `search` is the BibleGateway query. `display` is the words in `intro` to link.
- `sections` — the chapter's ideas, in order. Each section has:
  - `number`
  - `heading` — the idea
  - `point` — optional, one or two sentences
  - `verses` — `[{ "ref", "line" }]`. `line` is the short paraphrase that follows the reference, such as `says ...`. The page links `ref` to BibleGateway NKJV and does not quote the verse.
- `differs` — optional `{ "text", "refs" }` for the closing box. Use `refs` when the printed reference differs from the search text, for example an en dash in `display`.

Do not paste Carnegie's prose. A short paraphrase of the point is enough. Do not invent a reference.

The page reads this file. A new chapter does not need an HTML edit. Print uses the same chapter.
