// Checks the link format and compares old and new lengths:  node tools/test-link.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
globalThis.window = globalThis;
(0, eval)(readFileSync(new URL('../link.js', import.meta.url), 'utf8'));
const L = globalThis.GreetingLink;
const base = 'https://fanciful-griffin-c2dbf7.netlify.app/';
const oldLink = (c) => base + 'greeting.html#data=' + Buffer.from(JSON.stringify({
  name: c.name, date: c.date, signoff: L.signoff(c.sender), lines: c.lines
})).toString('base64');
const en = 'Do you remember the ferry we almost missed? You laughed the whole way across, and the river was full of lights.';
const bn = 'মনে আছে সেই ফেরিটা, যেটা আমরা প্রায় ধরতে পারিনি? সারা পথ তুমি হাসছিলে, আর নদী ভরে ছিল আলোয়। 🌻✨';
const long = {
  en: `I kept thinking about how quickly this year went, and how many of its best hours had you in them.
There were hard weeks too. You never made a fuss about helping, you just turned up with tea, sat on the floor, and waited until I felt like talking.
Remember March, when the power went out and we played cards by a torch balanced in a coffee mug? I still think you cheated, and I still have the queen of hearts to prove it.
Then came the monsoon, the leaking kitchen, your terrible umbrella, and that long walk home past the flower market because every bus was full. My shoes never recovered. I would do it again tomorrow.
You taught me to ring people instead of worrying about them. You taught me that a bad photograph of a good day is worth keeping. I have both now, more phone calls and far too many blurry pictures.
In September you said the city looks kindest from the water, and I laughed. Tonight I built you a whole river to say that you were right.
So this is a small thank you, written slowly on the last quiet evening before the fireworks begin.
I hope the new year is gentle with you. I hope you finish the book, plant the balcony, learn that impossible song on the harmonium, and finally take the early train to the hills.
I hope your mother's knee heals, your brother calls more often, and the neighbour's dog keeps choosing your doorstep over everyone else's.
I hope work gives you back your Sundays, and that you spend at least one of them doing absolutely nothing.
And when it all gets loud, or heavy, or simply too much to carry before breakfast, call me. I will always pick up.
Look up tonight. One of those lanterns is yours.`,
  bn: `বছরটা কত তাড়াতাড়ি কেটে গেল, আর তার সেরা মুহূর্তগুলোয় তুমি ছিলে, সেটাই বারবার ভাবছি।
কঠিন দিনও ছিল। তুমি কখনও কিছু বলোনি, শুধু চা নিয়ে এসে পাশে বসেছ, যতক্ষণ না আমার কথা বলতে ইচ্ছে করেছে।
মার্চের সেই রাতটা মনে আছে, যখন আলো চলে গেল আর আমরা কফির মগে টর্চ রেখে তাস খেললাম? আমি আজও মনে করি তুমি চুরি করেছিলে।
তারপর এল বর্ষা, রান্নাঘরের ছাদ চুঁইয়ে জল, তোমার ভাঙা ছাতা, আর ফুলের বাজার পেরিয়ে সেই লম্বা হেঁটে বাড়ি ফেরা। জুতোজোড়া আর বাঁচেনি, তবু কালই আবার হাঁটতে রাজি।
তোমার কাছেই শিখেছি, কারও জন্য দুশ্চিন্তা না করে তাকে একটা ফোন করতে হয়। শিখেছি, ভালো দিনের ঝাপসা ছবিও যত্ন করে রেখে দিতে হয়।
সেপ্টেম্বরে তুমি বলেছিলে, জলের উপর থেকে শহরটাকে সবচেয়ে মায়াময় লাগে। আমি হেসেছিলাম। আজ রাতে তোমার জন্য গোটা একটা নদী বানিয়ে বলছি, তুমিই ঠিক ছিলে।
নতুন বছর তোমার জন্য কোমল হোক। বইটা শেষ হোক, বারান্দায় গাছ বসুক, হারমোনিয়ামে সেই কঠিন গানটা এবার উঠে আসুক, আর ভোরের ট্রেনে চেপে পাহাড়ে যাওয়া হোক।
মায়ের হাঁটুর ব্যথা সারুক, ভাই আরও ঘন ঘন ফোন করুক, আর রবিবারগুলো আবার তোমার নিজের হোক।
যখন সব খুব ভারী লাগবে, আমাকে ফোন কোরো। আমি সবসময় আছি।
আজ রাতে একবার আকাশের দিকে তাকিয়ো। ওই ফানুসগুলোর একটা তোমার।`
};
const who = { en: { name: 'Titli', sender: 'Rik' }, bn: { name: 'তিতলি', sender: 'ঋক' } };
const rows = [];
for (const lang of ['en', 'bn']) {
  for (const [size, lines] of [['default', L.DEFAULTS.lines], ['short', [lang === 'en' ? en : bn]], ['long', long[lang].split('\n')]]) {
    const cfg = { ...L.defaults(), ...who[lang], lines };
    const code = await L.encode(cfg);
    assert.deepEqual(L.decode('#' + code), cfg, `${lang} ${size} round trip`);
    const old = oldLink(cfg), back = L.decode(new URL(old).hash);
    assert.deepEqual([back.name, back.lines, back.signoff, back.scenes.length, back.bouquetFlower], [cfg.name, lines, L.signoff(cfg.sender), 4, 'f'], 'old link');
    // the old form sent no lines at all when the letter was left empty
    const oldUsed = size === 'default' ? oldLink({ ...cfg, lines: [] }) : old, link = `${base}g#${code}`;
    rows.push({ language: lang, letter: size, characters: lines.join('\n').length, old: oldUsed.length, new: link.length, saved: Math.round(100 - link.length / oldUsed.length * 100) + '%' });
  }
}
console.table(rows);

// all scene and flower choices, awkward text, and no CompressionStream
const Keep = globalThis.CompressionStream;
const codes = Object.keys(L.FLOWERS);
for (const compress of [true, false]) {
  globalThis.CompressionStream = compress ? Keep : undefined;
  for (let m = 1; m < 16; m++) for (const a of codes) for (const b of codes) {
    const cfg = { ...L.defaults(), scenes: L.SCENES.filter((_, i) => m & (1 << i)), landingFlower: a, bouquetFlower: b, name: 'Ā ऋ 👩‍👩‍👧', lines: ['<b>&"\'', 'ǿ ৎ 🎆'.repeat(40)] };
    const code = await L.encode(cfg), got = L.decode(code);
    assert.deepEqual(got.scenes, cfg.scenes);
    if (m & 1) assert.equal(got.landingFlower, a);
    if (m & 4) assert.equal(got.bouquetFlower, b);
    assert.equal(got.name, cfg.name);
    if (m & 8) assert.deepEqual(got.lines, cfg.lines);
    assert.match(code, /^[\w-]+[AB]$/);
  }
}
globalThis.CompressionStream = Keep;
const huge = { ...L.defaults(), lines: Array.from({ length: 900 }, () => Math.random().toString(36).repeat(3)) };
assert.deepEqual(L.decode(await L.encode(huge)).lines, huge.lines);
const good = await L.encode({ ...L.defaults(), lines: long.en.split('\n') });
for (const n of [1, 2, 5, 40, 300]) assert.equal(L.decode(good.slice(0, -n)).broken, true, `cut by ${n}`);
assert.equal(L.decode(''), null);
assert.equal(L.decode('#gift'), null);

// short links: a site without the function falls back to the encrypted store, and a damaged key is noticed
const realFetch = globalThis.fetch, kept = {};
globalThis.fetch = async (url, how = {}) => {
  if (String(url).startsWith('/api')) return new Response('', { status: 404 });
  if (how.method !== 'POST') return new Response(kept[url] || '', { status: kept[url] ? 200 : 404 });
  kept['https://dpaste.com/ABCD23456.txt'] = how.body.get('content') + '\n';
  return new Response('https://dpaste.com/ABCD23456\n', { status: 201 });
};
const ref = await L.save(good, '/api/greeting');
assert.match(ref, /^x\.[\w-]{22}\.ABCD23456$/);
assert.ok(L.REF.test(ref) && !L.REF.test(ref.slice(0, -1)) && !L.REF.test(good));
assert.ok(!Object.values(kept)[0].includes(good.slice(0, 40)), 'only locked text leaves the phone');
assert.equal(await L.load(ref, '/api/greeting'), good);
assert.equal(await L.load(ref.replace(/^x\../, (m) => 'x.' + (m[2] === 'A' ? 'B' : 'A')), '/api/greeting'), 'missing');
globalThis.fetch = realFetch;
console.log('All link checks passed.');
