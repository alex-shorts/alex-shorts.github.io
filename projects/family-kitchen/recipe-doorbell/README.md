# family-kitchen-doorbell

Cloudflare Worker that takes a recipe link pasted in the **Favorites** tab of the Family Kitchen weekly picker and forwards it to Homemaker's webhook routine in Grok Bot. The page never stores the webhook URL or the bearer token, so nothing secret goes into git (same pattern as Model Desk's `model-desk-doorbell`).

## What it accepts

`POST /import` (or `POST /`) with `Content-Type: application/json`:

```json
{ "url": "https://www.thereciperebel.com/crock-pot-chicken-thighs/", "note": "Try with rice" }
```

- `url`: required. Must be a public `http://` or `https://` link, at most 2000 characters. Localhost, private/LAN/link-local IPs, numeric-only hosts, and links with embedded user:password are rejected.
- `note`: optional text, trimmed, at most 500 characters.
- Browsers may call it only from `https://alex-shorts.github.io` and from `http://localhost` / `http://127.0.0.1` (local testing). Anything else gets `403`.
- Light spam guard: at most 10 requests per 10 minutes per `CF-Connecting-IP` (`429` after that). This is best-effort, per Worker instance.

It forwards this JSON to the webhook, with `Authorization: Bearer <FAMILY_KITCHEN_WEBHOOK_SECRET>`:

```json
{
  "source": "family-kitchen-favorites",
  "action": "import_recipe",
  "url": "https://www.thereciperebel.com/crock-pot-chicken-thighs/",
  "note": "Try with rice",
  "submitted_at": "2026-12-20T19:05:00.000Z"
}
```

Success returns `{ "ok": true, "message": "Sent to Homemaker—check back in 2–3 minutes." }`. Failures return `{ "ok": false, "error": "..." }` with a plain message; the webhook URL, secret, and upstream response are never echoed.

## Deploy (4 steps)

Run these on your computer, from this `recipe-doorbell` folder:

1. `npx wrangler login`
   Opens Cloudflare in your browser; approve it.
2. `npx wrangler secret put FAMILY_KITCHEN_WEBHOOK_URL`
   Paste: `https://api2.cursor.sh/automations/webhook/<YOUR_WEBHOOK_ID>`
3. `npx wrangler secret put FAMILY_KITCHEN_WEBHOOK_SECRET`
   Paste the webhook secret copied from the routine panel in Grok Bot.
4. `npx wrangler deploy`
   Wrangler prints a URL like `https://family-kitchen-doorbell.<account>.workers.dev`.

Then **send that `*.workers.dev` URL back to Homemaker**, which wires it into the picker's Favorites tab (paste-a-recipe-link box). The URL is public and safe to share; the two secrets are not.

## Local check

`node --check src/index.js && node test.mjs` from this folder. The test mocks `fetch`, so it needs no network and no Cloudflare account.
