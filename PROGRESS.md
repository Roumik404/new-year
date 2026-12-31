# Notes

## Deploying
Short links work however the site is deployed, but GitHub is best.

1. **From GitHub (best):** link the Netlify site to this repository once. Every push to `main` then deploys by itself,
   and greetings are kept on your own Netlify site.
2. **By dragging the folder** onto the site's Deploys page. This never builds `netlify/functions/greeting.mjs`,
   so greetings are kept on dpaste.com instead (see below).

Afterwards run `node tools/check-live.mjs`. It saves a test greeting, reads it back and prints a link to open.

## How links work
- `/g#s.<id>`: the greeting (and photo) is kept in Netlify Blobs by `/api/greeting`.
- `/g#x.<key>.<id>`: used when the site has no function. The greeting is encrypted on the sender's phone and kept on
  dpaste.com for a year. The key exists only in the link, so dpaste sees unreadable text.
- A greeting small enough to keep the link under 100 characters stays inside the link itself.
- A longer link is never handed out. If nothing answers, the form says so and offers a retry.
- Older links with the letter inside (`/g#...A`, `/g#...B`, `greeting.html#data=...`) still open.

## Tools
- `tools/serve.mjs` runs the pages locally with the /g address: `node tools/serve.mjs 8027`
- `tools/test-link.mjs` checks the link format and both kinds of short link.
- `tools/check-live.mjs` checks short links with the live site.
- `tools/make-sounds.mjs` regenerates every sound (needs ffmpeg).
- `_backup-original/` is the site before the first upgrade.
