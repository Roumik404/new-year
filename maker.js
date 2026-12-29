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
  const fresh = () => ({ name: '', sender: '', date: Link.DEFAULTS.date, letter: SAMPLE, scenes: Link.SCENES.slice(), landingFlower: 'f', bouquetFlower: 'f', separate: false });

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
      return true;
    } catch (_) { return false; }
  }
  function keep() {
    try { localStorage.setItem(DRAFT, JSON.stringify(state)); } catch (_) { /* private window: no draft, everything else works */ }
  }

  // ------------------------------------------------------------
  // The link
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
      landingFlower: one,
      bouquetFlower: both ? state.bouquetFlower : one
    };
  }

  const local = location.protocol === 'file:' || /^(localhost|127\.|\[::1\])/.test(location.hostname);
  const shareBase = local ? LIVE + 'g' : new URL('g', location.href).href;
  const playBase = new URL('greeting.html', location.href).href;
  const shareUrl = () => `${shareBase}#${code}`;

  let turn = 0;
  async function build() {
    const mine = ++turn, cfg = config(), next = await Link.encode(cfg);
    if (mine !== turn) return; // something newer is on its way
    code = next;
    codeFor = JSON.stringify(state);
    showLink();
    showPreview();
  }
  // make sure the link matches the page before it leaves
  const settled = async () => { if (codeFor !== JSON.stringify(state)) await build(); };

  function showLink() {
    const ready = !problem();
    $('linkOut').value = ready ? shareUrl() : '';
    $('linkOut').placeholder = state.name.trim() ? 'Your link appears here' : 'Add a name and your link appears here';
    const n = shareUrl().length;
    $('link-info').textContent = !ready ? '' : n > 2000
      ? `${n.toLocaleString('en')} characters. WhatsApp, Telegram and email carry this well, but some other apps cut very long links.`
      : `${n} characters long. Your whole letter is inside it.`;
    $('playAll').href = `${playBase}#${code}`;
  }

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
  // Preview: the real greeting in a small phone, told what to show through its address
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
    for (const box of document.querySelectorAll('[name="scene"]')) box.checked = has(box.value);
    drawTabs();
  }

  let timer = null;
  function changed() {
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
    try { localStorage.removeItem(DRAFT); } catch (_) {}
    $('draftNote').hidden = true;
    fill();
    build();
  });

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
    if (explain()) return;
    await settled();
    if (await copy()) say($('copyBtn'), 'Copied', `Send it to ${state.name.trim()} whenever you like.`);
    else say($('copyBtn'), 'Copy link', 'Your browser blocked copying. The link is selected, so press and hold to copy it.');
  });
  $('shareBtn').addEventListener('click', async () => {
    if (explain()) return;
    await settled();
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
  build();
})();
