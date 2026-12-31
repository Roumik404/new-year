// Checks that short links really work with the live site:  node tools/check-live.mjs [site address]
// Saves a greeting the way the form does, reads it back the way the receiver does, and prints a link to open.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
globalThis.window = globalThis;
(0, eval)(readFileSync(new URL('../link.js', import.meta.url), 'utf8'));
const L = globalThis.GreetingLink;
const site = (process.argv[2] || 'https://fanciful-griffin-c2dbf7.netlify.app').replace(/\/$/, ''), api = site + '/api/greeting';

const page = await (await fetch(site + '/link.js')).text();
console.log(page.includes('keepOnSpare') ? 'The site has the new pages.' : 'NOT DEPLOYED YET: the site still has the old pages, so new links will not open on it.');

const letter = await L.encode({ ...L.defaults(), name: 'Titli', sender: 'Rik', lines: ['This greeting was made by tools/check-live.mjs.', 'If you can read it, short links work.'] });
for (const code of ['x'.repeat(24000) + '~' + letter, letter]) { // as heavy as the largest photo, then without
  const ref = await L.save(code, api), link = `${site}/g#${ref}`;
  assert.equal(await L.load(ref, api), code, 'the greeting came back changed');
  assert.ok(link.length < 100, link);
  console.log(`${code.length} characters kept on ${ref[0] === 's' ? 'your own Netlify site' : 'dpaste.com, encrypted (your site has no function)'}, link is ${link.length} long`);
  if (code === letter) console.log('Open this on your phone: ' + link);
}
