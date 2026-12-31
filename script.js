/*
 * The director: reads the link, then plays the chosen scenes in order.
 *   landing (the present) -> bridge (flight, Howrah Bridge, fireworks) -> bouquet -> letter
 */
(function () {
  'use strict';

  // ============================================================
  // EDITABLE WORDS (the default letter lives in link.js, flower captions in flowers.js)
  // ============================================================
  const WORDS = {
    opening: 'One night on the Hooghly',            // as the flight begins
    ending: 'and one more thing, just for you',     // before the gift
    finished: 'Happy New Year',                     // when nothing comes after the fireworks
    flowerGift: 'A little gift for you',
    letterGift: 'A letter for you',
    invite: 'A little night, made for',
    fetching: 'Your night is on its way\u2026',
    unreachable: 'Your night could not reach you. Check your internet, then try again.',
    broken: 'This link was cut short on its way to you. Please ask for it again. Until then, here is a little night.'
  };
  const $ = (id) => document.getElementById(id);
  const { reduced, speed, measure } = window.Lights;
  const Link = window.GreetingLink;
  const body = document.body;
  const FADE = 1300; // how long a scene keeps moving while it fades out

  let cfg = null, order = [], preview = 0;
  let scene = null, dissolving = false, giftReady = false;

  // ============================================================
  // SOUND
  // ============================================================
  const audio = window.createAudio();
  const letter = window.createLetter();
  const SOUNDS = {
    landing: ['music-landing', 'present'],
    bridge: ['wind', 'river', 'music-bridge', 'lamp', 'lantern', 'whistle', 'boom-small', 'boom-big', 'tick', 'chime'],
    bouquet: ['music-bouquet', 'chime', 'dissolve'],
    letter: ['music-letter', 'envelope', 'paper', 'lantern', 'chime']
  };

  function setMuted(value) {
    audio.setMuted(value);
    $('soundBtn').classList.toggle('muted', value);
    $('soundBtn').setAttribute('aria-label', value ? 'Turn sound on' : 'Turn sound off');
  }

  // Browsers only allow sound after a tap, and phones may pause it again, so every tap asks.
  document.addEventListener('click', () => audio.unlock(), true);
  document.addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (button && button !== $('launchBtn') && button !== $('envelopeBtn')) audio.play('button', { vol: 0.3 });
  });

  // ============================================================
  // THE PICTURES
  // ============================================================
  const intro = window.createIntro($('introCanvas'));

  const bouquet = window.createBouquet($('bouquetCanvas'), {
    onCaption(index) {
      const el = $('bouquetCaption'), flower = flowerOf(cfg.bouquetFlower);
      el.classList.remove('show');
      void el.offsetWidth;
      el.textContent = window.Flowers.captions(...flower)[index] || '';
      el.classList.add('show');
    },
    onDone() { if (after('bouquet')) $('nextBtn').classList.add('visible'); }
  });

  let captionTimer = null;
  function skyCaption(text) {
    const el = $('skyCaption');
    clearTimeout(captionTimer);
    el.classList.remove('show');
    if (!text) return;
    void el.offsetWidth;
    el.textContent = text;
    el.classList.add('show');
    captionTimer = setTimeout(() => el.classList.remove('show'), 4200);
  }

  let bridge = null; // built only when the bridge is part of the show
  const bridgeHooks = {
    sound: (key, how) => { if (scene === 'bridge') audio.play(key, how); }, // stay quiet while fading out
    river: (on) => audio.loop('river', on ? 0.4 : 0, 3),
    speak: (text) => { $('srGreeting').textContent = text; },
    hint: (on) => $('tapHint').classList.toggle('visible', on),
    opening: () => skyCaption(WORDS.opening),
    flying: (on) => { $('launchBtn').disabled = on; },
    calm() {
      giftReady = true;
      const next = after('bridge');
      skyCaption(next ? WORDS.ending : cfg.name ? `${WORDS.finished}, ${cfg.name}` : WORDS.finished);
      if (next) $('giftPrompt').classList.add('visible');
      else $('tapHint').classList.add('visible');
    }
  };

  const LAYER = { gate: 'intro', landing: 'intro', bridge: 'bridge', bouquet: 'night', letter: 'night', finale: 'night' };
  const seen = { intro: -1e9, bridge: -1e9, night: -1e9 };
  let last = 0;

  function animate(now) {
    const real = last ? (now - last) / 1000 : 0.016, dt = Math.max(0.001, Math.min(0.1, real));
    last = now;
    measure(real);
    if (scene) seen[LAYER[scene]] = now;
    // only what is on screen, or still fading out, is drawn
    const drawn = (layer) => now - seen[layer] < FADE;
    if (drawn('intro')) intro.frame(dt);
    if (bridge && drawn('bridge')) bridge.frame(dt);
    if (drawn('night')) bouquet.frame(dt);
    requestAnimationFrame(animate);
  }

  // the greeting and the countdown are painted from these fonts, so fetch them before they are needed
  function loadFonts() {
    if (!bridge || !document.fonts) return;
    Promise.all(['40px Lobster', 'italic 900 40px "Playfair Display"', 'italic 600 40px "Cormorant Garamond"'].map((f) => document.fonts.load(f)))
      .then(() => bridge.refont(), () => {});
  }
  $('fonts').addEventListener('load', loadFonts);

  function resize() {
    const w = window.innerWidth, h = Math.round($('tallest').getBoundingClientRect().height) || window.innerHeight;
    if (bridge) bridge.resize(w, h);
    intro.resize();
    bouquet.resize();
  }
  let resizeTimer = null;
  window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(resize, 120); });

  // ============================================================
  // SCENE ORDER
  // ============================================================
  const after = (name) => order[order.indexOf(name) + 1];
  const before = (name) => order[order.indexOf(name) - 1];
  const flowerOf = (code) => Link.FLOWERS[code];

  const finale = window.createFinale($('finaleCanvas'));

  const enter = {
    finale() { bouquet.clear(); },
    gate() { intro.show(false); },
    landing() {
      $('landing').classList.remove('opening', 'opened');
      intro.show(true);
    },
    bridge(back) {
      if (back && bridge.finished) { // coming back from the gift: the river is as we left it
        audio.loop('river', 0.4, 3);
        if (giftReady) $('giftPrompt').classList.add('visible');
        return;
      }
      giftReady = false;
      $('giftPrompt').classList.remove('visible');
      skyCaption('');
      bridge.start(preview === 2);
    },
    bouquet(back) {
      $('bouquetStage').classList.remove('leaving');
      $('nextBtn').classList.remove('visible');
      $('bouquetCaption').classList.remove('show');
      if (back || preview) {
        bouquet.gather();
        if (after('bouquet')) $('nextBtn').classList.add('visible');
      } else {
        bouquet.start();
        audio.play('chime', { vol: 0.5 });
      }
    },
    letter() {
      bouquet.clear();
      $('letterTease').hidden = !before('letter');
      $('letterStage').classList.remove('open');
    }
  };

  function go(name, back) {
    const replay = scene === name;
    // whatever was happening stops here, so no timer or half-finished dissolve can leak into the next scene
    intro.cancel();
    bouquet.cancel();
    dissolving = false;
    closeLetter(true);
    audio.hush(0.7);
    if (scene === 'bridge' && !replay) { bridge.leave(); skyCaption(''); }
    if (name !== 'bridge') { audio.loop('river', 0); $('giftPrompt').classList.remove('visible'); }

    if (name !== 'finale') finale.stop();
    scene = name;
    enter[name](back);
    body.dataset.scene = name;
    if (name === 'letter') letter.start(); else letter.stop();
    audio.music(name === 'gate' ? null : name === 'finale' ? 'letter' : name); // the ending keeps the letter's music

    $('controls').classList.toggle('visible', name !== 'gate' && !(name === 'landing' && !before(name) && after(name)));
    $('backBtn').hidden = !before(name);
    $('launchBtn').hidden = name !== 'bridge';
    $('replayBtn').hidden = name === 'finale'; // the ending has its own buttons
    // the letter closes the show, so its replay starts the whole night again
    const again = name === 'letter' && before(name) ? 'Play it all again' : 'Replay';
    $('replayBtn').title = again;
    $('replayBtn').setAttribute('aria-label', again);
  }

  function openPresent() {
    if (scene !== 'landing' || $('landing').classList.contains('opening')) return;
    $('landing').classList.add('opening');
    audio.play('present', { vol: 0.75 });
    const next = after('landing');
    if (next === 'bridge') resize(); // a slow phone is known by now, so the river is built to suit it
    intro.open(!next, () => {
      if (next) go(next);
      else $('landing').classList.add('opened');
    });
  }

  function next() {
    if (dissolving || scene !== 'bouquet' || !after('bouquet')) return;
    dissolving = true;
    $('bouquetStage').classList.add('leaving');
    audio.play('dissolve', { vol: 0.55 });
    bouquet.dissolve(() => go(after('bouquet')));
  }

  // ============================================================
  // THE LETTER (the envelope and the writing live in letter.js)
  // ============================================================
  function openLetter() {
    if (scene !== 'letter' || $('letterStage').classList.contains('open')) return;
    $('letterStage').classList.add('open');
    audio.play('envelope', { vol: 0.6 });
    letter.open(() => {
      audio.play('paper', { vol: 0.55 });
      showLetter(false);
    });
  }

  function showLetter(atOnce) {
    $('letterOverlay').classList.add('open');
    for (const el of document.querySelectorAll('.stage, .controls')) el.inert = true;
    if (!preview) $('letterScroll').focus({ preventScroll: true });
    letter.show(atOnce);
  }

  function closeLetter(silent) {
    letter.close();
    const wasOpen = $('letterOverlay').classList.contains('open');
    $('letterOverlay').classList.remove('open');
    $('letterStage').classList.remove('open');
    for (const el of document.querySelectorAll('.stage, .controls')) el.inert = false;
    if (wasOpen && !silent) {
      audio.play('paper', { vol: 0.35, rate: 1.15 });
      $('envelopeBtn').focus({ preventScroll: true });
    }
  }

  // closing the letter ends the night: its words become the lantern
  function endNight() {
    const box = (el) => el.getBoundingClientRect();
    const from = box(document.querySelector('.letter-card')), view = box($('letterScroll'));
    const rects = [...$('letterScroll').querySelectorAll('.inked')].map(box)
      .filter((r) => r.width && r.top >= view.top && r.bottom <= view.bottom);
    const photo = $('letterPhoto').hidden ? null : $('letterPhoto');
    go('finale');
    $('finaleNames').textContent = [cfg.name && `for ${cfg.name}`, cfg.sender && `from ${cfg.sender}`].filter(Boolean).join(', ');
    $('makeLink').hidden = !!preview;
    finale.start({ photo, flower: flowerOf(cfg.bouquetFlower), rects, from });
    audio.play('lantern', { vol: 0.5 });
    audio.play('chime', { vol: 0.35 });
  }

  function reread() {
    go('letter');
    $('letterStage').classList.add('open');
    showLetter(true);
  }

  // ============================================================
  // BUTTONS
  // ============================================================
  $('gateBtn').addEventListener('click', () => gateAction && gateAction());
  $('startBtn').addEventListener('click', openPresent);
  $('introCanvas').addEventListener('click', () => (scene === 'gate' ? gateAction && gateAction() : openPresent()));
  $('giftPrompt').addEventListener('click', () => go(after('bridge')));
  $('nextBtn').addEventListener('click', next);
  $('backBtn').addEventListener('click', () => go(before(scene), true));
  $('replayBtn').addEventListener('click', () => go(scene === 'letter' ? order[0] : scene));
  $('launchBtn').addEventListener('click', () => bridge.launch());
  $('canvas').addEventListener('click', (e) => { if (scene === 'bridge') bridge.launch(e.clientX, e.clientY); });
  $('soundBtn').addEventListener('click', () => setMuted(!audio.muted));
  $('envelopeBtn').addEventListener('click', openLetter);
  $('closeLetterBtn').addEventListener('click', endNight);
  $('rereadBtn').addEventListener('click', reread);
  $('againBtn').addEventListener('click', () => go(order[0]));
  $('letterOverlay').addEventListener('click', (e) => { if (e.target === $('letterOverlay')) endNight(); });
  document.addEventListener('keydown', (e) => {
    if (!$('letterOverlay').classList.contains('open')) return;
    if (e.key === 'Escape') endNight();
    if (e.key === 'Tab') { // stay inside the open letter
      e.preventDefault();
      (document.activeElement === $('closeLetterBtn') ? $('letterScroll') : $('closeLetterBtn')).focus();
    }
  });

  // ============================================================
  // THE GATE: an invitation, a short wait, or a problem with a way out
  // ============================================================
  let gateAction = null;
  function setGate(line, name, button, action) {
    $('gateLine').textContent = line;
    $('gateName').textContent = name;
    $('gateName').hidden = !name;
    $('gateBtn').textContent = button;
    $('gateBtn').hidden = !button;
    $('gateHint').hidden = action !== start;
    gateAction = action;
  }
  const start = () => go(first);

  // A short link holds only a number, so fetch the greeting that belongs to it.
  // An unknown number reads as a broken link. No answer at all throws, so the visitor can try again.
  async function fetchGreeting(id) {
    for (let attempt = 1; ; attempt++) {
      try {
        const r = await fetch(`/api/greeting?id=${id}`, { signal: AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined });
        if (r.ok) return await r.text();
        if (r.status === 404) return 'missing';
        throw new Error(`The site answered ${r.status}`);
      } catch (error) {
        if (attempt === 3) throw error;
        await new Promise((ok) => setTimeout(ok, 1500));
      }
    }
  }

  // ============================================================
  // BEGIN. Runs again if the link in the address bar changes (the form preview works this way).
  // ============================================================
  let first = 'landing', painted = '', turn = 0;

  async function begin() {
    const mine = ++turn, hash = location.hash.slice(1), short = hash.match(/^s\.([0-9a-f]{16})/);
    let code = hash;
    if (short) {
      setGate(WORDS.fetching, '', '', null);
      go('gate');
      try { code = await fetchGreeting(short[1]); } catch (_) { code = null; }
      if (mine !== turn) return; // another link was opened meanwhile
      if (code === null) { setGate(WORDS.unreachable, '', 'Try again', begin); return; }
    }
    const read = Link.decode(code), broken = read && read.broken;
    cfg = read && !broken ? read : Link.defaults();
    if (cfg.signoff === undefined) cfg.signoff = Link.signoff(cfg.sender);
    order = cfg.scenes.filter((s) => !(broken && s === 'letter')); // never show a letter nobody wrote
    body.classList.toggle('preview', /&at=/.test(hash));
    preview = +(hash.match(/&at=([1-5])/) || [])[1] || 0;
    first = hash === 'gift' ? 'bouquet' : order[0];

    // the flowers are the slow part, so repaint them only when they change
    const look = cfg.landingFlower + cfg.bouquetFlower;
    if (look !== painted) {
      painted = look;
      intro.setFlower(...flowerOf(cfg.landingFlower));
      bouquet.setFlower(...flowerOf(cfg.bouquetFlower));
      window.Flowers.portrait($('giftIcon'), ...flowerOf(cfg.bouquetFlower), 66);
    }
    if (order.includes('bridge') && !bridge) {
      bridge = window.createBridge($('canvas'), bridgeHooks);
      loadFonts();
    }
    resize();

    const toLetter = after('bridge') === 'letter';
    $('giftIcon').hidden = toLetter;
    $('letterIcon').toggleAttribute('hidden', !toLetter);
    $('giftLabel').textContent = toLetter ? WORDS.letterGift : WORDS.flowerGift;
    $('nextBtn').hidden = !after('bouquet');
    $('introEyebrow').textContent = cfg.name ? 'A little night, made for' : 'A little night, just for you';
    $('introName').textContent = cfg.name;
    $('introName').hidden = !cfg.name;
    $('introFrom').textContent = cfg.signoff;
    letter.write(cfg);
    body.classList.toggle('weak', speed.weak);

    if (preview) {
      setMuted(true);
      go(Link.SCENES[Math.min(preview, 4) - 1]);
      if (preview === 5) { $('letterStage').classList.add('open'); showLetter(true); }
      return;
    }
    audio.preload(['button', ...order.flatMap((s) => SOUNDS[s])]);
    if (first === 'landing' && !broken) { go('landing'); return; }
    setGate(broken ? WORDS.broken : WORDS.invite, broken ? '' : cfg.name, 'Tap to begin', start);
    go('gate');
  }

  window.addEventListener('hashchange', begin);
  begin();
  setInterval(() => body.classList.toggle('weak', speed.weak), 2000);
  requestAnimationFrame(animate);

  // for tests only
  window.__night = { get scene() { return scene; }, get order() { return order; }, audio, speed, get bridge() { return bridge; } };
})();