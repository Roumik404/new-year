/*
 * The ending: the letter turns to sparks, the sparks weave a lantern with the photo inside,
 * and it floats up among other lanterns. Silent fireworks, no bangs.
 *   const finale = createFinale(canvas);
 *   finale.start({ photo, flower, rects, from });   finale.stop();
 */
window.createFinale = function (canvas) {
  'use strict';

  const { TAU, rand, clamp, smooth, reduced, speed } = window.Lights;
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, t = 0, last = 0, run = 0, big, small, sparks = [], others = [], bursts = [], nextBurst = 0;

  // the paper shape, in a box w x h centred on 0,0
  function shape(g, w, h) {
    g.beginPath();
    g.moveTo(-w * 0.3, h * 0.5);
    g.bezierCurveTo(-w * 0.42, h * 0.22, -w * 0.5, -h * 0.02, -w * 0.5, -h * 0.17);
    g.bezierCurveTo(-w * 0.5, -h * 0.61, w * 0.5, -h * 0.61, w * 0.5, -h * 0.17);
    g.bezierCurveTo(w * 0.5, -h * 0.02, w * 0.42, h * 0.22, w * 0.3, h * 0.5);
    g.closePath();
  }

  function paint(h, picture, isFlower) {
    const w = h * 0.8, c = document.createElement('canvas'), k = 2;
    c.width = Math.ceil(w * k); c.height = Math.ceil(h * k);
    const g = c.getContext('2d');
    g.scale(k, k); g.translate(w / 2, h / 2);
    shape(g, w, h); g.save(); g.clip();
    const paper = g.createLinearGradient(0, -h / 2, 0, h / 2);
    paper.addColorStop(0, '#8e2f12'); paper.addColorStop(0.6, '#e9812a'); paper.addColorStop(1, '#ffe39a');
    g.fillStyle = paper; g.fillRect(-w / 2, -h / 2, w, h);
    if (picture) {
      // the flower sits in the middle; a photo fills the lantern
      const fit = isFlower ? (w * 0.72) / picture.width : Math.max(w / picture.width, h * 0.86 / picture.height);
      const pw = picture.width * fit, ph = picture.height * fit;
      g.drawImage(picture, -pw / 2, isFlower ? -ph / 2 : -h * 0.48, pw, ph);
    }
    // firelight from below, shade at the edges, so it reads as lit paper
    const fire = g.createLinearGradient(0, h * 0.02, 0, h / 2);
    fire.addColorStop(0, 'rgba(255,150,40,0)'); fire.addColorStop(1, 'rgba(255,215,110,0.92)');
    g.fillStyle = fire; g.fillRect(-w / 2, 0, w, h / 2);
    const edge = g.createRadialGradient(0, -h * 0.06, w * 0.24, 0, 0, h * 0.58);
    edge.addColorStop(0, 'rgba(120,35,5,0)'); edge.addColorStop(1, 'rgba(120,35,5,0.75)');
    g.fillStyle = edge; g.fillRect(-w / 2, -h / 2, w, h);
    g.strokeStyle = 'rgba(255,225,160,0.2)'; g.lineWidth = 1;
    for (const x of [-0.62, -0.3, 0.3, 0.62]) { g.beginPath(); g.ellipse(0, -h * 0.05, Math.abs(x) * w / 2, h * 0.55, 0, 0, TAU); g.stroke(); }
    g.restore();
    shape(g, w, h); g.strokeStyle = '#ffd58a'; g.lineWidth = 1.6; g.stroke();
    g.fillStyle = '#fff6c9'; g.beginPath(); g.ellipse(0, h * 0.485, w * 0.2, h * 0.018, 0, 0, TAU); g.fill();
    return { c, w, h };
  }

  function glow(x, y, r, a) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(255,170,60,${a})`); g.addColorStop(1, 'rgba(255,130,30,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  function size() {
    const dpr = Math.min(window.devicePixelRatio || 1, speed.weak ? 1.25 : 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function start({ photo, flower, rects, from }) {
    size();
    canvas.parentElement.classList.remove('departing', 'departed');
    // copy the photo now, so it stays with this lantern
    let picture = photo;
    if (!picture) {
      picture = document.createElement('canvas');
      window.Flowers.portrait(picture, flower[0], flower[1], 200);
    }
    const h = Math.min(H * 0.42, W * 0.9);
    big = paint(h, picture, !photo);
    small = paint(96, null);
    const count = speed.weak ? 260 : 620;
    sparks = reduced ? [] : Array.from({ length: count }, (_, i) => {
      const r = rects[i % rects.length] || from;
      const a = rand(0, TAU), edge = i % 3 ? 1 : Math.sqrt(Math.random());
      return {
        x: r.left + rand(0, r.width), y: r.top + rand(0, r.height),
        // where it ends up on the lantern
        tx: Math.cos(a) * big.w * 0.46 * edge * (Math.sin(a) > 0 ? 1 - Math.sin(a) * 0.35 : 1), ty: Math.sin(a) * h * 0.47 * edge,
        wait: rand(0.15, 1.1), swirl: rand(30, 130) * (i % 2 ? 1 : -1), s: rand(1, 2.6), hue: rand(28, 48)
      };
    });
    others = Array.from({ length: speed.weak ? 12 : 26 }, (_, i) => ({
      x: rand(0.03, 0.97), y: rand(0, 1), z: rand(0.3, 1), wait: 2.8 + i * 0.12, phase: rand(0, TAU)
    }));
    bursts = []; nextBurst = 3.4;
    t = reduced ? 12 : 0; last = 0;
    const mine = ++run;
    requestAnimationFrame(function frame(now) {
      if (mine !== run) return;
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
      last = now; t += dt;
      draw(dt);
      requestAnimationFrame(frame);
    });
  }

  function draw(dt) {
    ctx.clearRect(0, 0, W, H);
    const clock = reduced ? 0 : t;

    // quiet fireworks, far behind
    ctx.globalCompositeOperation = 'lighter';
    if (!reduced && (nextBurst -= 0) <= t) {
      nextBurst = t + rand(0.8, 1.7);
      bursts.push({ x: rand(0.1, 0.9) * W, y: rand(0.08, 0.45) * H, r: rand(40, 90), age: 0, hue: rand(18, 48) });
    }
    bursts = bursts.filter((b) => (b.age += dt) < 1.6);
    for (const b of bursts) {
      const out = b.r * (1 - Math.pow(1 - b.age / 1.6, 3));
      ctx.strokeStyle = `hsla(${b.hue},100%,68%,${0.75 * (1 - b.age / 1.6)})`;
      ctx.lineWidth = 1.2; ctx.beginPath();
      for (let i = 0; i < 36; i++) {
        const a = i / 36 * TAU, inner = out * (i % 2 ? 0.8 : 0.55), outer = out * (i % 2 ? 1 : 0.72), drop = b.age * b.age * 9;
        ctx.moveTo(b.x + Math.cos(a) * inner, b.y + Math.sin(a) * inner + drop);
        ctx.lineTo(b.x + Math.cos(a) * outer, b.y + Math.sin(a) * outer + drop);
      }
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';

    // the other lanterns
    for (const o of others) {
      const age = reduced ? 9 : t - o.wait;
      if (age < 0) continue;
      const s = 30 + o.z * 46;
      let y = reduced ? o.y * H : H + s - age * (18 + o.z * 30);
      if (y < -s) { y = H + s; o.wait = t; o.x = rand(0.03, 0.97); }
      const x = o.x * W + Math.sin(clock * 0.7 + o.phase) * 14 * o.z;
      ctx.globalAlpha = 0.35 + o.z * 0.55;
      glow(x, y, s * 0.8, 0.35);
      ctx.drawImage(small.c, x - s * 0.4, y - s * 0.5, s * 0.8, s);
    }
    ctx.globalAlpha = 1;

    // the one with their picture: woven from the bottom up, then it rises
    const made = reduced ? 1 : smooth((t - 1.6) / 1.7);
    const rise = reduced ? 1 : smooth((t - 3.3) / 4);
    const cx = W / 2 + Math.sin(clock * 0.6) * 7 * rise;
    const depart = reduced ? 0 : smooth((t - 8.5) / 7);
    if (reduced || depart > 0) canvas.parentElement.classList.add('departing');
    if (reduced || depart >= 1) canvas.parentElement.classList.add('departed');
    const cy = H * (0.52 - 0.06 * rise) + Math.sin(clock * 0.9) * 6 * rise - depart * (H + big.h);
    const lanternAlpha = 1 - smooth((depart - 0.7) / 0.3);
    if (made > 0 && lanternAlpha > 0) {
      ctx.save();
      ctx.globalAlpha = lanternAlpha;
      glow(cx, cy + big.h * 0.2, big.h * 0.95, 0.36 * made);
      ctx.translate(cx, cy);
      ctx.rotate(Math.sin(clock * 0.5) * 0.025 * rise * (1 - depart * 0.6));
      ctx.beginPath(); ctx.rect(-big.w, big.h / 2 - big.h * made, big.w * 2, big.h * made + 4); ctx.clip();
      ctx.globalAlpha = lanternAlpha * smooth(made * 2);
      ctx.drawImage(big.c, -big.w / 2, -big.h / 2, big.w, big.h);
      ctx.restore();
    }

    // the letter, flying into place as threads of light
    const fade = 1 - smooth((t - 2.8) / 0.9);
    if (fade > 0) {
      ctx.globalCompositeOperation = 'lighter';
      for (const p of sparks) {
        const k = smooth((t - p.wait) / 1.7), bend = Math.sin(k * Math.PI) * p.swirl;
        const x = p.x + (cx + p.tx - p.x) * k + bend;
        const y = p.y + (cy + p.ty - p.y) * k - Math.abs(bend) * 0.25;
        const len = 2 + Math.sin(k * Math.PI) * 14;
        ctx.strokeStyle = `hsla(${p.hue},100%,70%,${0.85 * fade})`;
        ctx.lineWidth = p.s;
        ctx.beginPath(); ctx.moveTo(x - len / 2, y); ctx.lineTo(x + len / 2, y + p.swirl * 0.02); ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  window.addEventListener('resize', () => {
    if (run && canvas.clientWidth && canvas.clientWidth !== W) size();
  });

  return { start, stop() { run++; } };
};