/*
 * A greeting as one code, and the short links that point to it.
 *
 * The code:   <payload>A            plain        (short messages)
 *             <payload>B            deflate-raw  (longer messages)
 *             <photo>~<payload>A|B  with a small grey photo in front
 * The last letter is the format version. It is a letter on purpose: chat apps drop a trailing "-" or "_".
 *
 * The links:  /g#<code>             a tiny greeting fits in the link itself
 *             /g#s.<id>             kept on this Netlify site (netlify/functions/greeting.mjs)
 *             /g#x.<key>.<id>       kept on dpaste.com, encrypted. Used when the site has no function,
 *                                   which is always the case after dragging the folder onto Netlify.
 * Old links:  greeting.html#data=<base64 JSON>
 */
window.GreetingLink = (function () {
  'use strict';

  const SCENES = ['landing', 'bridge', 'bouquet', 'letter'];
  // one letter per flower; roses have one per colour
  const FLOWERS = {
    f: ['sunflower', ''], t: ['tulip', ''], l: ['lotus', ''],
    r: ['rose', 'red'], p: ['rose', 'pink'], w: ['rose', 'white'], y: ['rose', 'yellow'], v: ['rose', 'lavender'], m: ['rose', 'mixed']
  };
  const DEFAULTS = {
    name: 'Friend',
    sender: '',
    date: 'January 1, 2027',
    lines: [
      'As the fireworks fade over the river and the lanterns drift into the quiet sky, I wanted to leave something a little slower for you.',
      'May 2027 bring you steady mornings, unhurried conversations, and small moments that stay warm long after the night is over.',
      'Whenever the year feels loud or heavy, I hope you remember there are people cheering for you quietly in the background.',
      'Here is to new chapters, brave steps, and keeping the light you already carry.'
    ],
    scenes: SCENES.slice(),
    landingFlower: 'f',
    bouquetFlower: 'f',
    photo: ''
  };

  const defaults = () => Object.assign({}, DEFAULTS, { lines: DEFAULTS.lines.slice(), scenes: SCENES.slice() });
  const signoff = (sender) => (sender ? `With warmth,\n${sender}` : 'With warmth,');
  const paragraphs = (text) => text.split(/\n+/).map((s) => s.trim()).filter(Boolean);

  // Swaps Bengali and Hindi letters (3 bytes each) with rarely used ones (2 bytes). Running it twice undoes it.
  const swapIndic = (s) => s.replace(/[\u0100-\u01ff\u0900-\u09ff]/g, (c) => String.fromCharCode(c.charCodeAt(0) ^ 0x800));

  function toBase64Url(bytes) {
    let s = '';
    for (const b of bytes) s += String.fromCharCode(b);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function fromBase64(text) {
    const s = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(s, (c) => c.charCodeAt(0));
  }
  const checksum = (bytes) => bytes.reduce((sum, b) => (sum * 31 + b) & 255, 7);

  async function deflate(bytes) {
    try {
      const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
      return new Uint8Array(await new Response(stream).arrayBuffer());
    } catch (_) {
      return null; // older browser: the plain format still carries everything
    }
  }

  // A small inflate, so even a browser without DecompressionStream can open every link.
  function inflate(src) {
    const out = [];
    let pos = 0, bit = 0;
    const bits = (n) => {
      let v = 0;
      for (let i = 0; i < n; i++) {
        if (pos >= src.length) throw new Error('Link is cut short');
        v |= ((src[pos] >> bit) & 1) << i;
        if (++bit === 8) { bit = 0; pos++; }
      }
      return v;
    };
    const table = (lengths) => {
      const count = new Array(16).fill(0), offset = [0, 0], symbols = [];
      lengths.forEach((l) => count[l]++);
      count[0] = 0;
      for (let i = 1; i < 15; i++) offset[i + 1] = offset[i] + count[i];
      lengths.forEach((l, i) => { if (l) symbols[offset[l]++] = i; });
      return { count, symbols };
    };
    const read = ({ count, symbols }) => {
      let code = 0, first = 0, index = 0;
      for (let len = 1; len < 16; len++) {
        code |= bits(1);
        if (code - count[len] < first) return symbols[index + code - first];
        index += count[len];
        first = (first + count[len]) << 1;
        code <<= 1;
      }
      throw new Error('Bad code');
    };
    const LEN = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
    const LEN_X = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
    const DIST = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
    const DIST_X = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];

    let last;
    do {
      last = bits(1);
      const type = bits(2);
      if (type === 0) {
        if (bit) { bit = 0; pos++; }
        const n = src[pos] | (src[pos + 1] << 8);
        pos += 4;
        if (pos + n > src.length) throw new Error('Link is cut short');
        for (let i = 0; i < n; i++) out.push(src[pos++]);
        continue;
      }
      let lit, dist;
      if (type === 1) {
        lit = table(Array.from({ length: 288 }, (_, i) => (i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8)));
        dist = table(new Array(30).fill(5));
      } else if (type === 2) {
        const nLit = bits(5) + 257, nDist = bits(5) + 1, nCode = bits(4) + 4;
        const order = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15], small = new Array(19).fill(0);
        for (let i = 0; i < nCode; i++) small[order[i]] = bits(3);
        const codes = table(small), lengths = [];
        while (lengths.length < nLit + nDist) {
          const s = read(codes);
          if (s < 16) { lengths.push(s); continue; }
          const value = s === 16 ? lengths[lengths.length - 1] : 0;
          for (let n = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7); n > 0; n--) lengths.push(value);
        }
        lit = table(lengths.slice(0, nLit));
        dist = table(lengths.slice(nLit));
      } else throw new Error('Bad block');
      for (;;) {
        const s = read(lit);
        if (s === 256) break;
        if (s < 256) { out.push(s); continue; }
        const n = LEN[s - 257] + bits(LEN_X[s - 257]), d = read(dist), back = DIST[d] + bits(DIST_X[d]);
        if (back > out.length) throw new Error('Bad distance');
        for (let i = 0; i < n; i++) out.push(out[out.length - back]);
      }
    } while (!last);
    return Uint8Array.from(out);
  }

  // Text layout, one per line: options, name, sender, date, then the letter. Defaults are left empty.
  function toText(cfg) {
    const has = (s) => cfg.scenes.includes(s);
    const mask = SCENES.reduce((m, s, i) => m | (has(s) ? 1 << i : 0), 0);
    // a flower nobody will see is not worth storing
    const first = has('landing') ? cfg.landingFlower : has('bouquet') ? cfg.bouquetFlower : 'f';
    const second = has('landing') && has('bouquet') ? cfg.bouquetFlower : first;
    let options = mask.toString(16) + first + (second !== first ? second : '');
    if (options === 'ff') options = '';
    const line = (s) => String(s || '').replace(/\s+/g, ' ').trim();
    const letter = has('letter') ? cfg.lines.join('\n') : '';
    const name = line(cfg.name), date = line(cfg.date);
    return [
      options,
      name === DEFAULTS.name ? '' : name,
      line(cfg.sender),
      has('letter') && date !== DEFAULTS.date ? date : '',
      letter === DEFAULTS.lines.join('\n') ? '' : letter
    ].join('\n').replace(/\n+$/, '');
  }

  function fromText(text) {
    const cfg = defaults(), [options, name, sender, date, ...lines] = text.split('\n');
    const mask = parseInt(options.charAt(0) || 'f', 16);
    if (mask) cfg.scenes = SCENES.filter((_, i) => mask & (1 << i));
    if (FLOWERS[options.charAt(1)]) cfg.landingFlower = cfg.bouquetFlower = options.charAt(1);
    if (FLOWERS[options.charAt(2)]) cfg.bouquetFlower = options.charAt(2);
    if (name) cfg.name = name;
    if (sender) cfg.sender = sender;
    if (date) cfg.date = date;
    if (lines.length) cfg.lines = lines;
    return cfg;
  }

  // the photo travels as it is (already compressed), so it is not packed a second time
  const photoUrl = (code) => `data:image/${code.startsWith('UklG') ? 'webp' : 'jpeg'};base64,${code.replace(/-/g, '+').replace(/_/g, '/')}`;

  async function encode(cfg) {
    const plain = new TextEncoder().encode(swapIndic(toText(cfg)));
    const packed = await deflate(plain);
    const usePacked = packed && packed.length < plain.length;
    const body = usePacked ? packed : plain;
    const bytes = new Uint8Array(body.length + 1);
    bytes.set(body);
    bytes[body.length] = checksum(body); // catches links that were cut while being copied
    const photo = cfg.photo && cfg.scenes.includes('letter') ? cfg.photo + '~' : '';
    return photo + toBase64Url(bytes) + (usePacked ? 'B' : 'A');
  }

  function decodeOld(encoded) {
    try { encoded = decodeURIComponent(encoded); } catch (_) {}
    const data = JSON.parse(new TextDecoder().decode(fromBase64(encoded.replace(/ /g, '+'))));
    const cfg = defaults(), text = (v) => (typeof v === 'string' || typeof v === 'number') && String(v);
    cfg.name = text(data.name) || cfg.name;
    cfg.date = text(data.date) || cfg.date;
    cfg.signoff = text(data.signoff) || undefined;
    if (Array.isArray(data.lines) && data.lines.length) cfg.lines = data.lines.map(String);
    return cfg;
  }

  // Returns the greeting inside a #hash, null if there is none, or { broken: true } if it cannot be read.
  function decode(hash) {
    hash = hash.replace(/^#/, '');
    try {
      const old = hash.match(/(?:^|&)data=([^&]+)/);
      if (old) return decodeOld(old[1]);
      const code = hash.split('&')[0];
      if (!code || code.includes('=') || code === 'gift') return null;
      const [, photo, payload, version] = code.match(/^(?:([\w-]+)~)?([\w-]+)([AB])$/);
      const bytes = fromBase64(payload), body = bytes.slice(0, -1);
      if (checksum(body) !== bytes[bytes.length - 1]) throw new Error('Link is damaged');
      const cfg = fromText(swapIndic(new TextDecoder().decode(version === 'B' ? inflate(body) : body)));
      cfg.photo = photo || '';
      return cfg;
    } catch (_) {
      return { broken: true };
    }
  }

  // ------------------------------------------------------------
  // Short links: the code is kept somewhere else, and the link carries only where to find it
  // ------------------------------------------------------------
  const SPARE = 'https://dpaste.com/';
  const REF = /^(?:s\.[0-9a-f]{16}|x\.[\w-]{22}\.\w{9,})/;
  let siteKeeps = true; // until the site says it has no such function

  const limit = (ms) => (AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined);
  async function threeTries(work) { // for a weak signal
    for (let n = 1; ; n++) {
      try { return await work(); } catch (error) {
        if (n === 3) throw error;
        await new Promise((ok) => setTimeout(ok, 1500));
      }
    }
  }

  async function keepOnSite(code, api) {
    const r = await fetch(api, { method: 'POST', body: code, signal: limit(15000) });
    const id = r.ok ? await r.text() : '';
    if (r.status === 404) siteKeeps = false;
    if (!/^[0-9a-f]{16}$/.test(id)) throw new Error(`The site answered ${r.status}`);
    return 's.' + id;
  }

  // Strangers run this one, so it only ever sees locked text. The key stays in the link.
  // Every greeting gets a new key, so a fixed starting value (iv) is safe.
  const LOCK = { name: 'AES-GCM', iv: new Uint8Array(12) };
  const lockKey = (raw, use) => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, [use]);

  async function keepOnSpare(code) {
    const key = crypto.getRandomValues(new Uint8Array(16));
    const locked = await crypto.subtle.encrypt(LOCK, await lockKey(key, 'encrypt'), new TextEncoder().encode(code));
    const content = toBase64Url(new Uint8Array(locked));
    const r = await fetch(SPARE + 'api/v2/', { method: 'POST', body: new URLSearchParams({ content, expiry_days: 365 }), signal: limit(20000) });
    const found = r.ok && (await r.text()).trim().match(/^https:\/\/dpaste\.com\/(\w{9,})$/);
    if (!found) throw new Error(`The spare store answered ${r.status}`);
    return `x.${toBase64Url(key)}.${found[1]}`;
  }

  // resolves to the short part of a link, or throws when nothing answers
  const save = (code, api) => threeTries(() => (siteKeeps ? keepOnSite(code, api).catch(() => keepOnSpare(code)) : keepOnSpare(code)));

  // resolves to the code, or to 'missing' (which reads as a broken link), or throws when nothing answers
  const load = (ref, api) => threeTries(async () => {
    const [kind, first, id] = ref.match(REF)[0].split('.');
    const r = await fetch(kind === 's' ? `${api}?id=${first}` : `${SPARE}${id}.txt`, { signal: limit(20000) });
    if (r.status === 404) return 'missing';
    if (!r.ok) throw new Error(`The store answered ${r.status}`);
    const text = (await r.text()).trim();
    if (kind === 's') return text;
    try {
      return new TextDecoder().decode(await crypto.subtle.decrypt(LOCK, await lockKey(fromBase64(first), 'decrypt'), fromBase64(text)));
    } catch (_) { return 'missing'; } // the key in the link is damaged
  });

  return { SCENES, FLOWERS, DEFAULTS, defaults, signoff, paragraphs, photoUrl, encode, decode, inflate, REF, save, load };
})();
