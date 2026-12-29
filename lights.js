/*
 * The night every scene shares: one sky, one drift of starlight, one way of drawing points of light.
 * Because the drift runs on a single clock, sparkles stay exactly where they are when scenes cross-fade.
 */
window.Lights = (function () {
  'use strict';

  const TAU = Math.PI * 2;
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ------------------------------------------------------------
  // Weak phones get fewer pixels, never a different picture
  // ------------------------------------------------------------
  const speed = { weak: false, slow: 0, seen: 0 };
  // fed by the entry page, so we know how fast the phone is before the flight starts
  function measure(dt) {
    if (dt > 0.25) return; // tab was away
    speed.seen++;
    if (dt > 0.026) speed.slow++;
    if (speed.seen > 40) speed.weak = speed.slow / speed.seen > 0.4;
    if (speed.seen > 240) { speed.seen /= 2; speed.slow /= 2; }
  }

  function backdrop(ctx, w, h) {
    const bg = ctx.createRadialGradient(w / 2, h * 0.43, 0, w / 2, h * 0.43, Math.max(w, h) * 0.72);
    bg.addColorStop(0, '#1a2c48');
    bg.addColorStop(0.5, '#0a1630');
    bg.addColorStop(1, '#02050d');
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
  }

  function star(ctx, x, y, s, alpha, color, turn) {
    if (alpha <= 0.02) return;
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(0.7, s * 0.16);
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI / 3 + turn;
      ctx.moveTo(x - Math.cos(a) * s, y - Math.sin(a) * s);
      ctx.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s);
    }
    ctx.stroke();
  }

  const orb = document.createElement('canvas');
  orb.width = orb.height = 128;
  {
    const g = orb.getContext('2d'), glow = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    glow.addColorStop(0, 'rgba(255,205,130,0.9)');
    glow.addColorStop(0.72, 'rgba(255,190,110,0.55)');
    glow.addColorStop(1, 'rgba(255,180,90,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, 128, 128);
  }

  // falling starlight and slow bokeh; places come from the index, so every canvas agrees
  function drift(ctx, w, h, scale) {
    const time = reduced ? 20 : performance.now() / 1000;
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 13; i++) {
      const r = (13 + (i * 7) % 24) * scale;
      const x = ((i * 0.381966 + 0.07) % 1) * w + Math.sin(time * 0.16 + i * 2) * 22 * scale;
      const y = h + r - ((i * 0.2917 + time * (0.006 + (i % 4) * 0.003)) % 1) * (h + r * 2);
      ctx.globalAlpha = 0.045 + 0.035 * Math.sin(time * 0.6 + i * 1.7);
      ctx.drawImage(orb, x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 64; i++) {
      const x = ((i * 0.618034) % 1) * w + Math.sin(time * 0.7 + i) * 13 * scale;
      const y = ((i * 0.7548 + time * (0.01 + (i % 7) * 0.005)) % 1) * h;
      star(ctx, x, y, (1.6 + (i % 4)) * scale, 0.2 + 0.15 * Math.sin(time * 1.8 + i), '#ffe6c4', time * 0.2);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  // ------------------------------------------------------------
  // A canvas of glowing points. The brightest value per pixel wins, so dense areas keep their colour.
  // ------------------------------------------------------------
  function field(canvas) {
    const ctx = canvas.getContext('2d');
    const layer = document.createElement('canvas'), lctx = layer.getContext('2d');
    const bloomA = document.createElement('canvas'), bloomB = document.createElement('canvas');
    const f = { ctx, w: 0, h: 0, scale: 1 };
    let image = null, data = null;

    f.resize = function (cssW, cssH) {
      const most = speed.weak ? 700000 : 1600000;
      let scale = Math.min(window.devicePixelRatio || 1, speed.weak ? 1.25 : 1.6);
      if (cssW * cssH * scale * scale > most) scale = Math.sqrt(most / (cssW * cssH));
      const w = Math.max(8, Math.round(cssW * scale)), h = Math.max(8, Math.round(cssH * scale));
      f.scale = scale;
      if (w === f.w && h === f.h) return;
      f.w = canvas.width = layer.width = w;
      f.h = canvas.height = layer.height = h;
      bloomA.width = Math.max(1, w >> 2); bloomA.height = Math.max(1, h >> 2);
      bloomB.width = Math.max(1, w >> 3); bloomB.height = Math.max(1, h >> 3);
      image = lctx.createImageData(w, h);
      data = image.data;
    };

    f.clear = () => data.fill(0);

    function plot(x, y, r, g, b) {
      const i = (y * f.w + x) * 4;
      if (r > data[i]) data[i] = r;
      if (g > data[i + 1]) data[i + 1] = g;
      if (b > data[i + 2]) data[i + 2] = b;
      data[i + 3] = 255;
    }

    f.dot = function (x, y, size, r, g, b) {
      x |= 0; y |= 0;
      if (x < 3 || y < 3 || x >= f.w - 3 || y >= f.h - 3) return;
      plot(x, y, r, g, b);
      if (size > 1.1) {
        const k = Math.min(1, size - 1.1);
        plot(x + 1, y, r * k, g * k, b * k);
        plot(x, y + 1, r * k, g * k, b * k);
        plot(x + 1, y + 1, r * k * 0.8, g * k * 0.8, b * k * 0.8);
      }
      if (size > 2.2) {
        plot(x - 1, y, r * 0.7, g * 0.7, b * 0.7);
        plot(x, y - 1, r * 0.7, g * 0.7, b * 0.7);
        plot(x + 2, y, r * 0.4, g * 0.4, b * 0.4);
        plot(x, y + 2, r * 0.4, g * 0.4, b * 0.4);
      }
    };

    // puts the points on screen with a soft glow around them
    f.show = function (glow) {
      lctx.putImageData(image, 0, 0);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 1;
      ctx.drawImage(layer, 0, 0);
      const a = bloomA.getContext('2d'), b = bloomB.getContext('2d');
      a.clearRect(0, 0, bloomA.width, bloomA.height);
      a.drawImage(layer, 0, 0, bloomA.width, bloomA.height);
      b.clearRect(0, 0, bloomB.width, bloomB.height);
      b.drawImage(bloomA, 0, 0, bloomB.width, bloomB.height);
      ctx.globalAlpha = 0.55 * glow;
      ctx.drawImage(bloomA, 0, 0, f.w, f.h);
      ctx.globalAlpha = 0.7 * glow;
      ctx.drawImage(bloomB, 0, 0, f.w, f.h);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    };
    return f;
  }

  return { TAU, rand, clamp, smooth, reduced, speed, measure, backdrop, star, drift, field };
})();
