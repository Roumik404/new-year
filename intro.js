/*
 * Entry page art: one sunflower of light that gathers from stardust and slowly turns.
 * Usage: const intro = createIntro(canvas); intro.leave() when the visitor enters.
 */
window.createIntro = function (canvas) {
  'use strict';

  const ctx = canvas.getContext('2d');
  const TAU = Math.PI * 2;
  const rand = (a, b) => a + Math.random() * (b - a);
  const points = [];
  let W = 0, H = 0, start = null, leaving = 0, dots = {};

  // a, b = place on the flower's face, lift = depth
  function add(a, b, lift, color, size) {
    const angle = rand(0, TAU), far = rand(1.3, 3);
    points.push({ a, b, lift, color, size, sa: Math.cos(angle) * far, sb: Math.sin(angle) * far, delay: rand(0, 0.8), phase: rand(0, TAU) });
  }

  [[21, 1, 0], [21, 0.8, Math.PI / 21]].forEach(([count, reach, turn]) => {
    for (let p = 0; p < count; p++) {
      const angle = (p / count) * TAU + turn;
      for (let k = 0; k <= 20; k++) {
        const t = k / 20;
        for (const side of [-1, 0, 1]) {
          const radial = 0.4 + (reach - 0.4) * t;
          const across = side * 0.085 * Math.sin(Math.PI * Math.pow(t, 0.75));
          add(Math.cos(angle) * radial - Math.sin(angle) * across, Math.sin(angle) * radial + Math.cos(angle) * across,
            Math.sin(t * Math.PI) * 0.12, t > 0.72 ? '#fff0a0' : t > 0.3 ? '#ffc52e' : '#ff8f14', side ? 1 : 0.7);
        }
      }
    }
  });
  for (let i = 1; i <= 420; i++) {
    const f = Math.sqrt(i / 420), t = i * 2.399963;
    add(Math.cos(t) * f * 0.42, Math.sin(t) * f * 0.42, (1 - f * f) * 0.18,
      f > 0.86 ? '#ffd45e' : f > 0.55 ? '#b9651a' : i % 3 ? '#7a3c10' : '#e8962e', 1.2);
  }

  function dot(color) {
    if (dots[color]) return dots[color];
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const g = c.getContext('2d');
    const glow = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    glow.addColorStop(0, '#fff8e4');
    glow.addColorStop(0.16, color);
    glow.addColorStop(0.45, color + '40');
    glow.addColorStop(1, color + '00');
    g.fillStyle = glow;
    g.fillRect(0, 0, 32, 32);
    return (dots[color] = c);
  }

  function resize() {
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = W * scale; canvas.height = H * scale;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
  }

  function frame(now) {
    if (start === null) start = now;
    const time = (now - start) / 1000;
    if (leaving && now - leaving > 1500) return; // stop drawing once hidden
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';

    const short = H < 520; // phone held sideways
    const R = Math.min(W * 0.4, H * (short ? 0.13 : 0.21));
    const burst = leaving ? Math.pow((now - leaving) / 900, 2) : 0;
    const yaw = Math.sin(time * 0.5) * 0.45, spin = time * 0.07;
    for (const p of points) {
      let k = Math.max(0, Math.min(1, (time - p.delay) / 1.8));
      k = k * k * (3 - 2 * k);
      const a = p.a * Math.cos(spin) - p.b * Math.sin(spin), b = p.a * Math.sin(spin) + p.b * Math.cos(spin);
      const x = (p.sa + (a - p.sa) * k) * (1 + burst), y = (p.sb + (b - p.sb) * k) * (1 + burst);
      const z = p.lift * k;
      const px = W / 2 + (x * Math.cos(yaw) + z * Math.sin(yaw)) * R;
      const py = H * (short ? 0.44 : 0.45) + y * R * 0.92;
      const size = p.size * R * 0.06 * (0.8 + 0.2 * Math.sin(time * 3 + p.phase));
      ctx.globalAlpha = Math.min(1, time) * (0.45 + 0.4 * k);
      ctx.drawImage(dot(p.color), px - size / 2, py - size / 2, size, size);
    }
    // drifting sparkles
    ctx.strokeStyle = '#ffe6c4';
    ctx.lineWidth = 0.7;
    for (let i = 0; i < 46; i++) {
      const x = (i * 137.5) % W + Math.sin(time * 0.7 + i) * 12;
      const y = (i * 211.7 + time * (8 + (i % 7) * 4)) % H;
      const s = 2 + (i % 4);
      ctx.globalAlpha = 0.18 + 0.16 * Math.sin(time * 1.8 + i);
      ctx.beginPath();
      for (let j = 0; j < 3; j++) {
        const t = j * Math.PI / 3 + time * 0.2;
        ctx.moveTo(x - Math.cos(t) * s, y - Math.sin(t) * s);
        ctx.lineTo(x + Math.cos(t) * s, y + Math.sin(t) * s);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(frame);
  }

  window.addEventListener('resize', resize);
  resize();
  requestAnimationFrame(frame);
  return { leave() { if (!leaving) leaving = performance.now(); } };
};