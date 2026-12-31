/*
 * The letter, made of golden light.
 *   const letter = createLetter();
 *   letter.write(cfg);              name, date, words, sign-off and the optional photo
 *   letter.start();  letter.stop(); the sealed envelope is on screen / gone
 *   letter.open(done);              seal bursts, flap lifts, the letter rises, then done()
 *   letter.show(atOnce);            the photo appears and the words write themselves
 *   letter.close();                 back to a sealed envelope
 */
window.createLetter = function () {
  'use strict';

  const { TAU, rand, clamp, smooth, reduced } = window.Lights;
  const $ = (id) => document.getElementById(id);
  const NAME_FONT = "'Parisienne', 'Dancing Script', 'Galada', cursive";

  // ============================================================
  // THE ENVELOPE, drawn from fine threads of light
  // ============================================================
  const canvas = $('envelopeCanvas'), ctx = canvas.getContext('2d');
  const seal = document.createElement('canvas');
  let W = 0, H = 0, ew = 0, eh = 0, ex = 0, ey = 0, dpr = 1, art = null;
  let name = '', opened = -1, then = null, running = false, last = 0, time = 0;

  // one piece of the envelope: a soft fill, hundreds of short threads, and a bright edge
  function piece(w, h, shape, fill, threads) {
    const pad = 24, c = document.createElement('canvas');
    c.width = Math.ceil((w + pad * 2) * dpr);
    c.height = Math.ceil((h + pad * 2) * dpr);
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    g.translate(pad, pad);
    const path = () => {
      g.beginPath();
      shape.forEach(([x, y], i) => (i ? g.lineTo(x * w, y * h) : g.moveTo(x * w, y * h)));
      g.closePath();
    };
    path();
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, fill[0]);
    grad.addColorStop(1, fill[1]);
    g.fillStyle = grad;
    g.fill();
    g.save();
    path();
    g.clip();
    g.globalCompositeOperation = 'lighter';
    g.lineWidth = 0.7;
    for (let i = 0; i < threads; i++) {
      const x = rand(-0.05, 1.05) * w, y = rand(-0.05, 1.05) * h;
      const a = (i % 2 ? 0 : Math.PI / 2) + rand(-0.16, 0.16), len = rand(8, 34);
      g.strokeStyle = `rgba(255,${Math.round(rand(170, 232))},${Math.round(rand(80, 160))},${rand(0.08, 0.34)})`;
      g.beginPath();
      g.moveTo(x - Math.cos(a) * len / 2, y - Math.sin(a) * len / 2);
      g.lineTo(x + Math.cos(a) * len / 2, y + Math.sin(a) * len / 2);
      g.stroke();
    }
    g.restore();
    g.shadowColor = '#ffb84d';
    g.shadowBlur = 12 * dpr;
    g.strokeStyle = 'rgba(255,230,170,0.9)';
    g.lineWidth = 1.3;
    path();
    g.stroke();
    return { c, w: c.width / dpr, h: c.height / dpr, pad };
  }

  function build() {
    const box = { width: canvas.offsetWidth, height: canvas.offsetHeight }, btn = $('envelopeBtn'); // layout size, not the size mid-animation
    if (!box.width || !btn.offsetWidth) return false;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = box.width; H = box.height;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ew = btn.offsetWidth; eh = btn.offsetHeight;
    ex = (W - ew) / 2; ey = (H - eh) / 2;
    const dense = Math.round(ew * eh / 34);
    art = {
      back: piece(ew, eh, [[0, 0], [1, 0], [1, 1], [0, 1]], ['rgba(120,76,20,0.92)', 'rgba(74,44,12,0.94)'], dense * 0.6),
      paper: piece(ew * 0.86, eh * 0.95, [[0, 0], [1, 0], [1, 1], [0, 1]], ['rgb(214,154,62)', 'rgb(120,76,24)'], dense * 0.7),
      front: piece(ew, eh, [[0, 0], [0.5, 0.56], [1, 0], [1, 1], [0, 1]], ['rgb(150,98,30)', 'rgb(98,60,16)'], dense),
      flap: piece(ew, eh * 0.6, [[0, 0], [1, 0], [0.5, 1]], ['rgb(176,118,38)', 'rgb(128,82,24)'], dense * 0.45)
    };
    return true;
  }

  const put = (p, x, y) => ctx.drawImage(p.c, x - p.pad, y - p.pad, p.w, p.h);

  function draw() {
    if (!art && !build()) return;
    const t = opened < 0 ? 0 : opened;
    const lift = smooth((t - 0.25) / 0.7);   // the flap opens
    const rise = smooth((t - 0.85) / 0.95);  // the letter climbs out
    const fall = smooth((t - 1.55) / 0.6);   // the envelope makes way

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const bob = reduced || opened >= 0 ? 0 : Math.sin(time * 1.2) * 5;
    const x = ex, y = ey + bob + fall * eh * 0.5;

    const flap = () => {
      // 1 = closed (pointing down), -1 = open (standing up)
      let k = 1 - 2 * lift;
      if (Math.abs(k) < 0.02) k = 0.02;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, k);
      put(art.flap, 0, 0);
      ctx.restore();
    };

    ctx.globalAlpha = 1 - fall;
    put(art.back, x, y);
    if (lift >= 0.5) flap();
    ctx.globalAlpha = 1;
    if (opened >= 0 && rise > 0) {
      const grow = 1 + fall * 0.1;
      ctx.save();
      // the paper never shows below the envelope
      ctx.beginPath();
      ctx.rect(0, 0, W, y + eh - 2);
      ctx.clip();
      ctx.translate(W / 2, y + eh * 0.06 - rise * eh * 0.82);
      ctx.scale(grow, grow);
      put(art.paper, -ew * 0.43, 0);
      ctx.restore();
    }
    ctx.globalAlpha = 1 - fall;
    put(art.front, x, y);
    if (lift < 0.5) flap();

    // the flower that seals it
    const gone = smooth(t / 0.45);
    if (gone < 1) {
      const s = ew * 0.27 * (1 + gone * 0.9), cx = x + ew / 2, cy = y + eh * 0.56;
      ctx.globalAlpha = 1 - gone;
      const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, s * 0.62);
      halo.addColorStop(0, 'rgba(60,30,4,0.9)');
      halo.addColorStop(0.7, 'rgba(70,38,6,0.55)');
      halo.addColorStop(1, 'rgba(70,38,6,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(cx - s, cy - s, s * 2, s * 2);
      if (seal.width) ctx.drawImage(seal, cx - s / 2, cy - s / 2, s, s);
    }

    ctx.globalAlpha = 1 - fall;
    let size = ew * 0.11;
    ctx.font = `${size}px ${NAME_FONT}`;
    const text = `for ${name || 'you'}`, wide = ctx.measureText(text).width;
    if (wide > ew * 0.86) { size *= ew * 0.86 / wide; ctx.font = `${size}px ${NAME_FONT}`; }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#ffc869';
    ctx.shadowBlur = 14 * dpr;
    ctx.fillStyle = '#fff3d4';
    ctx.fillText(text, x + ew / 2, y + eh * 0.85);
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
  }

  // ============================================================
  // FIREWORKS behind the open letter
  // ============================================================
  const sky = $('letterSky'), sctx = sky.getContext('2d');
  let sparks = [], nextBurst = 0;

  function fireworks(dt) {
    const w = sky.clientWidth, h = sky.clientHeight;
    if (sky.width !== w || sky.height !== h) { sky.width = w; sky.height = h; }
    sctx.globalCompositeOperation = 'destination-out';
    sctx.fillStyle = `rgba(0,0,0,${clamp(dt * 7, 0.06, 0.4)})`;
    sctx.fillRect(0, 0, w, h);
    sctx.globalCompositeOperation = 'lighter';
    nextBurst -= dt;
    if (nextBurst <= 0 && !reduced) {
      nextBurst = rand(0.7, 1.5);
      const x = rand(0.08, 0.92) * w, y = rand(0.05, 0.6) * h, hue = rand(28, 48), power = rand(70, 150);
      for (let i = 0; i < 70; i++) {
        const a = (i / 70) * TAU + rand(-0.05, 0.05), v = power * (i % 3 ? rand(0.85, 1) : rand(0.3, 0.7));
        sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.9, 1.6), age: 0, hue });
      }
    }
    sparks = sparks.filter((p) => (p.age += dt) < p.life);
    for (const p of sparks) {
      const x = p.x, y = p.y;
      p.vx *= 1 - dt * 1.3;
      p.vy = p.vy * (1 - dt * 1.3) + 45 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      sctx.strokeStyle = `hsla(${p.hue},100%,70%,${1 - p.age / p.life})`;
      sctx.lineWidth = 1.4;
      sctx.beginPath();
      sctx.moveTo(x, y);
      sctx.lineTo(p.x, p.y);
      sctx.stroke();
    }
  }

  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
    last = now;
    time += dt;
    if (opened >= 0) {
      opened += dt;
      if (then && opened >= (reduced ? 0.1 : 1.9)) { const go = then; then = null; go(); }
    }
    if ($('letterOverlay').classList.contains('open')) fireworks(dt);
    else draw();
    requestAnimationFrame(frame);
  }

  // ============================================================
  // THE PHOTO, printed in gold
  // ============================================================
  const photo = $('letterPhoto');
  let photoCode = null;

  function develop(code) {
    if (code === photoCode) return;
    photoCode = code;
    photo.hidden = true;
    if (!code) return;
    const image = new Image();
    image.onload = () => {
      if (code !== photoCode) return;
      photo.width = image.width;
      photo.height = image.height;
      const p = photo.getContext('2d');
      p.drawImage(image, 0, 0);
      const data = p.getImageData(0, 0, photo.width, photo.height), d = data.data;
      // deep brown -> gold -> cream
      const stops = [[34, 16, 2], [205, 140, 44], [255, 244, 214]];
      for (let i = 0; i < d.length; i += 4) {
        const v = (d[i] / 255) * 2, a = stops[v < 1 ? 0 : 1], b = stops[v < 1 ? 1 : 2], t = v < 1 ? v : v - 1;
        d[i] = a[0] + (b[0] - a[0]) * t;
        d[i + 1] = a[1] + (b[1] - a[1]) * t;
        d[i + 2] = a[2] + (b[2] - a[2]) * t;
      }
      p.putImageData(data, 0, 0);
      photo.hidden = false;
    };
    image.src = window.GreetingLink.photoUrl(code); // a damaged photo simply leaves the letter alone
  }

  // ============================================================
  // THE WORDS, written one by one
  // ============================================================
  let timers = [], letters = [];

  // Latin letters can be written one at a time. Bengali and Hindi join up, so they go word by word.
  function split(el, text) {
    el.textContent = '';
    for (const part of text.split(/(\s+)/)) {
      if (!part) continue;
      if (/^\s+$/.test(part)) { el.append(part); continue; }
      const word = document.createElement('span');
      word.className = 'word';
      if (/^[\u0020-\u024f\u2018-\u201d\u2026]+$/.test(part)) {
        for (const ch of part) {
          const c = document.createElement('span');
          c.className = 'ink';
          c.textContent = ch;
          word.append(c);
        }
      } else {
        word.classList.add('ink');
        word.textContent = part;
      }
      el.append(word);
    }
  }

  function write(cfg) {
    name = cfg.name;
    split($('letterGreeting'), `Dear ${cfg.name || 'friend'},`);
    $('letterDate').textContent = cfg.date;
    $('letterBody').replaceChildren(...cfg.lines.map((text) => {
      const p = document.createElement('p');
      p.className = 'letter-line';
      split(p, text);
      return p;
    }));
    split($('letterSignoff'), cfg.signoff);
    letters = [...$('letterScroll').querySelectorAll('.ink')];
    develop(cfg.photo || '');
    const [kind, colour] = window.GreetingLink.FLOWERS[cfg.bouquetFlower];
    window.Flowers.portrait(seal, kind, colour, 110);
  }

  const stopWriting = () => { timers.forEach(clearTimeout); timers = []; };
  const finish = () => { stopWriting(); letters.forEach((el) => el.classList.add('inked')); };

  function show(atOnce) {
    stopWriting();
    const scroll = $('letterScroll');
    scroll.scrollTop = 0;
    scroll.classList.toggle('at-once', atOnce);
    letters.forEach((el) => el.classList.toggle('inked', atOnce || reduced));
    if (atOnce || reduced) return;

    let follow = true;
    const hands = () => { follow = false; };
    for (const type of ['wheel', 'touchstart']) scroll.addEventListener(type, hands, { once: true, passive: true });

    // the photo gets a moment to itself, and even a long letter is written in half a minute
    const begin = photo.hidden ? 600 : 1900, step = Math.min(55, 28000 / letters.length);
    letters.forEach((el, i) => timers.push(setTimeout(() => {
      el.classList.add('inked');
      if (!follow) return;
      const over = el.getBoundingClientRect().bottom - scroll.getBoundingClientRect().bottom + 70;
      if (over > 0) scroll.scrollBy({ top: over, behavior: 'smooth' });
    }, begin + i * step)));
  }

  // a tap on the paper writes the rest at once
  $('letterScroll').addEventListener('click', finish);

  function start() {
    opened = -1; then = null; art = null; sparks = []; last = 0;
    if (running) return;
    running = true;
    requestAnimationFrame(frame);
  }
  function stop() { running = false; opened = -1; then = null; stopWriting(); }
  function open(done) { if (opened >= 0) return; opened = 0; then = done; }
  function close() { stopWriting(); opened = -1; then = null; sparks = []; nextBurst = 0.3; sctx.clearRect(0, 0, sky.width, sky.height); }

  window.addEventListener('resize', () => { art = null; });
  if (document.fonts) document.fonts.load(`32px 'Parisienne'`).catch(() => {});

  return { write, start, stop, open, show, close };
};