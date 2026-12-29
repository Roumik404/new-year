/*
 * The entry flight: out of the haze, high over the river, gliding down to the bridge.
 * Depth 1 = where the bridge stands on screen once the camera has landed.
 */
window.createFlyIn = function () {
  'use strict';
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v) => Math.max(0, Math.min(1, v));
  const many = (n, make) => Array.from({ length: n }, (_, i) => make(i));

  // ONE CITY for the flight and the landed scene, so no building ever vanishes.
  const house = (X, d, w, h) => ({ X, d, w, h, lit: rand(0.05, 0.8), windows: many(14, () => [rand(0.1, 0.82), rand(0.1, 0.85)]) });
  const houses = many(190, (i) => house((i % 2 ? 1 : -1) * rand(0.57, 1.7), Math.pow(8, rand(-0.35, 0.95)), rand(0.05, 0.12), rand(0.035, 0.13)));
  // two unbroken rows along the far bank, placed by where they end up on screen (u: -0.5 to 0.5)
  [[0.085, 1], [0.05, 1.12]].forEach(([tall, near]) => {
    for (let u = -0.56; u < 0.56;) {
      const w = rand(0.025, 0.065), mid = u + w / 2;
      const d = Math.max(1.02, Math.min(8, 0.59 / Math.abs(mid))) / near;
      houses.push(house(mid * d, d, w * d, rand(0.3, 1) * tall * d));
      u += w + rand(0, 0.006);
    }
  });
  // neighbourhoods covering the rest of both banks, seen only while we are in the air
  // (negative depth = ground the camera flies over before it lands)
  const bankX = (d) => (Math.random() < 0.5 ? -1 : 1) * (0.57 + Math.pow(Math.random(), 1.25) * Math.max(1.6, (d + 7) * 0.55));
  for (let i = 0; i < 1100; i++) {
    const d = rand(-6.6, 9);
    const block = house(bankX(d), d, rand(0.05, 0.14), rand(0.02, 0.08));
    block.windows.length = 7;
    block.lit = rand(-0.2, 0.45); // already glowing when seen from the sky
    houses.push(block);
  }
  houses.sort((a, b) => b.d - a.d);
  const streetLamps = many(2600, (i) => {
    const d = rand(-6.8, 20);
    // every fifth lamp lines the riverfront
    return { X: i % 5 ? bankX(d) : (i % 2 ? 0.55 : -0.55), d, a: rand(0.3, 0.85) };
  });
  const diyas = many(130, () => ({ x: rand(-0.48, 0.48), d: Math.pow(8, rand(-0.3, 0.9)), lit: rand(0.05, 0.9) }));
  const lanterns = many(34, () => ({ x: rand(-0.8, 0.8), d: Math.pow(8, rand(-0.1, 0.95)), y: rand(0.08, 0.6) }));
  const mist = many(46, () => ({ x: rand(-1, 1), d: Math.pow(8, rand(0.15, 1)), y: rand(0.45, 1.25), r: rand(0.35, 0.8) }));
  const ripples = many(520, () => ({ x: rand(-0.5, 0.5), d: rand(-6, 8), w: rand(0.015, 0.06), p: rand(0, 6.28) }));
  const stars = many(90, () => [Math.random(), Math.random()]);

  function blob(inner, outer) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    const glow = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    glow.addColorStop(0, inner); glow.addColorStop(1, outer);
    g.fillStyle = glow; g.fillRect(0, 0, 64, 64);
    return c;
  }
  const lamp = blob('rgba(255,214,140,1)', 'rgba(255,140,30,0)');
  const cloud = blob('rgba(168,184,224,0.55)', 'rgba(168,184,224,0)');

  // where the camera is at time t (0 to 1); at t = 1 it matches the landed scene exactly
  function camera(t, H, horizonY) {
    const e = t * t * (3 - 2 * t);
    return {
      e,
      z: Math.pow(8, 1 - e) - 1,                        // distance still to travel
      height: H * 1.6 * Math.pow(1 - e, 1.5),           // camera height
      hz: H * 0.1 + (horizonY - H * 0.1) * e * e        // the view tilts up as we descend
    };
  }

  // houses on both banks, windows waking one by one
  function city(g, t, alpha, view) {
    const { W, H, horizonY } = view;
    const { z, height, hz } = camera(t, H, horizonY);
    for (const b of houses) {
      if (b.d + z < 0.14) continue;
      const k = 1 / (b.d + z), x = W / 2 + b.X * W * k, y = hz + height * k, w = b.w * W * k, h = b.h * H * k;
      if (x + w < 0 || x - w > W || y - h > H) continue;
      g.globalAlpha = alpha;
      g.fillStyle = b.d > 2.5 ? '#111c36' : '#0a1122';
      g.fillRect(x - w / 2, y - h, w, h);
      if (height > b.h * H) {                          // roofs, visible only from above
        const k2 = 1 / (b.d + z + 0.22), x2 = W / 2 + b.X * W * k2, y2 = hz + (height - b.h * H) * k2, w2 = b.w * W * k2;
        g.fillStyle = '#1b2a4c';
        g.beginPath();
        g.moveTo(x - w / 2, y - h); g.lineTo(x + w / 2, y - h);
        g.lineTo(x2 + w2 / 2, y2); g.lineTo(x2 - w2 / 2, y2);
        g.closePath(); g.fill();
      }
      const on = clamp((t - b.lit) * 5);
      if (!on) continue;
      g.globalAlpha = alpha * on * 0.85;
      g.fillStyle = '#ffc56a';
      const pw = Math.max(1, Math.min(3, w * 0.08)), ph = Math.max(1, Math.min(3.5, h * 0.08));
      for (const [wx, wy] of b.windows) g.fillRect(x - w / 2 + wx * w, y - h + wy * h, pw, ph);
    }
    g.globalAlpha = 1;
  }

  // t runs 0 to 1. alpha lets the flight dissolve into the real scene.
  function draw(ctx, t, alpha, view) {
    const { W, H, horizonY, bridge, moon, clock } = view;
    const { e, z, height, hz } = camera(t, H, horizonY);
    const put = (x, y, d) => {
      const s = 1 / (d + z);
      return d + z < 0.14 ? null : [W / 2 + x * W * s, hz + (height - y * H) * s, s];
    };
    const glow = (img, x, y, size, a) => {
      if (a <= 0.01) return;
      ctx.globalAlpha = alpha * Math.min(1, a);
      ctx.drawImage(img, x - size / 2, y - size / 2, size, size);
    };

    ctx.save();
    ctx.globalAlpha = alpha;
    const sky = ctx.createLinearGradient(0, 0, 0, Math.max(1, hz));
    sky.addColorStop(0, '#02050d'); sky.addColorStop(0.6, '#0b1730'); sky.addColorStop(1, '#2b3d63');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, hz);
    const water = ctx.createLinearGradient(0, hz, 0, H);
    water.addColorStop(0, '#22365a'); water.addColorStop(0.25, '#0a1730'); water.addColorStop(1, '#02050c');
    ctx.fillStyle = water; ctx.fillRect(0, hz, W, H - hz);

    ctx.fillStyle = '#ffe6c4';
    for (const [x, y] of stars) ctx.fillRect(x * W, y * hz, 1.3, 1.3);
    if (moon) ctx.drawImage(moon.canvas, moon.x - moon.pad, moon.y - moon.pad + (hz - horizonY) * 0.08, moon.pad * 2, moon.pad * 2);

    // river banks meet at the vanishing point
    if (height > 1) {
      const reach = 0.53 * W * (H - hz) / height;
      ctx.fillStyle = '#050914';
      for (const side of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(W / 2, hz);
        ctx.lineTo(W / 2 + side * reach, H);
        ctx.lineTo(W / 2 + side * Math.max(reach, W), H);
        ctx.lineTo(side < 0 ? 0 : W, hz); ctx.closePath(); ctx.fill();
      }
    }

    // moonlight catching the ripples, so the water rushes past underneath
    ctx.fillStyle = '#8fa9d8';
    for (const r of ripples) {
      const p = put(r.x, 0, r.d);
      if (!p || p[1] > H || height < H * 0.04) continue;
      ctx.globalAlpha = alpha * (0.12 + 0.3 * Math.max(0, Math.sin(clock * 2 + r.p))) * (1 - Math.abs(r.x));
      ctx.fillRect(p[0] - r.w * W * p[2] / 2, p[1], r.w * W * p[2], Math.min(3, 0.6 + p[2]));
    }

    ctx.fillStyle = '#ffbe62';
    const airborne = clamp(height / (H * 0.3));
    for (const l of streetLamps) {
      if (l.d + z < 0.14) continue;
      const k = 1 / (l.d + z), x = W / 2 + l.X * W * k, y = hz + height * k;
      if (x < 0 || x > W || y > H) continue;
      const size = Math.max(1, Math.min(3, 1 + k * 4));
      ctx.globalAlpha = alpha * l.a * airborne;
      ctx.fillRect(x, y, size, size);
    }
    city(ctx, t, alpha, view);

    // bridge and its reflection, still unlit
    const b = put(0, 0, 1);
    if (b && bridge) {
      const [x, y, s] = b, w = W * s, h = horizonY * s;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * 0.14; ctx.drawImage(bridge, x - w / 2, y - h, w, h);
      ctx.save(); ctx.translate(0, y * 2); ctx.scale(1, -1);
      ctx.globalAlpha = alpha * 0.05; ctx.drawImage(bridge, x - w / 2, y - h, w, h);
      ctx.restore();
      ctx.globalCompositeOperation = 'source-over';
    }

    ctx.globalCompositeOperation = 'lighter';
    for (const d of diyas) {
      const p = put(d.x, 0, d.d);
      if (!p) continue;
      const size = Math.min(60, 4 + W * 0.04 * p[2]), a = clamp((t - d.lit) * 6) * clamp(height / (H * 0.3)); // gone before they can bunch up at the horizon
      glow(lamp, p[0], p[1], size, a);
      glow(lamp, p[0], p[1] + size * 0.45, size * 0.5, a * 0.35);
    }
    for (const l of lanterns) {
      const p = put(l.x, l.y + Math.sin(clock + l.d * 9) * 0.01, l.d);
      if (p) glow(lamp, p[0], p[1], Math.min(90, 5 + W * 0.07 * p[2]), clamp(t * 3) * clamp((l.d + z - 0.14) * 3));
    }
    ctx.globalCompositeOperation = 'source-over';

    // the haze we fly out of
    for (const m of mist) {
      const p = put(m.x, m.y, m.d);
      if (p) glow(cloud, p[0], p[1], Math.min(W * 2.4, m.r * W * 2.6 * p[2]), clamp((m.d + z - 0.14) * 1.4) * (1 - e) * 0.6);
    }
    const veil = 1 - clamp(t / 0.22);
    if (veil) {
      ctx.globalAlpha = alpha * veil * 0.92;
      ctx.fillStyle = '#7886ad'; ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  }

  return { draw, city, camera };
};