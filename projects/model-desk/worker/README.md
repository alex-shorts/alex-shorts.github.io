# model-desk-doorbell

Cloudflare Worker that takes a comment from Model Desk and forwards it. The page does not store the webhook URL or the bearer token.

The Worker accepts `POST` JSON:

```json
{
  "project": "charging-station",
  "comment": "The left drawer sticks",
  "author": "Alex",
  "image": "data:image/jpeg;base64,...",
  "design": { "shapes": [] },
  "pins": [
    {
      "n": 1,
      "pos": [120.5, 64.0, 42.6],
      "partId": "base",
      "partName": "Base",
      "label": "front lip"
    }
  ]
}
```

`author`, `image`, `design`, and `pins` are optional. The body must stay under about 1.2 MB. Browsers may call it from `https://alex-shorts.github.io` and from localhost. It forwards `project`, `comment`, `text` (the same words as `comment`), `author`, `image`, `design`, `pins` (when present), and `receivedAt`. A note can also include `parts`: a list of `{ "id", "name" }` for the shapes the note is about. `pins` is a list of numbered 3D spots (`n`, `pos` in mm, optional `partId` / `partName` / `label`). Older clients that omit `pins` still work. `kind` is still added only for an import, so a normal comment stays a comment.

An import uses the same POST, with `kind` set to `import` and `url` set to a `makerworld.com/<language>/models/<id>` link:

```json
{
  "project": "makerworld",
  "comment": "Import this MakerWorld model: https://makerworld.com/en/models/13849",
  "kind": "import",
  "url": "https://makerworld.com/en/models/13849",
  "author": "Alex"
}
```

`kind` and `url` are forwarded only for an import. A normal comment is unchanged. The live Worker forwards the new fields after the next deploy. Until then the comment text still carries the link.

Each accepted comment and import gets an id (a timestamp plus random). The webhook body includes that id as `commentId`. The same id is stored in the `MODEL_DESK_COMMENTS` KV namespace. The stored entry is `{ id, project, comment, author, parts, pins, kind, url, createdAt, status: "received", hasImage }`. The screenshot is not stored. `hasImage` is true when a picture was attached. `design` is forwarded and not stored. `pins` are stored so the desk history can show them.

**Deploy required:** after this change lands, run `npx wrangler deploy` from `projects/model-desk/worker` so live comments forward and store `pins`. Until then, notes without pins still work; pins from a new page build would be dropped by an old Worker.

`GET /comments` returns `{ "comments": [ ... ] }`, newest first, at most 100. `GET /comments?project=<slug>` returns that project's notes, newest first, at most 100. Browsers on `https://alex-shorts.github.io` and on localhost can read it. The page merges this list with `comments/log.json`. Until this Worker is deployed, `GET /comments` will 404 and the page shows the log file only.

The binding is already in `wrangler.toml` (`MODEL_DESK_COMMENTS`, id `a7b4ff89a00b4b9e9d90234672493e04`). `npx wrangler deploy` attaches it. Do not put a new namespace id in the file.

## Deploy

Do this from `projects/model-desk/worker` on a machine where you want the live bell. This repo does not deploy it.

1. Install Wrangler if you do not have it: `npm install --global wrangler` (or use `npx wrangler`).
2. `npx wrangler login`
3. `npx wrangler secret put MODEL_DESK_WEBHOOK_URL`  
   Paste the full URL that should receive the JSON (the automation that wakes an agent).
4. `npx wrangler secret put MODEL_DESK_WEBHOOK_SECRET`  
   Paste a long random string. The same value has to be what the receiver expects. It never goes in git.
5. `npx wrangler deploy`  
   Wrangler prints a URL like `https://model-desk-doorbell.<account>.workers.dev`.
6. Put that URL in `projects/model-desk/config.json` as `workerUrl`, replacing `https://model-desk-doorbell.example.workers.dev`, and push.

Until step 6, the comment button shows that the bell did not answer.

## Local check

`node test.mjs` from this folder starts a fake webhook and checks CORS, validation, and the forwarded bearer token. No Cloudflare account required.
