// Checks that short links really work on the live site:  node tools/check-live.mjs [site address]
// Stores one test greeting the size of a real photo letter, reads it back, and prints a link to open.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
globalThis.window = globalThis;
(0, eval)(readFileSync(new URL('../link.js', import.meta.url), 'utf8'));
const L = globalThis.GreetingLink;
const site = (process.argv[2] || 'https://fanciful-griffin-c2dbf7.netlify.app').replace(/\/$/, '');

const letter = await L.encode({ ...L.defaults(), name: 'Titli', sender: 'Rik', lines: ['This greeting was made by tools/check-live.mjs.', 'If you can read it, short links work.'] });
const big = 'x'.repeat(24000) + '~' + letter; // as heavy as the largest photo

async function store(code) {
  const r = await fetch(site + '/api/greeting', { method: 'POST', body: code });
  const id = await r.text();
  assert.match(id, /^[0-9a-f]{16}$/, `POST /api/greeting answered ${r.status}. 404 means the function is not deployed: see netlify.toml.`);
  const back = await fetch(`${site}/api/greeting?id=${id}`);
  assert.equal(back.status, 200, `GET /api/greeting answered ${back.status}`);
  assert.equal(await back.text(), code, 'the greeting came back changed');
  return `${site}/g#s.${id}`;
}

await store(big);
const link = await store(letter);
assert.ok(link.length < 100);
assert.equal((await fetch(site + '/api/greeting?id=0000000000000000')).status, 404, 'an unknown number must be 404');
assert.equal((await fetch(site + '/api/greeting', { method: 'POST', body: '<script>' })).status, 400, 'junk must be refused');
console.log(`Short links work.\nOpen this on your phone (${link.length} characters): ${link}`);
