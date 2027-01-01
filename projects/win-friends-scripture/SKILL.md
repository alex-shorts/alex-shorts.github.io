---
name: win-friends-chapter
description: >-
  Use when adding or revising a Win Friends & Scripture chapter under
  projects/win-friends-scripture/. Chapter 1 is the format. Do not invent a
  new layout, copy mode, verse map, or memory-verse block.
---
# Win Friends & Scripture chapter

Chapter 1 is the finished format. Read `chapter-01/chapter.js`, `chapter-01/index.html`, `render.js`, and `study.css` before writing. Match that page. Do not revive the older Dad/Son, KJV, verse-map, or memory-verse layout.

## Files

- One folder per chapter: `chapter-01/`, `chapter-02/`, `chapter-03/`, and so on.
- `index.html` is the Chapter 1 shell. Copy it. Change only the meta description.
- `chapter.js` holds `window.CHAPTER`. That is the only content file to rewrite.
- `render.js` and `study.css` are shared. Do not add a second renderer or a chapter-only stylesheet.
- After the chapter exists, set that row in `outline.json` to `"status": "live"` and `"href": "chapter-0N/"`.
- Point the previous chapter's `next` at the new folder, and set the new chapter's `prev`.

## Page

One copy for both readers. The toolbar is: All chapters, Print, and the print hint. No Dad's copy / Son's copy toggle.

The rendered page has, in order:

1. Mast: kicker, part and week, title, principle, lede
2. The chapter, in brief
3. The Chapter, Retold
4. Questions
5. This week
6. Prev/next links
7. Edition line and ESV copyright

Do not add a verse map, a For Dad fence, separate Dad and Son questions, writing lines, takeaways, or a memory-verse section.

## `chapter.js` schema

Use only these fields:

- `week`, `weeks` (30), `partName`, `chapter`, `title`, `principle`
- `lede` and `sourceNote`, same wording pattern as Chapter 1
- `prev` / `next` when a neighbor chapter is live
- `summary`: one sentence
- `retelling.note` and `retelling.segments`
- `questions`: an array of strings
- `challenge`: `title` (`This week`), `paragraphs`, `intro`, `steps`
- `copyright`: the same ESV notice Chapter 1 uses

Each retelling segment has `heading`, `lookFor`, `paragraphs`, and `verses`. A verse has `ref`, `text`, and may keep a `note` in the file. The page shows the reference and the verse, not the note.

## Writing

- Verse text is the English Standard Version. Check every quotation against the ESV. Label it ESV. Keep the Crossway copyright notice.
- The chapter title and the principle line are Carnegie's. Everything else is our own words. Do not quote or closely paraphrase the book.
- The brief is one sentence.
- The retelling walks the chapter in reading order. Each segment is a short factual summary, usually one paragraph, about 25 to 70 words. No moral of our own. Do not track Carnegie's sentences.
- `lookFor` is a few words, not a quotation.
- Questions are one-line prompts that point outward, like Chapter 1. Same questions for both readers.
- The week's section names the fence, then gives a short practice list.
- Write for the two readers together. Do not pitch the page down, and do not add a second, longer essay.

## Check

Open the chapter, the index, and the previous chapter. Confirm the new chapter matches Chapter 1's sections, print layout, and ESV labeling, with no console errors. Then publish only when asked.
