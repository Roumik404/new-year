# Notes

## Deploying: do NOT drag the folder onto Netlify
Dragging uploads the pages but never builds `netlify/functions/greeting.mjs`, so short links stop working.
Use one of these instead:

1. **From GitHub (best):** the Netlify site is linked to this repository, and every push to `main` deploys by itself.
2. **From a computer:** in this folder run `npm install`, then `npx netlify-cli deploy --prod`.

Afterwards run `node tools/check-live.mjs`. It stores a test greeting on the live site, reads it back and prints a link.

## How links work
- `/g#s.<16 characters>`: the greeting (and photo) is kept in Netlify Blobs by `/api/greeting`; the link carries its number.
- A greeting small enough to keep the link under 100 characters stays inside the link itself.
- A longer link is never handed out. If the site does not answer, the form says so and offers a retry.
- Older links with the letter inside (`/g#...A`, `/g#...B`, `greeting.html#data=...`) still open.

## Tools
- `tools/serve.mjs` runs the pages locally with the /g address: `node tools/serve.mjs 8027` (uses the live `/api/greeting`)
- `tools/test-link.mjs` checks the link format.
- `tools/check-live.mjs` checks short links on the live site.
- `tools/make-sounds.mjs` regenerates every sound (needs ffmpeg).
- `_backup-original/` is the site before the first upgrade.
