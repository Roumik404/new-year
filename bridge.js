/*
 * Scene 2: the flight down to the river, Howrah Bridge, the fireworks, the greeting made of sparks.
 *   const bridge = createBridge(canvas, hooks);
 *   bridge.start();        from the haze, over the river, to the last spark
 *   bridge.start(true);    already landed, for the form preview
 *   bridge.leave();        quiet the sky; frame() can pick it up again later
 * Call bridge.frame(dt) on every animation frame while it is on screen.
 */
window.createBridge = function (canvas, hooks) {
  'use strict';

  const { rand, clamp, reduced, speed } = window.Lights;
  const ctx = canvas.getContext('2d');
  const sceneCanvas = document.createElement('canvas'); // sky + moon + fireworks + bridge (gets reflected)
  const sctx = sceneCanvas.getContext('2d');
  const ghost = document.createElement('canvas'); // the last picture before a replay, fading away

  let dpr = 1, W = 0, H = 0, horizonY = 0;
  let stars = [], flakes = [], boats = [];
  let rockets = [], shells = [], glints = [], events = [], lanterns = [];
  let lanternsOn = false;
  let skyFlash = { r: 255, g: 200, b: 120, a: 0 };

  let clock = 0;
  let started = false, startTime = 0, settled = false, wasFlying = false, ghostUntil = 0;
  let autoOn = false, autoTimer = 0.5;
  let bridgeLightProgress = 0, boatLightProgress = 0, lampsLit = 0;
  let count = null;

  // Greeting made of sparks
  let sparks = [], textGlow = null, textPhase = 'none', textStart = 0;
  const FORM_TIME = 3.8, HOLD_TIME = 5.5, FALL_TIME = 5.5;

  // ENTRY TIMING (seconds): the glide down, then the slow lighting of the bridge
  const FLY_TIME = reduced ? 0 : 6, DISSOLVE_TIME = 1.2, LIGHT_TIME = 6.5, GHOST_TIME = 0.9;
  const LAMP_NOTES = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2]; // the lamps climb a gentle scale
  const flyIn = window.createFlyIn();
  const flownTime = () => (started ? clock - startTime : Infinity);

  const GOLD = '#ffd27a';
  const COLORS = ['#ff5c93', '#ff6be0', '#b78bff', '#62b6ff', '#5ff0d4', '#ffd85c', '#8dff8a', '#ff8a5c'];

  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  const side = (x) => clamp((x / W - 0.5) * 1.3, -0.7, 0.7); // where on screen, for the ears

  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function later(delay, fn) { events.push({ at: clock + delay, fn }); }

  // ============================================================
  // SPRITES
  // ============================================================
  const spriteCache = {};
  function sprite(shape, color) {
    const key = shape + color;
    if (spriteCache[key]) return spriteCache[key];
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const { r, g: gg, b } = hexToRgb(color);

    const halo = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    halo.addColorStop(0, `rgba(${r},${gg},${b},${shape === 'dot' ? 0.9 : 0.5})`);
    halo.addColorStop(0.35, `rgba(${r},${gg},${b},0.22)`);
    halo.addColorStop(1, `rgba(${r},${gg},${b},0)`);
    g.fillStyle = halo;
    g.fillRect(0, 0, 64, 64);

    g.strokeStyle = g.fillStyle = `rgb(${Math.min(255, r + 70)},${Math.min(255, gg + 70)},${Math.min(255, b + 70)})`;
    g.lineWidth = 4.5;
    g.lineCap = 'round';
    g.beginPath();
    if (shape === 'star') {
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + i * Math.PI / 5;
        const rad = i % 2 ? 6 : 15;
        g.lineTo(32 + Math.cos(a) * rad, 32 + Math.sin(a) * rad);
      }
      g.closePath(); g.fill();
    } else if (shape === 'x') {
      g.moveTo(23, 23); g.lineTo(41, 41); g.moveTo(41, 23); g.lineTo(23, 41); g.stroke();
    } else if (shape === 'o') {
      g.arc(32, 32, 10, 0, Math.PI * 2); g.stroke();
    } else {
      g.arc(32, 32, 7, 0, Math.PI * 2); g.fill();
    }
    spriteCache[key] = c;
    return c;
  }

  function stamp(g, shape, color, x, y, size, alpha) {
    if (alpha <= 0.02) return;
    g.globalAlpha = Math.min(1, alpha);
    g.drawImage(sprite(shape, color), x - size / 2, y - size / 2, size, size);
  }
  // ============================================================
  // OFFSCREEN CACHED CRESCENT MOON
  // ============================================================
  let cachedMoon = null;

  function buildMoonCanvas() {
    const r = clamp(Math.min(W, horizonY) * 0.06, 22, 36);
    const pad = Math.ceil(r * 3.2);
    const mc = document.createElement('canvas');
    mc.width = mc.height = pad * 2 * dpr;
    const g = mc.getContext('2d');
    g.scale(dpr, dpr);

    const halo = g.createRadialGradient(pad, pad, r * 0.9, pad, pad, pad);
    halo.addColorStop(0, 'rgba(225, 235, 255, 0.28)');
    halo.addColorStop(0.35, 'rgba(180, 200, 245, 0.08)');
    halo.addColorStop(1, 'rgba(120, 150, 220, 0)');
    g.fillStyle = halo;
    g.fillRect(0, 0, pad * 2, pad * 2);

    const disc = g.createRadialGradient(pad - r * 0.3, pad - r * 0.3, r * 0.1, pad, pad, r);
    disc.addColorStop(0, '#fffdf3');
    disc.addColorStop(0.7, '#f1e7c6');
    disc.addColorStop(1, '#d9c794');
    g.fillStyle = disc;
    g.beginPath();
    g.arc(pad, pad, r, 0, Math.PI * 2);
    g.fill();

    g.save();
    g.clip();
    [[-0.3, -0.34, 0.34, 0.2], [0.14, -0.4, 0.24, 0.17], [0.34, -0.08, 0.27, 0.19], [-0.46, 0.08, 0.3, 0.13],
     [0.04, 0.02, 0.2, 0.12], [0.48, 0.3, 0.18, 0.14], [-0.14, 0.46, 0.13, 0.12], [0.22, 0.54, 0.09, 0.2],
     [-0.56, -0.4, 0.08, 0.16]].forEach(([x, y, size, dark]) => {
      const sea = g.createRadialGradient(pad + x * r, pad + y * r, 0, pad + x * r, pad + y * r, size * r);
      sea.addColorStop(0, `rgba(130, 122, 112, ${dark * 1.5})`);
      sea.addColorStop(0.65, `rgba(130, 122, 112, ${dark})`);
      sea.addColorStop(1, 'rgba(130, 122, 112, 0)');
      g.fillStyle = sea;
      g.fillRect(pad - r, pad - r, r * 2, r * 2);
    });
    g.restore();
    cachedMoon = { canvas: mc, pad, r, x: W * 0.13, y: horizonY * 0.11 };
  }

  function drawMoon(targetCtx) {
    if (!cachedMoon) buildMoonCanvas();
    targetCtx.drawImage(
      cachedMoon.canvas,
      cachedMoon.x - cachedMoon.pad,
      cachedMoon.y - cachedMoon.pad,
      cachedMoon.pad * 2,
      cachedMoon.pad * 2
    );
  }

  // ============================================================
  // WORLD
  // ============================================================
  const bloomA = document.createElement('canvas'), bloomB = document.createElement('canvas');

  function addGlow() {
    const a = bloomA.getContext('2d'), b = bloomB.getContext('2d');
    a.clearRect(0, 0, bloomA.width, bloomA.height);
    a.drawImage(canvas, 0, 0, bloomA.width, bloomA.height);
    b.clearRect(0, 0, bloomB.width, bloomB.height);
    b.drawImage(bloomA, 0, 0, bloomB.width, bloomB.height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.22;
    ctx.drawImage(bloomA, 0, 0, W, H);
    ctx.globalAlpha = 0.24;
    ctx.drawImage(bloomB, 0, 0, W, H);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  // Rebuilds only what depends on the size. Everything in progress simply moves to its new place.
  function resize(width, height) {
    const newDpr = Math.min(window.devicePixelRatio || 1, speed.weak ? 1.5 : 2);
    const newW = Math.max(320, width), newH = Math.max(320, height);
    if (newW === W && newH === H && newDpr === dpr) return;
    const first = !W, sx = newW / W, sy = Math.round(newH * 0.72) / horizonY;
    dpr = newDpr; W = newW; H = newH;
    horizonY = Math.round(H * 0.72);

    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sceneCanvas.width = Math.round(W * dpr);
    sceneCanvas.height = Math.round(horizonY * dpr);
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    buildMoonCanvas();
    buildBridge();
    buildCity();
    bloomA.width = Math.max(1, Math.round(W / 4)); bloomA.height = Math.max(1, Math.round(H / 4));
    bloomB.width = Math.max(1, Math.round(W / 9)); bloomB.height = Math.max(1, Math.round(H / 9));
    placeBoats();
    if (first) { buildWorld(); return; }
    for (const list of [stars, lanterns, shells]) for (const p of list) { p.x *= sx; p.y *= sy; }
    for (const r of rockets) { r.sx *= sx; r.tx *= sx; r.sy *= sy; r.ty *= sy; }
    glints = [];
    if (textPhase !== 'none') buildSparks(); // same moment of the greeting, new size
  }

  function buildWorld() {
    const starCount = Math.min(140, Math.floor((W * horizonY) / 4800));
    stars = Array.from({ length: starCount }, () => ({
      x: Math.random() * W, y: Math.random() * horizonY * 0.78,
      r: rand(0.6, 1.8), alpha: rand(0.3, 0.95),
      phase: rand(0, Math.PI * 2), speed: rand(1.1, 2.8)
    }));
    flakes = Array.from({ length: 45 }, () => ({ x: Math.random(), y: Math.random(), s: rand(2, 4.5), v: rand(0.01, 0.04), p: rand(0, 6.28) }));
  }

  // ============================================================
  // SKY AND HOWRAH BRIDGE
  // ============================================================
  function drawSkyAndAtmosphere(targetCtx) {
    const sky = targetCtx.createLinearGradient(0, 0, 0, horizonY);
    sky.addColorStop(0, '#02050d');
    sky.addColorStop(0.55, '#071124');
    sky.addColorStop(0.88, '#10203a');
    sky.addColorStop(1, '#1a2c48');
    targetCtx.fillStyle = sky;
    targetCtx.fillRect(0, 0, W, horizonY);

    if (skyFlash.a > 0.002) {
      const flashGrad = targetCtx.createRadialGradient(W * 0.5, horizonY * 0.35, 10, W * 0.5, horizonY * 0.35, W * 0.75);
      flashGrad.addColorStop(0, `rgba(${skyFlash.r}, ${skyFlash.g}, ${skyFlash.b}, ${skyFlash.a * 0.7})`);
      flashGrad.addColorStop(1, `rgba(${skyFlash.r}, ${skyFlash.g}, ${skyFlash.b}, 0)`);
      targetCtx.fillStyle = flashGrad;
      targetCtx.fillRect(0, 0, W, horizonY);
    }

    for (const st of stars) glint(targetCtx, st.x, st.y, st.r * 2.3, st.alpha * (0.35 + 0.3 * Math.sin(clock * st.speed + st.phase)));
    for (const f of flakes) {
      const y = ((f.y + clock * f.v) % 1) * horizonY;
      glint(targetCtx, f.x * W + Math.sin(clock * 0.7 + f.p) * 14, y, f.s, 0.16 + 0.14 * Math.sin(clock * 1.8 + f.p));
    }
    targetCtx.globalAlpha = 1;
    drawMoon(targetCtx);
  }

  function glint(g, x, y, size, alpha) {
    if (alpha <= 0.02) return;
    g.globalAlpha = Math.min(1, alpha);
    g.strokeStyle = '#ffe6c4';
    g.lineWidth = Math.max(0.6, size * 0.16);
    g.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI / 3 + clock * 0.2;
      g.moveTo(x - Math.cos(a) * size, y - Math.sin(a) * size);
      g.lineTo(x + Math.cos(a) * size, y + Math.sin(a) * size);
    }
    g.stroke();
  }

  let bridgeImage = null, bridgeSparks = [];
  const cityImage = document.createElement('canvas');

  function buildBridge() {
    bridgeImage = document.createElement('canvas');
    bridgeImage.width = Math.round(W * dpr);
    bridgeImage.height = Math.round(horizonY * dpr);
    const g = bridgeImage.getContext('2d');
    g.scale(dpr, dpr);
    bridgeSparks = [];

    const deckY = horizonY - Math.max(24, H * 0.045);
    const spanW = W * 0.9, leftX = (W - spanW) / 2, rightX = leftX + spanW;
    const towerL = leftX + spanW * 0.2, towerR = leftX + spanW * 0.8;
    const towerH = Math.min(horizonY * 0.33, Math.max(100, W * 0.15));
    const topY = (x) => {
      if (x <= towerL) return deckY - (8 + clamp((x - leftX) / (towerL - leftX), 0, 1) * (towerH - 8));
      if (x >= towerR) return deckY - (8 + clamp((rightX - x) / (rightX - towerR), 0, 1) * (towerH - 8));
      return deckY - towerH * (1 - Math.sin((x - towerL) / (towerR - towerL) * Math.PI) * 0.46);
    };

    const string = (x1, y1, x2, y2, color, size, gap) => {
      const n = Math.max(1, Math.round(Math.hypot(x2 - x1, y2 - y1) / gap));
      for (let k = 0; k <= n; k++) {
        stamp(g, 'dot', color, x1 + (x2 - x1) * k / n, y1 + (y2 - y1) * k / n, size, 1);
      }
    };

    const panels = W < 640 ? 26 : 36;
    const step = spanW / panels;
    for (let p = 0; p < panels; p++) {
      const x1 = leftX + p * step, x2 = x1 + step;
      string(x1, topY(x1), x2, topY(x2), '#ffcf8a', 8, 3.2);
      string(x1, topY(x1) + 7, x2, topY(x2) + 7, '#ee7b68', 6, 5);
      string(x1, topY(x1), x1, deckY, '#c94a52', 6, 4.5);
      string(x1, topY(x1), x2, deckY, '#ee7b68', 5, 5);
      string(x1, deckY, x2, topY(x2), '#ee7b68', 5, 5);
      bridgeSparks.push([x1, topY(x1)]);
    }
    [towerL, towerR].forEach((x) => {
      for (const dx of [-8, -3, 3, 8]) string(x + dx, deckY, x + dx * 0.6, deckY - towerH - 10, Math.abs(dx) > 5 ? '#fff0c8' : '#ffc52e', 7, 3.4);
      stamp(g, 'dot', '#fff3cf', x, deckY - towerH - 16, 34, 1);
      bridgeSparks.push([x, deckY - towerH - 16]);
    });
    string(0, deckY, W, deckY, '#fff0c8', 8, 4);
    string(0, deckY + 6, W, deckY + 6, '#ffb24a', 7, 7);
    for (let x = 8; x < W; x += 22) stamp(g, 'dot', '#ffd27a', x, deckY + 1, 20, 1);
    g.globalAlpha = 1;
  }

  // the landed view of the same city the camera flew past
  function buildCity() {
    cityImage.width = Math.round(W * dpr);
    cityImage.height = Math.round(horizonY * dpr);
    const g = cityImage.getContext('2d');
    g.scale(dpr, dpr);
    flyIn.city(g, 1, 1, { W, H, horizonY });
  }

  function drawHowrahBridge(g) {
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.14;
    g.drawImage(bridgeImage, 0, 0, W, horizonY);
    // the lamps come on in small sections, from the middle of the span outwards
    const sections = 32, sw = W / sections;
    for (let i = 0; i < sections; i++) {
      const order = Math.abs((i + 0.5) / sections - 0.5) * 2;
      const on = clamp((bridgeLightProgress * 1.25 - order) / 0.25, 0, 1);
      if (!on) continue;
      g.globalAlpha = 0.9 * on;
      g.drawImage(bridgeImage, i * sw * dpr, 0, sw * dpr, bridgeImage.height, i * sw, 0, sw, horizonY);
    }
    const half = (W / 2) * clamp(bridgeLightProgress * 1.25 - 0.25, 0, 1);
    for (let i = 0; i < bridgeSparks.length; i++) {
      const [x, y] = bridgeSparks[i];
      const tw = Math.sin(clock * 2 + i * 2.3);
      if (tw > 0.75 && Math.abs(x - W / 2) < half) glint(g, x, y, 4 + 5 * (tw - 0.75) * 4, (tw - 0.75) * 4);
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }

  // ============================================================
  // FIREWORKS
  // ============================================================
  function baseRadius() { return Math.min(W * 0.47, horizonY * 0.43); }

  function launchRocket(tx, ty, kind) {
    tx = tx === undefined ? rand(W * 0.14, W * 0.86) : tx;
    ty = ty === undefined ? rand(horizonY * 0.14, horizonY * 0.46) : ty;
    rockets.push({
      sx: tx + rand(-W * 0.04, W * 0.04), sy: horizonY - 6, tx, ty, t0: clock,
      dur: rand(1.3, 1.7), kind: kind || 'small'
    });
    hooks.sound('whistle', { vol: 0.2, rate: rand(0.9, 1.12), pan: side(tx) });
  }

  function makeStar(angle, reach, extra) {
    return Object.assign({ cos: Math.cos(angle), sin: Math.sin(angle), reach, phase: rand(0, 6.28) }, extra);
  }

  function grandShell(x, y) {
    const R = baseRadius(), list = [], rays = W < 640 ? 170 : 240;
    for (let i = 0; i < rays; i++) {
      const ring = i % 3 === 0 ? rand(0.72, 0.86) : rand(0.93, 1.04);
      list.push(makeStar((i / rays) * Math.PI * 2 + rand(-0.03, 0.03), R * ring,
        { color: GOLD, shape: i % 3 === 0 ? 'dot' : 'star', size: rand(9, 15), trail: 11, delay: 0 }));
    }
    const colors = [...COLORS].sort(() => Math.random() - 0.5), clusters = 10;
    for (let k = 0; k < clusters; k++) {
      const a = k * 2.39996, d = Math.sqrt((k + 0.5) / clusters) * R * 0.52;
      const cr = R * rand(0.11, 0.16), color = colors[k % colors.length], shape = ['o', 'x', 'star'][k % 3], n = 34;
      for (let i = 0; i < n; i++) {
        list.push(makeStar(rand(0, 6.28), cr * Math.sqrt((i + 1) / n), {
          color, shape: i % 4 === 0 ? 'dot' : shape, size: rand(10, 15), trail: 0,
          ox: Math.cos(a) * d, oy: Math.sin(a) * d, delay: 0.22 + k * 0.05
        }));
      }
    }
    shells.push({ x, y, t0: clock, life: 4.2, color: GOLD, stars: list, radius: R, k: 2.6, grand: true });
    flash(GOLD, 0.3); hooks.sound('boom-big', { vol: 0.85, rate: rand(0.96, 1.04), pan: side(x) * 0.5 });
  }

  function smallShell(x, y) {
    const R = baseRadius() * rand(0.34, 0.55), color = pick(COLORS.concat(GOLD, GOLD));
    const willow = Math.random() < 0.25, shape = pick(['star', 'x', 'o', 'dot']), n = W < 640 ? 62 : 90, list = [];
    for (let i = 0; i < n; i++) {
      const inner = i % 4 === 0;
      list.push(makeStar((i / n) * Math.PI * 2 + rand(-0.06, 0.06), R * (inner ? rand(0.3, 0.55) : rand(0.82, 1.05)), {
        color: inner ? '#fff1cf' : color, shape: inner ? 'dot' : shape,
        size: rand(8, 13), trail: inner ? 3 : (willow ? 13 : 7), delay: 0
      }));
    }
    shells.push({ x, y, t0: clock, life: willow ? 3.2 : 2.3, color, stars: list, radius: R, k: 2.8, willow });
    flash(color, 0.12); hooks.sound('boom-small', { vol: rand(0.36, 0.5), rate: rand(0.86, 1.14), pan: side(x) });
  }

  function flash(color, amount) {
    if (reduced) return;
    const c = hexToRgb(color);
    skyFlash = { r: c.r, g: c.g, b: c.b, a: Math.min(0.3, skyFlash.a + amount) };
  }

  function drawFireworks(g) {
    g.globalCompositeOperation = 'lighter';
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i], p = (clock - r.t0) / r.dur;
      if (p >= 1) { rockets.splice(i, 1); if (r.kind === 'grand') grandShell(r.tx, r.ty); else smallShell(r.tx, r.ty); continue; }
      for (let j = 0; j < 14; j++) {
        const q = Math.max(0, p - j * 0.022);
        const x = r.sx + (r.tx - r.sx) * q + Math.sin(j * 1.7 + clock * 30) * j * 0.22;
        const y = r.sy + (r.ty - r.sy) * (1 - (1 - q) * (1 - q));
        stamp(g, 'dot', GOLD, x, y, j ? 11 - j * 0.55 : 22, 1 - j / 14);
      }
    }

    const dim = textPhase === 'form' || textPhase === 'hold' ? 0.62 : 1;
    for (let i = shells.length - 1; i >= 0; i--) {
      const s = shells[i], age = clock - s.t0;
      if (age > s.life) { shells.splice(i, 1); continue; }
      const fall = s.radius * (s.willow ? 0.16 : 0.035);

      for (const st of s.stars) {
        const a = age - st.delay;
        if (a <= 0) continue;
        const frac = a / (s.life - st.delay);
        const fade = (1 - Math.pow(frac, 2.4)) * dim;
        const twinkle = frac > 0.5 ? 0.6 + 0.4 * Math.sin(clock * 22 + st.phase) : 1;
        const cx = s.x + (st.ox || 0), cy = s.y + (st.oy || 0);
        const at = (t) => {
          const spread = st.reach * (1 - Math.exp(-s.k * t));
          return [cx + st.cos * spread, cy + st.sin * spread + fall * t * t];
        };
        for (let j = st.trail; j >= 1; j -= speed.weak ? 2 : 1) {
          const t = a - j * (0.045 + a * 0.012);
          if (t <= 0.04) continue;
          const [x, y] = at(t);
          stamp(g, 'dot', st.color, x, y, st.size * (0.78 - j * 0.034), fade * (1 - j / (st.trail + 1)) * 0.85);
        }
        const [x, y] = at(a);
        stamp(g, st.shape, st.color, x, y, st.size * (W < 640 ? 0.9 : 1.15), fade * twinkle);
      }

      if (age < 0.45) stamp(g, 'dot', '#fff3d0', s.x, s.y, s.radius * (1.2 + age * 2), (1 - age / 0.45) * 0.8);

      const power = 1 - age / s.life, amount = (s.grand ? 22 : 7) * power;
      for (let n = 0; n < amount; n++) {
        const spread = s.radius * (1 - Math.exp(-s.k * age)), colored = s.grand && Math.random() < 0.4;
        glints.push({
          x: s.x + (Math.random() + Math.random() - 1) * spread, d: Math.pow(Math.random(), 0.9),
          w: rand(3, 18), color: colored ? pick(COLORS) : s.color, age: 0, life: rand(0.35, 1.1)
        });
      }
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }

  // ============================================================
  // GREETING
  // ============================================================
  function renderText() {
    const c = document.createElement('canvas');
    c.width = W; c.height = horizonY;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.textAlign = 'center'; g.textBaseline = 'middle';

    const fit = (text, font, size, maxW) => {
      g.font = font(size);
      const w = g.measureText(text).width;
      if (w > maxW) size *= maxW / w;
      g.font = font(size);
      return size;
    };
    const titleFont = (s) => `${s}px Lobster, cursive`;
    const yearFont = (s) => `italic 900 ${s}px "Playfair Display", Georgia, serif`;
    const midY = horizonY * 0.36;

    const yearSize = fit('2027', yearFont, Math.min(horizonY * 0.32, 285), W * 0.78);
    g.fillStyle = '#00ff00'; g.fillText('2027', W / 2, midY + yearSize * 0.22);
    const titleSize = fit('Happy New Year', titleFont, yearSize * 0.50, W * 0.80);
    g.fillStyle = '#ff0000'; g.fillText('Happy New Year', W / 2, midY - yearSize * 0.38 - titleSize * 0.18);
    return c;
  }

  function buildSparks() {
    const c = renderText();
    const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    const step = 3, origin = { x: W / 2, y: horizonY * 0.34 }, R = baseRadius();
    sparks = [];
    for (let y = 0; y < c.height; y += step) {
      for (let x = 0; x < c.width; x += step) {
        const i = (y * c.width + x) * 4;
        if (data[i + 3] < 128) continue;
        const title = data[i] > data[i + 1], a = rand(0, 6.28), d = Math.sqrt(Math.random()) * R;
        sparks.push({
          tx: x + rand(-1, 1), ty: y + rand(-1, 1),
          sx: origin.x + Math.cos(a) * d, sy: origin.y + Math.sin(a) * d,
          color: title ? pick(['#ffffff', '#fff4e0', '#e8ecff']) : pick(['#ffd36b', '#ffbf47', '#ffe7a8', '#f5a830']),
          delay: rand(0, 0.9) + (title ? 0 : 0.25), size: rand(1.6, 2.9), phase: rand(0, 6.28),
          vx: rand(-14, 14), vy: rand(10, 70)
        });
      }
    }

    textGlow = document.createElement('canvas');
    textGlow.width = W; textGlow.height = horizonY;
    const gg = textGlow.getContext('2d');
    gg.shadowColor = '#ffb440'; gg.shadowBlur = 28 * dpr; gg.shadowOffsetX = W * 2;
    gg.drawImage(c, -W * 2, 0); gg.drawImage(c, -W * 2, 0);

  }

  function beginGreeting(alreadyFormed) {
    buildSparks();
    textPhase = alreadyFormed ? 'hold' : 'form';
    textStart = alreadyFormed ? clock - FORM_TIME : clock;
    hooks.speak('Happy New Year 2027');
    if (!alreadyFormed) hooks.sound('chime', { vol: 0.6 });
  }

  function drawGreeting(g) {
    if (textPhase === 'none') return;
    const t = clock - textStart;
    if (textPhase === 'form' && t >= FORM_TIME) textPhase = 'hold';
    if (textPhase === 'hold' && !settled) { // the form preview keeps the greeting up
      if (t >= FORM_TIME + HOLD_TIME - 4) autoOn = false;
      if (t >= FORM_TIME + HOLD_TIME) { textPhase = 'fall'; lanternsOn = false; hooks.hint(false); }
    }
    const falling = textPhase === 'fall' ? t - FORM_TIME - HOLD_TIME : 0;

    if (falling > FALL_TIME) {
      textPhase = 'none'; sparks = []; hooks.speak('');
      later(1.5, hooks.calm);
      return;
    }

    g.globalCompositeOperation = 'lighter';
    const glowAlpha = clamp((t - 1.6) / 1.2, 0, 1) * clamp(1 - falling * 1.6, 0, 1);
    if (glowAlpha > 0) { g.globalAlpha = glowAlpha * 0.42; g.drawImage(textGlow, 0, 0); }

    for (let i = 0; i < sparks.length; i++) {
      const p = sparks[i];
      let x, y, alpha;
      if (falling > 0) {
        const f = Math.max(0, falling - (p.phase / 6.28) * 0.5);
        x = p.tx; y = p.ty;
        alpha = clamp(1 - falling / (reduced ? 2 : FALL_TIME), 0, 1);
        if (!reduced) { x += p.vx * f; y += p.vy * f + 60 * f * f; }
        if (!reduced && f > 0 && i % 4 === 0) {
          g.globalAlpha = alpha * 0.35; g.fillStyle = p.color;
          g.fillRect(x, y - (p.vy + 120 * f) * 0.12, 1, (p.vy + 120 * f) * 0.12);
        }
      } else {
        const k = reduced ? 1 : ease(clamp((t - p.delay) / 1.7, 0, 1)), wobble = (1 - k) * 18;
        x = p.sx + (p.tx - p.sx) * k + Math.sin(clock * 3 + p.phase) * wobble;
        y = p.sy + (p.ty - p.sy) * k + Math.cos(clock * 2.4 + p.phase) * wobble + Math.min(t, p.delay) * 22 * (1 - k);
        alpha = clamp(t * (reduced ? 0.9 : 2.5), 0, 1);
      }
      g.globalAlpha = alpha * (0.72 + 0.28 * Math.sin(clock * 6 + p.phase * 3));
      g.fillStyle = p.color; g.fillRect(x - p.size / 2, y - p.size / 2, p.size, p.size);
      if (i % 67 === 0 && Math.sin(clock * 4 + p.phase * 5) > 0.7) stamp(g, 'star', '#ffe9b0', x, y, 17, alpha);
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }

  // ============================================================
  // BOATS & LANTERNS
  // ============================================================
  const BOAT_W = 260, BOAT_H = 150, WATERLINE = 122;

  function paintBoat(lantern) {
    const c = document.createElement('canvas'); c.width = BOAT_W * 2; c.height = BOAT_H * 2;
    const g = c.getContext('2d'); g.scale(2, 2);

    const aura = g.createRadialGradient(122, 92, 4, 122, 92, 82);
    aura.addColorStop(0, 'rgba(255,165,60,0.55)'); aura.addColorStop(1, 'rgba(255,140,40,0)');
    g.fillStyle = aura; g.fillRect(30, 20, 190, 130);

    const roof = g.createLinearGradient(0, 62, 0, 100);
    roof.addColorStop(0, '#e0a04a'); roof.addColorStop(1, '#6b3a14');
    g.fillStyle = roof; g.beginPath(); g.moveTo(78, 102); g.bezierCurveTo(84, 52, 160, 52, 166, 102); g.fill();
    g.fillStyle = '#ffb24a'; g.beginPath(); g.moveTo(92, 102); g.bezierCurveTo(98, 68, 146, 68, 152, 102); g.fill();

    g.fillStyle = '#2a1408';
    [[110, 88], [132, 90]].forEach(([x, y]) => {
      g.beginPath(); g.arc(x, y, 5.5, 0, 6.28); g.fill();
      g.beginPath(); g.ellipse(x, y + 13, 9, 9, 0, Math.PI, 0); g.fill();
    });

    const hull = g.createLinearGradient(0, 92, 0, 132);
    hull.addColorStop(0, '#a35a24'); hull.addColorStop(1, '#2b1208');
    g.fillStyle = hull; g.beginPath();
    g.moveTo(8, 84); g.quadraticCurveTo(52, 108, 126, 106); g.quadraticCurveTo(204, 108, 252, 76);
    g.quadraticCurveTo(214, 126, 150, 130); g.lineTo(98, 130); g.quadraticCurveTo(38, 124, 8, 84); g.fill();
    g.strokeStyle = '#ffd27a'; g.lineWidth = 2.6;
    g.beginPath(); g.moveTo(8, 84); g.quadraticCurveTo(52, 108, 126, 106); g.quadraticCurveTo(204, 108, 252, 76); g.stroke();

    g.strokeStyle = '#c88b4a'; g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(182, 106); g.lineTo(182, 16); g.stroke();

    const bulbs = ['#ffd85c', '#ff5c93', '#5ff0d4', '#b78bff'];
    const strings = [[[182, 16], [100, 58], [8, 84]], [[182, 16], [226, 56], [252, 76]]];
    strings.forEach(([a, m, b], s) => {
      g.strokeStyle = 'rgba(255,220,160,0.4)'; g.lineWidth = 0.8;
      g.beginPath(); g.moveTo(...a); g.quadraticCurveTo(...m, ...b); g.stroke();
      const n = s ? 7 : 15;
      for (let i = 1; i < n; i++) {
        const t = i / n, u = 1 - t;
        stamp(g, 'dot', bulbs[i % 4], u * u * a[0] + 2 * u * t * m[0] + t * t * b[0],
          u * u * a[1] + 2 * u * t * m[1] + t * t * b[1], 17, 1);
      }
    });
    g.globalAlpha = 1;

    [[182, 30, 1.25], [247, 90, 0.85], [15, 97, 0.85]].forEach(([x, y, s]) => {
      stamp(g, 'dot', lantern, x, y, 62 * s, 0.95); g.globalAlpha = 1;
      g.fillStyle = lantern; g.beginPath(); g.ellipse(x, y, 7 * s, 9 * s, 0, 0, 6.28); g.fill();
      g.fillStyle = '#fff3c4'; g.beginPath(); g.ellipse(x, y, 3 * s, 6 * s, 0, 0, 6.28); g.fill();
    });
    return c;
  }

  function placeBoats() {
    const waterH = H - horizonY, unit = Math.min(W * 0.00105, waterH / 250, 0.9);
    if (!boats.length) {
      boats = [
        { u: 0.20, size: 1, yRatio: 0.40, dir: 1, phase: 0.7, img: paintBoat('#ff6a3d'), next: 0.5, released: 0 },
        { u: 0.80, size: 1, yRatio: 0.40, dir: -1, phase: 2.1, img: paintBoat('#ffb13d'), next: 2.8, released: 0 },
        { u: 0.50, size: 1.2, yRatio: 0.74, dir: 1, phase: 3.6, img: paintBoat('#ff3f6c'), next: 5.0, released: 0 }
      ];
    }
    for (const b of boats) { b.x = W * b.u; b.scale = unit * b.size; }
  }

  function boatY(b) { return horizonY + (H - horizonY) * b.yRatio + Math.sin(clock * 1.45 + b.phase) * 2.2 * b.scale; }

  function drawBoats(cam, appear) {
    // half lit on the way down, fully lit once the bridge is
    const glow = 0.5 + 0.5 * boatLightProgress;
    const k = 1 / (1 + cam.z);
    const size = k * (0.25 + 0.75 * cam.e * cam.e); // tiny from the sky, true size on landing
    for (const b of boats) {
      const s = b.scale, w = BOAT_W * s, h = BOAT_H * s;
      const x = W / 2 + (b.x - W / 2) * k;
      const y = cam.hz + (cam.height + boatY(b) - horizonY) * k;
      ctx.save(); ctx.translate(x, y); ctx.scale(b.dir * size, size);
      const sliceH = 3;
      for (let d = 0; d < WATERLINE * s * 0.8; d += sliceH + 1) {
        const srcY = (WATERLINE - d / (s * 0.8)) * 2;
        const wave = Math.sin(clock * 2.6 + d * 0.19 + b.phase) * (1.5 + d * 0.09);
        ctx.globalAlpha = appear * glow * 0.55 * (1 - d / (WATERLINE * s));
        ctx.drawImage(b.img, 0, Math.max(0, srcY - 8), BOAT_W * 2, 8, -w / 2 + wave, d + 4 * s, w, sliceH);
      }
      ctx.globalAlpha = appear * glow;
      ctx.rotate(Math.sin(clock * 1.05 + b.phase) * 0.018);
      ctx.drawImage(b.img, -w / 2, -WATERLINE * s, w, h);
      ctx.restore();
    }
  }

  let lanternImage = null;
  const MAX_LANTERNS_PER_BOAT = 3;

  function paintLantern() {
    const c = document.createElement('canvas'); c.width = c.height = 96;
    const g = c.getContext('2d');
    const halo = g.createRadialGradient(48, 50, 4, 48, 50, 48);
    halo.addColorStop(0, 'rgba(255,170,60,0.75)'); halo.addColorStop(1, 'rgba(255,120,30,0)');
    g.fillStyle = halo; g.fillRect(0, 0, 96, 96);
    const paper = g.createLinearGradient(0, 28, 0, 70);
    paper.addColorStop(0, '#d9481f'); paper.addColorStop(0.6, '#ff9a32'); paper.addColorStop(1, '#ffe39a');
    g.fillStyle = paper; g.beginPath();
    g.moveTo(39, 68); g.bezierCurveTo(26, 42, 32, 26, 48, 26); g.bezierCurveTo(64, 26, 70, 42, 57, 68); g.closePath(); g.fill();
    g.fillStyle = '#fff6c9'; g.beginPath(); g.ellipse(48, 68, 9, 3, 0, 0, 6.28); g.fill();
    return c;
  }

  function releaseLantern(b, index) {
    const spreadAngles = [-1, 0, 1], dirBias = spreadAngles[index % 3] + rand(-0.45, 0.45);
    lanterns.push({
      x: b.x + rand(-16, 16) * b.scale, y: boatY(b) - 45 * b.scale,
      vy: rand(13, 21), scatterVx: dirBias * rand(20, 40),
      swayAmp: rand(8, 18), swayFreq: rand(0.5, 1.1), phase: rand(0, 6.28),
      size: rand(56, 74) * b.scale, age: 0, life: rand(20, 26)
    });
    hooks.sound('lantern', { vol: 0.3, rate: rand(0.92, 1.1), pan: side(b.x) });
  }

  function drawLanterns(dt) {
    if (lanternsOn) {
      for (const b of boats) {
        if (b.released >= MAX_LANTERNS_PER_BOAT) continue;
        b.next -= dt;
        if (b.next <= 0) { releaseLantern(b, b.released); b.released += 1; b.next = rand(2.6, 3.8); }
      }
    }
    if (!lanternImage) lanternImage = paintLantern();
    const showingText = textPhase === 'form' || textPhase === 'hold';

    for (let i = lanterns.length - 1; i >= 0; i--) {
      const l = lanterns[i]; l.age += dt;
      if (l.age >= l.life) { lanterns.splice(i, 1); continue; }
      const scatterFactor = ease(clamp((l.age - 1.0) / 3.8, 0, 1));
      l.y -= l.vy * dt * (1 - scatterFactor * 0.2);
      l.x += (l.scatterVx * scatterFactor + Math.sin(clock * l.swayFreq + l.phase) * l.swayAmp * scatterFactor) * dt;

      const far = l.age / l.life, size = l.size * (1 - far * 0.55);
      let alpha = clamp(l.age / 1.2, 0, 1) * clamp((1 - far) * 2.2, 0, 1);
      if (showingText && l.y < horizonY * 0.62) alpha *= 0.45;
      ctx.globalAlpha = alpha * (0.9 + 0.1 * Math.sin(clock * 9 + l.phase));
      ctx.drawImage(lanternImage, l.x - size / 2, l.y - size / 2, size, size);

      if (Math.random() < 0.16 * alpha) {
        glints.push({ x: l.x + rand(-4, 4), d: clamp((horizonY - l.y) / horizonY, 0.03, 0.95), w: rand(3, 8), color: '#ffb14d', age: 0, life: rand(0.4, 0.8) });
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawWater(dt) {
    const waterH = H - horizonY;
    const grad = ctx.createLinearGradient(0, horizonY, 0, H);
    grad.addColorStop(0, '#071226'); grad.addColorStop(1, '#02050c');
    ctx.fillStyle = grad; ctx.fillRect(0, horizonY, W, waterH);

    const sliceH = 2, squash = Math.min(2.6, horizonY / waterH);
    ctx.globalCompositeOperation = 'lighter';
    for (let y = 0; y < waterH; y += sliceH + 1) {
      const frac = y / waterH, srcY = Math.max(0, horizonY - 3 - y * squash);
      const wave = Math.sin(clock * 2.6 + y * 0.21) * (1.5 + frac * 9) + Math.sin(clock * 4.1 + y * 0.57) * (1 + frac * 5);
      ctx.globalAlpha = 0.78 * (1 - frac * 0.6);
      ctx.drawImage(sceneCanvas, 0, srcY * dpr, W * dpr, sliceH * dpr, wave, horizonY + y, W, sliceH);
    }

    if (skyFlash.a > 0.005) {
      const glow = ctx.createRadialGradient(W / 2, horizonY, 0, W / 2, horizonY, Math.max(waterH * 1.3, W * 0.5));
      glow.addColorStop(0, `rgba(${skyFlash.r}, ${skyFlash.g}, ${skyFlash.b}, ${skyFlash.a * 1.3})`);
      glow.addColorStop(1, `rgba(${skyFlash.r}, ${skyFlash.g}, ${skyFlash.b}, 0)`);
      ctx.globalAlpha = 1; ctx.fillStyle = glow; ctx.fillRect(0, horizonY, W, waterH);
    }

    if (textPhase === 'form' || textPhase === 'hold') {
      for (let n = 0; n < 5; n++) {
        glints.push({ x: W / 2 + rand(-0.4, 0.4) * Math.min(W, horizonY * 1.3), d: Math.random(), w: rand(3, 14), color: pick([GOLD, GOLD, '#fff4e0']), age: 0, life: rand(0.4, 1) });
      }
    }

    if (glints.length > 2200) glints.splice(0, glints.length - 2200);
    for (let i = glints.length - 1; i >= 0; i--) {
      const q = glints[i]; q.age += dt;
      if (q.age >= q.life) { glints.splice(i, 1); continue; }
      const y = horizonY + 3 + q.d * (waterH - 6), x = q.x + Math.sin(clock * 3 + q.d * 40) * (2 + q.d * 7);
      ctx.globalAlpha = Math.sin((q.age / q.life) * Math.PI) * (1 - q.d * 0.35);
      ctx.fillStyle = q.color; ctx.fillRect(x - q.w / 2, Math.round(y / 3) * 3, q.w, 2);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(255, 206, 110, ${0.2 + 0.25 * bridgeLightProgress})`; ctx.fillRect(0, horizonY, W, 1.5);
  }
  // ============================================================
  // EVERY FRAME
  // ============================================================
  function frame(dt) {
    clock += dt;
    for (let i = events.length - 1; i >= 0; i--) {
      if (events[i] && clock >= events[i].at) events.splice(i, 1)[0].fn();
    }

    const flown = flownTime();
    if (started) {
      bridgeLightProgress = clamp((flown - FLY_TIME - 0.6) / LIGHT_TIME, 0, 1);
      boatLightProgress = clamp((flown - FLY_TIME - 2.5) / 4, 0, 1);
      ringLamps();
      const flying = flown < FLY_TIME;
      if (flying !== wasFlying) { wasFlying = flying; hooks.flying(flying); }
    }

    if (autoOn) {
      autoTimer -= dt;
      if (autoTimer <= 0) {
        const showingText = textPhase === 'form' || textPhase === 'hold';
        const x = showingText ? (Math.random() < 0.5 ? rand(W * 0.06, W * 0.3) : rand(W * 0.7, W * 0.94)) : undefined;
        launchRocket(x, showingText ? rand(horizonY * 0.6, horizonY * 0.7) : undefined);
        autoTimer = rand(1.3, 2.2);
      }
    }
    skyFlash.a = Math.max(0, skyFlash.a - dt * 0.3);

    const inFlight = FLY_TIME && flown < FLY_TIME + DISSOLVE_TIME;
    const cover = inFlight ? 1 - clamp((flown - FLY_TIME + 0.2) / (DISSOLVE_TIME + 0.2), 0, 1) : 0;
    if (cover < 1) drawLanded(dt); // hidden by the flight until it starts to dissolve
    if (cover > 0) {
      flyIn.draw(ctx, clamp(flown / FLY_TIME, 0, 1), cover, { W, H, horizonY, clock, bridge: bridgeImage, moon: cachedMoon });
    }
    // drawn over the flight, so the same boats carry on into the landed scene
    const t = FLY_TIME ? clamp(flown / FLY_TIME, 0, 1) : 1;
    drawBoats(flyIn.camera(t, H, horizonY), clamp(t * 4, 0, 1));
    drawLanterns(dt);

    if (clock < ghostUntil) { // a replay melts in instead of cutting
      ctx.globalAlpha = (ghostUntil - clock) / GHOST_TIME;
      ctx.drawImage(ghost, 0, 0, W, H);
      ctx.globalAlpha = 1;
    }
  }

  function drawLanded(dt) {
    drawSkyAndAtmosphere(sctx);
    sctx.globalAlpha = 1;
    sctx.drawImage(cityImage, 0, 0, W, horizonY);
    drawFireworks(sctx);
    drawGreeting(sctx);
    drawHowrahBridge(sctx);
    drawCount(sctx);

    ctx.drawImage(sceneCanvas, 0, 0, W, horizonY);
    drawWater(dt);
    addGlow();
    ctx.save();
    ctx.beginPath();
    ctx.arc(cachedMoon.x, cachedMoon.y, cachedMoon.r, 0, Math.PI * 2);
    ctx.clip();
    drawMoon(ctx);
    ctx.restore();
  }

  // one soft note as each pair of lamps comes on, moving outwards from the middle
  function ringLamps() {
    const lit = Math.min(16, Math.max(0, Math.ceil(bridgeLightProgress * 1.25 * 16 - 0.5)));
    if (lit <= lampsLit) return;
    lampsLit = lit;
    if (settled) return;
    const wide = lit / 16 * 0.7;
    hooks.sound('lamp', { vol: 0.13, rate: LAMP_NOTES[(lit - 1) % 6] * (lit > 12 ? 1.5 : 0.75), pan: lit % 2 ? wide : -wide });
  }

  // ============================================================
  // CHOREOGRAPHY
  // ============================================================
  function grandFinale() {
    if (textPhase !== 'none') return;
    autoOn = false;
    launchRocket(W / 2, horizonY * 0.43, 'grand');
    later(2.5, () => launchRocket(W * 0.14, horizonY * 0.2));
    later(2.9, () => launchRocket(W * 0.86, horizonY * 0.18));
    later(5.0, () => beginGreeting(false));
    later(8.2, () => { autoOn = true; autoTimer = 0.4; hooks.hint(true); });
  }

  function start(alreadyThere) {
    if (started && !alreadyThere) {
      ghost.width = canvas.width; ghost.height = canvas.height;
      ghost.getContext('2d').drawImage(canvas, 0, 0);
      ghostUntil = clock + GHOST_TIME;
    }
    events = []; rockets = []; shells = []; glints = []; sparks = []; lanterns = [];
    lanternsOn = false; autoOn = false; count = null; textPhase = 'none'; lampsLit = 0; skyFlash.a = 0;
    const startDelays = [0.5, 2.8, 5.0];
    boats.forEach((b, i) => { b.next = startDelays[i]; b.released = 0; });
    hooks.speak(''); hooks.hint(false);

    settled = !!alreadyThere;
    started = true; startTime = clock; wasFlying = null;
    const lit = FLY_TIME + LIGHT_TIME; // the show waits for the bridge to finish lighting
    if (settled) {
      startTime = clock - lit - 2;
      lanternsOn = autoOn = true; autoTimer = 0.4;
      beginGreeting(true);
      return;
    }
    later(0.6, hooks.opening);
    if (FLY_TIME) hooks.sound('wind', { vol: 0.5 });
    later(FLY_TIME * 0.45, () => hooks.river(true));
    later(FLY_TIME + 2, () => { lanternsOn = true; });
    later(lit, () => { autoOn = true; autoTimer = 0; });
    later(lit + 3.2, () => { autoOn = false; showCountdownNumber('3'); });
    later(lit + 5, () => showCountdownNumber('2'));
    later(lit + 6.8, () => showCountdownNumber('1'));
    later(lit + 7.6, grandFinale);
  }

  function showCountdownNumber(text) {
    const size = Math.round(Math.min(W * 0.62, horizonY * 0.42));
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.font = `italic 600 ${size * 0.95}px "Cormorant Garamond", Georgia, serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, size / 2, size / 2);
    const data = g.getImageData(0, 0, size, size).data;
    const pts = [];
    for (let y = 0; y < size; y += 5) {
      for (let x = 0; x < size; x += 5) {
        if (data[(y * size + x) * 4 + 3] < 128) continue;
        pts.push({ x: x - size / 2, y: y - size / 2, a: rand(0, 6.28), d: rand(40, size), color: pick(['#fff0c8', '#ffc52e', '#ffd9b8']) });
      }
    }
    count = { pts, t0: clock };
    hooks.sound('tick', { vol: 0.6 });
  }

  function drawCount(g) {
    if (!count) return;
    const t = clock - count.t0;
    if (t > 1.75) { count = null; return; }
    const gather = ease(clamp(t / 0.6, 0, 1)), leave = clamp((t - 1.15) / 0.6, 0, 1);
    g.globalCompositeOperation = 'lighter';
    for (const p of count.pts) {
      const off = reduced ? 0 : (1 - gather) * p.d + leave * leave * p.d * 0.8;
      stamp(g, 'dot', p.color, W / 2 + p.x + Math.cos(p.a) * off, horizonY * 0.4 + p.y + Math.sin(p.a) * off, 10, gather * (1 - leave));
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }

  // a tap in the sky; nothing to launch from until we have landed
  function launch(x, y) {
    if (!started || flownTime() < FLY_TIME) return;
    if (x === undefined) { x = rand(W * 0.2, W * 0.8); y = rand(horizonY * 0.16, horizonY * 0.42); }
    launchRocket(x, clamp(y, 30, horizonY * 0.65));
  }

  return {
    start, frame, resize, launch,
    leave() { events = []; autoOn = lanternsOn = false; rockets = []; }, // nothing planned may fire while fading out
    refont() { if (textPhase !== 'none') buildSparks(); },
    get finished() { return started && !events.length && textPhase === 'none' && flownTime() > FLY_TIME + LIGHT_TIME; }
  };
};
