/*
 * The link maker: names, scenes, flower, letter, preview, share.
 * The link is rebuilt as you type, and a draft is kept in this browser only.
 */
(function () {
  'use strict';

  const LIVE = 'https://fanciful-griffin-c2dbf7.netlify.app/'; // used when this page is opened from a computer, not a website
  const DRAFT = 'new-year-2027-draft';
  const Link = window.GreetingLink, { Flowers } = window;
  const $ = (id) => document.getElementById(id);
  const SAMPLE = Link.DEFAULTS.lines.join('\n\n');

  const SWATCHES = [['r', 'Red', '#d3263f'], ['p', 'Pink', '#f573a6'], ['w', 'White', '#f7ecdb'], ['y', 'Yellow', '#f6bd2d'], ['v', 'Lavender', '#9d7cf2'],
    ['m', 'Mixed bouquet', 'conic-gradient(#d3263f 0 20%, #f573a6 0 40%, #f7ecdb 0 60%, #f6bd2d 0 80%, #9d7cf2 0)']];
  const TABS = { landing: ['Present', 1], bridge: ['Fireworks', 2], bouquet: ['Bouquet', 3], letter: ['Letter', 5] };
  const fresh = () => ({ name: '', sender: '', date: Link.DEFAULTS.date, letter: SAMPLE, scenes: Link.SCENES.slice(), landingFlower: 'f', bouquetFlower: 'f', separate: false, photo: '' });

  let state = fresh(), code = '', codeFor = null, tab = 'landing';
  const has = (scene) => state.scenes.includes(scene);

  // ------------------------------------------------------------
  // Draft
  // ------------------------------------------------------------
  function restore() {
    try {
      const saved = JSON.parse(localStorage.getItem(DRAFT));
      if (!saved) return false;
      for (const key of ['name', 'sender', 'date', 'letter']) if (typeof saved[key] === 'string') state[key] = saved[key];
      const scenes = Link.SCENES.filter((s) => Array.isArray(saved.scenes) && saved.scenes.includes(s));
      if (scenes.length) state.scenes = scenes;
      for (const key of ['landingFlower', 'bouquetFlower']) if (Link.FLOWERS[saved[key]]) state[key] = saved[key];
      state.separate = saved.separate === true;
      if (/^[\w-]+$/.test(saved.photo || '')) state.photo = saved.photo;
      return true;
    } catch (_) { return false; }
  }
  function keep() {
    try { localStorage.setItem(DRAFT, JSON.stringify(state)); } catch (_) { /* private window: no draft, everything else works */ }
  }

  // ------------------------------------------------------------
  // The greeting as one long code
  // ------------------------------------------------------------
  function config() {
    // with a single choice, whichever flower is on screen uses it
    const one = has('landing') ? state.landingFlower : state.bouquetFlower;
    const both = has('landing') && has('bouquet') && state.separate;
    return {
      name: state.name.trim() || 'Titli',
      sender: state.sender.trim(),
      date: state.date.trim() || Link.DEFAULTS.date,
      lines: Link.paragraphs(state.letter).length ? Link.paragraphs(state.letter) : Link.DEFAULTS.lines.slice(),
      scenes: state.scenes,
      photo: state.photo,
      landingFlower: one,
      bouquetFlower: both ? state.bouquetFlower : one
    };
  }

  let turn = 0;
  async function build() {
    const mine = ++turn, now = JSON.stringify(state), next = await Link.encode(config());
    if (mine !== turn) return; // something newer is on its way
    code = next;
    codeFor = now;
    showLink();
    showPreview();
  }

  // ------------------------------------------------------------
  // The short link: the greeting is kept on the site, and the link carries only its number.
  // Chat apps cut long links, so a long one is never handed out, not even when the site does not answer.
  // ------------------------------------------------------------
  const SHORT = 100;
  const NO_LINK = 'The short link could not be made. Check your internet, then try again. Your greeting is safe on this page.';
  const local = location.protocol === 'file:' || /^(localhost|127\.|\[::1\])/.test(location.hostname);
  const shareBase = local ? LIVE + 'g' : new URL('g', location.href).href;
  const playBase = new URL('greeting.html', location.href).href;
  const api = local ? LIVE + 'api/greeting' : new URL('api/greeting', location.href).href;
  const ids = new Map(), asking = new Map(), failed = new Set(); // all by long code
  let shortTimer = null;

  // the link to send, or '' while there is none
  function shareUrl() {
    const own = `${shareBase}#${code}`;
    if (own.length < SHORT) return own; // names and the sample letter fit in the link itself
    return ids.has(code) ? `${shareBase}#s.${ids.get(code)}` : '';
  }

  async function store(long) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const r = await fetch(api, { method: 'POST', body: long, signal: AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined });
        const id = r.ok ? await r.text() : '';
        if (/^[0-9a-f]{16}$/.test(id)) return id;
      } catch (_) { /* weak signal */ }
      if (attempt < 3) await new Promise((ok) => setTimeout(ok, 1500));
    }
    return '';
  }

  function shorten(long) {
    if (!asking.has(long)) {
      failed.delete(long);
      asking.set(long, store(long).then((id) => {
        if (id) ids.set(long, id); else failed.add(long);
        asking.delete(long);
        if (long === code) showLink();
      }));
      showLink();
    }
    return asking.get(long);
  }

  function showLink() {
    const name = !!state.name.trim(), ready = !problem(), url = ready ? shareUrl() : '';
    const stuck = ready && !url && failed.has(code);
    clearTimeout(shortTimer);
    if (ready && !url && !stuck && !asking.has(code)) shortTimer = setTimeout(shorten, 900, code); // wait until the typing stops
    $('linkOut').value = url;
    $('linkOut').placeholder = stuck ? 'No link yet' : ready ? 'Making your short link\u2026' : name ? 'Your link appears here' : 'Add a name and your link appears here';
    $('link-info').textContent = url ? `${url.length} characters, short enough for any chat app.` : stuck ? NO_LINK : '';
    $('retryLink').hidden = !stuck;
    if (url) $('playAll').href = url; else $('playAll').removeAttribute('href');
  }

  // true once there is a link that matches the page; otherwise it has told the visitor why not
  async function linkReady() {
    if (explain()) return false;
    if (codeFor !== JSON.stringify(state)) await build();
    if (!shareUrl()) {
      $('shareNote').textContent = 'Making your short link\u2026';
      await shorten(code);
    }
    $('shareNote').textContent = shareUrl() ? '' : NO_LINK;
    return !!shareUrl();
  }

  $('retryLink').addEventListener('click', () => shorten(code));
  window.addEventListener('online', () => { if (failed.has(code)) shorten(code); });

  // ------------------------------------------------------------
  // Checks, in plain words
  // ------------------------------------------------------------
  function problem() {
    if (!state.name.trim()) return ['recipient', 'recipient-error', 'Add a name, so the night knows who it is for.'];
    if (has('letter') && !Link.paragraphs(state.letter).length) return ['letter', 'letter-error', 'Write a line or two, use the sample letter, or switch the letter off.'];
    return null;
  }
  function clearError(field, box) { $(box).textContent = ''; $(field).removeAttribute('aria-invalid'); }
  function explain() {
    const p = problem();
    if (!p) return false;
    $(p[1]).textContent = p[2];
    $(p[0]).setAttribute('aria-invalid', 'true');
    $(p[0]).focus();
    return true;
  }

  // ------------------------------------------------------------
  // Preview: the real greeting in a small phone, told what to show through its address.
  // That address is long, but it never leaves this page.
  // ------------------------------------------------------------
  let shown = '';
  function showPreview() {
    if (!has(tab)) tab = state.scenes[0];
    const hash = `#${code}&at=${TABS[tab][1]}`;
    if (hash === shown) return;
    const frame = $('frame');
    if (!shown) frame.src = playBase + hash;
    else {
      let page = playBase;
      try { page = frame.contentWindow.location.href.split('#')[0]; } catch (_) {}
      if (!/^(http|file)/.test(page)) page = playBase;
      frame.contentWindow.location.replace(page + hash);
    }
    shown = hash;
  }
  function look(scene) { if (has(scene) && tab !== scene) { tab = scene; drawTabs(); showPreview(); } }

  function drawTabs() {
    if (!has(tab)) tab = state.scenes[0];
    $('tabs').replaceChildren(...state.scenes.map((scene) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = TABS[scene][0];
      b.setAttribute('aria-pressed', scene === tab);
      b.addEventListener('click', () => {
        tab = scene;
        for (const other of $('tabs').children) other.setAttribute('aria-pressed', other === b);
        showPreview();
      });
      return b;
    }));
  }

  // plays the link that will be sent, so what you see is what they get
  $('playAll').addEventListener('click', async (e) => {
    if ($('playAll').href) return;
    e.preventDefault();
    if (await linkReady()) $('shareNote').textContent = 'Your link is ready. Tap \u201cPlay it from the start\u201d again.';
  });

  // ------------------------------------------------------------
  // Flower cards
  // ------------------------------------------------------------
  const el = (tag, className, text) => Object.assign(document.createElement(tag), { className: className || '', textContent: text || '' });

  function buildPicker(which) {
    const box = $('pick-' + which), key = which + 'Flower';
    const cards = el('div', 'cards'), swatches = el('div', 'swatches'), name = el('b', 'swatch-name');
    const radio = (group, value, label) => {
      const input = el('input');
      Object.assign(input, { type: 'radio', name: group, value });
      if (label) input.setAttribute('aria-label', label);
      return input;
    };
    let rose = 'r';
    for (const [first, kind] of [['f', 'sunflower'], ['r', 'rose'], ['t', 'tulip'], ['l', 'lotus']]) {
      const card = el('label', 'card'), canvas = el('canvas'), input = radio('kind-' + which, first);
      canvas.dataset.kind = kind;
      input.addEventListener('change', () => choose(kind === 'rose' ? rose : first));
      card.append(canvas, input, el('span', 'card-name', Flowers.INFO[kind].name));
      cards.append(card);
    }
    swatches.append(el('span', '', 'Colour'));
    for (const [value, label, colour] of SWATCHES) {
      const s = el('label', 'swatch'), input = radio('colour-' + which, value, label), dot = el('i');
      dot.style.setProperty('--c', colour);
      s.title = label;
      input.addEventListener('change', () => choose(value));
      s.append(input, dot);
      swatches.append(s);
    }
    swatches.append(name);
    box.append(el('legend'), cards, swatches);

    function choose(value) {
      state[key] = value;
      // one choice for both, unless they are picked separately or only one is on screen
      if (!state.separate) state.landingFlower = state.bouquetFlower = value;
      changed();
      look(which === 'landing' && has('landing') ? 'landing' : 'bouquet');
    }
    return function paint(title) {
      const value = state[key], [kind, colour] = Link.FLOWERS[value], isRose = kind === 'rose';
      if (isRose) rose = value;
      box.querySelector('legend').textContent = title;
      swatches.hidden = !isRose;
      for (const input of cards.querySelectorAll('input')) input.checked = Link.FLOWERS[input.value][0] === kind;
      for (const input of swatches.querySelectorAll('input')) input.checked = input.value === value;
      name.textContent = isRose ? SWATCHES.find(([v]) => v === value)[1] : '';
      for (const canvas of cards.querySelectorAll('canvas')) {
        const tint = canvas.dataset.kind === 'rose' ? Link.FLOWERS[rose][1] : '', size = canvas.clientWidth;
        const now = tint + size;
        if (!size || canvas.dataset.painted === now) continue;
        canvas.dataset.painted = now;
        Flowers.portrait(canvas, canvas.dataset.kind, tint, size);
      }
    };
  }
  const paintLanding = buildPicker('landing'), paintBouquet = buildPicker('bouquet');

  // the scene cards show the flower that was really chosen
  let introCard = null, bouquetCard = null, painted = '';
  function paintScenes(cfg) {
    const now = cfg.landingFlower + cfg.bouquetFlower + $('card-landing').clientWidth;
    if (now === painted) return;
    painted = now;
    introCard = introCard || window.createIntro($('card-landing'));
    bouquetCard = bouquetCard || window.createBouquet($('card-bouquet'), {});
    introCard.setFlower(...Link.FLOWERS[cfg.landingFlower]);
    introCard.still();
    bouquetCard.setFlower(...Link.FLOWERS[cfg.bouquetFlower]);
    bouquetCard.still();
  }

  // ------------------------------------------------------------
  // The photo: cropped, turned grey and squeezed until it travels quickly on a slow phone
  // ------------------------------------------------------------
  const MOST = 24000; // characters, about 18 KB. The site accepts 60000 for the whole greeting.
  let source = null, zoom = 1, focusX = 0.5, focusY = 0.35, packTimer = null;

  // the part of the picture that is kept, always 4 wide by 5 tall
  function paintCrop(canvas) {
    const g = canvas.getContext('2d');
    const h = Math.min(source.height, source.width * 1.25) / zoom, w = h * 0.8;
    g.imageSmoothingQuality = 'high';
    g.drawImage(source, (source.width - w) * focusX, (source.height - h) * focusY, w, h, 0, 0, canvas.width, canvas.height);
    const data = g.getImageData(0, 0, canvas.width, canvas.height), d = data.data;
    for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    g.putImageData(data, 0, 0);
  }

  // browsers tuck a colour profile into the file, which a grey photo can do without
  function slim(base64) {
    const s = atob(base64);
    if (s.startsWith('RIFF')) { // WebP: keep only the picture itself
      for (let at = 12; at + 8 <= s.length;) {
        let size = 0;
        for (let i = 3; i >= 0; i--) size = size * 256 + s.charCodeAt(at + 4 + i);
        const chunk = s.slice(at, at + 8 + size + (size & 1));
        if (chunk.startsWith('VP8 ')) {
          const n = chunk.length + 4;
          return btoa('RIFF' + String.fromCharCode(n & 255, (n >> 8) & 255, (n >> 16) & 255, n >>> 24) + 'WEBP' + chunk);
        }
        at += chunk.length;
      }
      return base64;
    }
    let out = s.slice(0, 2), at = 2; // JPEG: drop the profile and camera notes
    while (at + 4 <= s.length && s.charCodeAt(at) === 255 && s.charCodeAt(at + 1) !== 0xda) {
      const marker = s.charCodeAt(at + 1), size = 2 + s.charCodeAt(at + 2) * 256 + s.charCodeAt(at + 3);
      if (marker !== 0xe1 && marker !== 0xe2) out += s.slice(at, at + size);
      at += size;
    }
    return btoa(out + s.slice(at));
  }

  function pack() {
    const canvas = document.createElement('canvas');
    let out = '';
    for (const [width, quality] of [[480, 0.7], [480, 0.5], [400, 0.5], [320, 0.5], [240, 0.45], [160, 0.38], [96, 0.3]]) {
      canvas.width = width;
      canvas.height = width * 1.25;
      paintCrop(canvas);
      let url = canvas.toDataURL('image/webp', quality);
      if (!url.startsWith('data:image/webp')) url = canvas.toDataURL('image/jpeg', quality); // iPhones
      out = slim(url.split(',')[1]).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      if (out.length <= MOST) break;
    }
    state.photo = out;
    changed();
  }

  function reframe() {
    paintCrop($('photoThumb'));
    clearTimeout(packTimer);
    packTimer = setTimeout(pack, 250);
  }

  function drawPhoto() {
    const has_ = !!state.photo;
    $('photoThumb').hidden = !has_;
    $('photoRemove').hidden = !has_;
    $('zoomRow').hidden = !(has_ && source);
    $('photoPickText').textContent = has_ ? 'Change photo' : 'Choose a photo';
  }

  // after a reload only the small copy is left, so show that
  function showSavedPhoto() {
    if (!state.photo) return;
    const image = new Image();
    image.onload = () => $('photoThumb').getContext('2d').drawImage(image, 0, 0, 200, 250);
    image.src = Link.photoUrl(state.photo);
  }

  function forgetPhoto() {
    clearTimeout(packTimer);
    source = null;
    state.photo = '';
    $('photo').value = '';
  }

  $('photo').addEventListener('change', () => {
    const file = $('photo').files[0];
    if (!file) return;
    $('photo-error').textContent = '';
    const url = URL.createObjectURL(file), image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      source = image;
      zoom = 1; focusX = 0.5; focusY = 0.35;
      $('photoZoom').value = 1;
      paintCrop($('photoThumb'));
      pack();
      look('letter');
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      $('photo-error').textContent = 'This file could not be opened. Try a JPG or PNG, or a screenshot of the photo.';
    };
    image.src = url;
  });
  $('photoZoom').addEventListener('input', () => { if (source) { zoom = +$('photoZoom').value; reframe(); } });
  $('photoRemove').addEventListener('click', () => { forgetPhoto(); changed(); });

  let dragAt = null;
  $('photoThumb').addEventListener('pointerdown', (e) => {
    if (!source) return;
    dragAt = [e.clientX, e.clientY];
    $('photoThumb').setPointerCapture(e.pointerId);
  });
  $('photoThumb').addEventListener('pointermove', (e) => {
    if (!dragAt) return;
    const box = $('photoThumb').getBoundingClientRect();
    const h = Math.min(source.height, source.width * 1.25) / zoom, w = h * 0.8;
    const move = (focus, by, shown, kept, whole) => (whole - kept > 1 ? Math.min(1, Math.max(0, focus - (by / shown) * kept / (whole - kept))) : focus);
    focusX = move(focusX, e.clientX - dragAt[0], box.width, w, source.width);
    focusY = move(focusY, e.clientY - dragAt[1], box.height, h, source.height);
    dragAt = [e.clientX, e.clientY];
    reframe();
  });
  for (const type of ['pointerup', 'pointercancel']) $('photoThumb').addEventListener(type, () => { dragAt = null; });

  // ------------------------------------------------------------
  // Page
  // ------------------------------------------------------------
  function draw() {
    const landing = has('landing'), flowers = has('bouquet'), both = landing && flowers;
    $('step-flower').hidden = !landing && !flowers;
    $('step-letter').hidden = !has('letter');
    $('separateRow').hidden = !both;
    $('pick-landing').hidden = !landing;
    $('pick-bouquet').hidden = !(flowers && (!landing || state.separate));
    paintLanding(both && !state.separate ? 'For the present and the bouquet' : 'For the present');
    paintBouquet('For the bouquet');
    paintScenes(config());

    const parts = Link.paragraphs(state.letter).length, n = [...state.letter.trim()].length;
    $('letter-count').textContent = `${n.toLocaleString('en')} character${n === 1 ? '' : 's'}, ${parts} paragraph${parts === 1 ? '' : 's'}`;
    $('useSample').hidden = state.letter === SAMPLE;
    drawPhoto();
    for (const box of document.querySelectorAll('[name="scene"]')) box.checked = has(box.value);
    drawTabs();
  }

  let timer = null;
  function changed() {
    $('shareNote').textContent = ''; // about the previous version
    keep();
    draw();
    clearTimeout(timer);
    timer = setTimeout(build, 250);
  }

  function fill() {
    $('recipient').value = state.name;
    $('sender').value = state.sender;
    $('date').value = state.date;
    $('letter').value = state.letter;
    $('separate').checked = state.separate;
    draw();
  }

  for (const [id, key, box] of [['recipient', 'name', 'recipient-error'], ['sender', 'sender'], ['date', 'date'], ['letter', 'letter', 'letter-error']]) {
    $(id).addEventListener('input', () => {
      state[key] = $(id).value;
      if (box) clearError(id, box);
      changed();
    });
  }
  $('letter').addEventListener('focus', () => look('letter'));
  $('recipient').addEventListener('blur', () => { if (!state.name.trim() && state.sender.trim()) { $('recipient-error').textContent = 'Add a name, so the night knows who it is for.'; } });

  for (const box of document.querySelectorAll('[name="scene"]')) {
    box.addEventListener('change', () => {
      if (!box.checked && state.scenes.length === 1) {
        box.checked = true;
        $('scene-error').textContent = 'Keep at least one scene on. Switch another on first.';
        return;
      }
      $('scene-error').textContent = '';
      state.scenes = Link.SCENES.filter((s) => (s === box.value ? box.checked : has(s)));
      changed();
      if (box.checked) look(box.value);
    });
  }
  $('separate').addEventListener('change', () => {
    state.separate = $('separate').checked;
    if (!state.separate) state.bouquetFlower = state.landingFlower;
    changed();
  });
  $('useSample').addEventListener('click', () => { state.letter = $('letter').value = SAMPLE; clearError('letter', 'letter-error'); changed(); });

  // two taps, so a letter is never lost by accident
  $('startOver').addEventListener('click', () => {
    const b = $('startOver');
    if (!b.dataset.sure) {
      b.dataset.sure = '1';
      b.textContent = 'Tap again to clear everything';
      setTimeout(() => { delete b.dataset.sure; b.textContent = 'Start over'; }, 4000);
      return;
    }
    state = fresh();
    forgetPhoto();
    try { localStorage.removeItem(DRAFT); } catch (_) {}
    $('draftNote').hidden = true;
    fill();
    build();
  });

  // ------------------------------------------------------------
  // Copy and share
  // ------------------------------------------------------------
  function say(button, text, note) {
    const was = button.dataset.label || (button.dataset.label = button.textContent);
    button.textContent = text;
    $('shareNote').textContent = note || '';
    clearTimeout(button.timer);
    button.timer = setTimeout(() => { button.textContent = was; }, 2200);
  }
  async function copy() {
    try { await navigator.clipboard.writeText(shareUrl()); return true; } catch (_) {
      $('linkOut').focus();
      $('linkOut').select();
      return document.execCommand('copy');
    }
  }
  $('copyBtn').addEventListener('click', async () => {
    if (!await linkReady()) return;
    if (await copy()) say($('copyBtn'), 'Copied', `Send it to ${state.name.trim()} whenever you like.`);
    else say($('copyBtn'), 'Copy link', 'Your browser blocked copying. The link is selected, so press and hold to copy it.');
  });
  $('shareBtn').addEventListener('click', async () => {
    if (!await linkReady()) return;
    if (navigator.share) {
      try { await navigator.share({ title: 'Happy New Year 2027', text: `${state.name.trim()}, someone made you a little night.`, url: shareUrl() }); $('shareNote').textContent = 'Sent on its way.'; } catch (e) {
        if (e.name !== 'AbortError') { await copy(); say($('shareBtn'), 'Copied', 'Sharing did not open, so the link was copied for you.'); }
      }
    } else if (await copy()) say($('shareBtn'), 'Copied', 'This browser has no share menu, so the link was copied for you.');
  });
  $('linkOut').addEventListener('focus', () => $('linkOut').select());
  $('form').addEventListener('submit', (e) => e.preventDefault());

  let resizeTimer = null;
  window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(draw, 200); });

  $('draftNote').hidden = !restore();
  fill();
  showSavedPhoto();
  build();
})();
