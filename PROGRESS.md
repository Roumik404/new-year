# Progress

Status: **finished, ready to deploy.** Drag `deploy/` (or `new-year-2027.zip`) onto Netlify.

- `deploy/` is a copy of the site files in this folder. After editing a file here, copy it into `deploy/` again.
- `_backup-original/` is the site exactly as it was before the upgrade.
- `tools/serve.mjs` runs the site locally with the /g address: `node tools/serve.mjs 8027`
- `tools/test-link.mjs` checks the link format and prints old and new lengths.
- `tools/make-sounds.mjs` regenerates every sound (needs ffmpeg).

Tested in Chromium 159 and WebKit 27.2: 15 scene combinations, every flower and rose colour, old/new/damaged links,
Bengali and emoji, mute, replay, back, resize and tab switching mid-flight, mid-dissolve interruptions, reduced motion.
Not tested: real phones, sound by ear, iPhone sound, the /g address on Netlify itself.
