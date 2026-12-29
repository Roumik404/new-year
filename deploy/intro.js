/*
 * Entry page art: a wrapped present of light, with the chosen flower as its bow.
 *   const intro = createIntro(canvas);
 *   intro.setFlower('rose', 'red');
 *   intro.show(true);        the present gathers from stardust (false = only the night sky)
 *   intro.open(stay, done);  the ribbon lets go, the lid lifts, the flower rises; stay = keep the open flower
 * Call intro.frame(dt) on every animation frame while it is on screen.
 */
window.createIntro = function (canvas) {
  'use strict';

  const { TAU, rand, clamp, smooth, reduced } = window.Lights;
  const field = window.Lights.field(canvas), { ctx } = field;
  const OPEN_TIME = reduced ? 0.35 : 2.5;

  // which part of the present a point belongs to
  const FLOWER = 0, BOX = 1, LID = 2, RIBBON = 3, TAIL = 4;
  let points = [], embers = [], dim = 1, upright = false;
  let axes = null, seat = 0, seatZ = 0, disc = [0, 0]; // how the flower sits on the lid
  let time = 0, opened = -1, stay = false, onOpen = null, present = false, card = false;

  // Sizes in flower radiuses; the lid's top is y = 0, y points up.
  const HALF = 0.86, DEEP = 0.62, TALL = 1.02, LID_H = 0.24, LIP = 0.07;

  function add(part, x, y, z, color, size, when) {
    const [r, g, b] = window.Flowers.rgb(color);
    const a = rand(0, TAU), far = rand(1.4, 3);
    points.push({
      part, x, y, z, r, g, b, size, delay: when * 0.7 + rand(0, 0.35), phase: rand(0, TAU),
      sx: Math.cos(a) * far, sy: Math.sin(a) * far, sz: rand(-1, 1),
      vx: rand(-1, 1), vy: rand(0.2, 1.4), vz: rand(-1, 1)
    });
  }

  // four sides of a box drawn as soft vertical pleats, with bright edges
  function panel(part, w, d, top, bottom, [dark, light, rim], when) {
    const step = 0.052;
    const side = (x1, z1, x2, z2) => {
      const n = Math.round(Math.hypot(x2 - x1, z2 - z1) / step), rows = Math.round((top - bottom) / 0.036);
      for (let i = 0; i <= n; i++) {
        const u = i / n, x = x1 + (x2 - x1) * u, z = z1 + (z2 - z1) * u, corner = i === 0 || i === n;
        for (let k = 0; k <= rows; k++) {
          const v = k / rows, edge = k === 0 || k === rows;
          add(part, x, bottom + (top - bottom) * v, z, corner || edge ? rim : i % 2 ? dark : light, corner || edge ? 1.6 : 1.1, when + v * 0.3);
        }
      }
    };
    side(-w, d, w, d); side(-w, -d, w, -d); side(-w, -d, -w, d); side(w, -d, w, d);
  }

  function setFlower(kind, colour) {
    const info = window.Flowers.INFO[kind];
    points = [];
    dim = info.behind;
    upright = kind === 'tulip';
    const lotus = kind === 'lotus';

    panel(BOX, HALF, DEEP, -LID_H, -LID_H - TALL, info.wrap, 0.1);
    panel(LID, HALF + LIP, DEEP + LIP, 0, -LID_H, info.wrap, 0.5);
    for (let i = 0; i < 900; i++) { // lid top
      add(LID, rand(-1, 1) * (HALF + LIP), 0, rand(-1, 1) * (DEEP + LIP), i % 3 ? info.wrap[0] : info.wrap[1], 1.1, 0.8);
    }
    // satin ribbon, over the lid and down each side
    const satin = (w) => (Math.abs(w) > 0.95 ? '#fff3dc' : Math.abs(w) > 0.4 ? '#e9c98d' : '#c79f62');
    for (let s = -7; s <= 7; s++) {
      const w = s / 7, off = w * 0.12, size = Math.abs(s) === 7 ? 1.5 : 1.15;
      for (let k = 0; k <= 80; k++) {
        const v = k / 80, y = -v * (LID_H + TALL), lip = v < LID_H / (LID_H + TALL) ? LIP : 0;
        add(RIBBON, off, y, DEEP + lip + 0.012, satin(w), size, 0.7 + v * 0.4);
        if (k % 2) { add(RIBBON, HALF + lip + 0.012, y, off, satin(w), size, 0.7 + v * 0.4); add(RIBBON, -HALF - lip - 0.012, y, off, satin(w), size, 0.7 + v * 0.4); }
      }
      for (let k = 0; k <= 60; k++) {
        const u = (k / 60) * 2 - 1;
        add(RIBBON, off, 0.012, u * (DEEP + LIP), satin(w), size, 0.9);
        add(RIBBON, u * (HALF + LIP), 0.012, off, satin(w), size, 0.9);
      }
      for (const dir of [-1, 1]) for (let k = 0; k <= 84; k++) { // two loose tails curling over the front
        const u = k / 84;
        add(TAIL, dir * (0.1 + 0.62 * u + 0.05 * Math.sin(u * 9)) + off * 0.55, 0.06 - 0.95 * u * u - 0.03 * Math.sin(u * 11),
          DEEP + LIP + 0.09 + 0.07 * Math.sin(u * 7), satin(w), size, 1 + u * 0.3);
      }
    }

    // the flower sits on the lid where a bow would be
    const { n, u, v } = upright ? window.Flowers.basis(0, 1, 0.3) : lotus ? window.Flowers.basis(0, 0.74, 0.66) : window.Flowers.basis(0, 0.3, 1);
    const R = upright ? 1.02 : 1;
    // it turns around its own axis while drawing, so keep its local place
    window.Flowers.build(kind, colour, R, 1.75, (a, b, lift, color, size, when) => {
      add(FLOWER, 0, 0, 0, color, size * 1.25, 0.2 + when);
      Object.assign(points[points.length - 1], { fa: a, fb: b, lift });
    });
    axes = { n, u, v };
    seat = upright ? 0 : lotus ? 0.12 : 0.62;
    seatZ = upright || lotus ? 0.05 : 0.42;
    disc = info.disc;
    embers = Array.from({ length: 420 }, () => ({ a: rand(0, TAU), r: rand(0, 0.5), v: rand(1.2, 3.4), at: rand(0.35, 1.5), life: rand(0.7, 1.5), p: rand(0, TAU) }));
  }
  const eased = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);

  function frame(dt) {
    time += dt;
    if (opened >= 0) {
      opened += dt;
      if (onOpen && opened >= OPEN_TIME) { const then = onOpen; onOpen = null; then(); }
    }
    draw();
  }

  function draw() {
    const { w, h, scale } = field;
    window.Lights.backdrop(ctx, w, h);
    if (present) drawPresent(w, h, scale);
    window.Lights.drift(ctx, w, h, scale);
  }

  function drawPresent(w, h, scale) {
    const cssH = h / scale, cssW = w / scale;
    const T = Math.max(0, opened);                    // seconds since the ribbon was pulled
    const gone = reduced ? smooth(T / 0.35) : smooth((T - 0.9) / 1.3); // the box fades as the flower takes over
    const rise = reduced ? (stay ? gone : 0) : smooth((T - 0.35) / 1.9);
    const short = cssH < 520;                         // phone held sideways
    // room for the art between the name above and the title below
    const R = (card ? Math.min(cssW * 0.3, cssH * 0.29) : Math.min(cssW * 0.31, (cssH - (short ? 50 : 330)) / 3.15, 200)) * scale;
    const cx = w * (short && !card ? 0.72 : 0.5), topY = h * (card ? 0.59 : short ? 0.58 : 0.485) - R * (upright ? 0.0 : 0.12); // where the lid's top centre is
    const pitch = 0.34, cp = Math.cos(pitch), sp = Math.sin(pitch);
    const sway = reduced ? -0.3 : -0.3 + Math.sin(time * 0.45) * 0.2;
    const cs = Math.cos(sway), sn = Math.sin(sway);

    const project = (x, y, z) => {
      const rx = x * cs + z * sn, rz = -x * sn + z * cs;
      const depth = rz * cp + y * sp, f = 7 / (7 - depth);
      return [cx + rx * R * f, topY - (y * cp - rz * sp) * R * f, depth, f];
    };

    field.clear();
    const wave = reduced ? 0 : Math.sin(time * 1.1) * 0.02;
    const grow = 1 + rise * (upright ? 0.3 : 0.42);
    const spin = reduced ? 0 : upright ? time * 0.25 : time * 0.07 + (rise * rise * (3 - 2 * rise)) * 1.6;
    const cSpin = Math.cos(spin), sSpin = Math.sin(spin);
    // opened, it settles where the box was, clear of the name
    const fy = seat + wave - rise * (upright ? 0.95 : 0.3), { n, u, v } = axes;
    const breath = reduced ? 1 : 1 + 0.012 * Math.sin(time * 1.6);

    // the flower hides the part of the present behind it
    const shadeAt = disc[0] * grow, [dx, dy, , df] = project(n[0] * shadeAt, fy + n[1] * shadeAt, n[2] * shadeAt + seatZ);
    const shade2 = Math.pow(disc[1] * grow * R * df * 0.97, 2);

    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      let x = p.x, y = p.y, z = p.z, light = 1, back = false;

      if (p.part === FLOWER) {
        const a = (p.fa * cSpin - p.fb * sSpin) * grow * breath, b = (p.fa * sSpin + p.fb * cSpin) * grow * breath, l = p.lift * grow;
        x = u[0] * a + v[0] * b + n[0] * l;
        y = fy + u[1] * a + v[1] * b + n[1] * l;
        z = u[2] * a + v[2] * b + n[2] * l;
        back = z < -0.06;
        z += seatZ;
      } else if (opened >= 0) {
        if (gone >= 1) continue;
        light = 1 - gone;
        if (!reduced) {
          if (p.part === TAIL || p.part === RIBBON) {   // the ribbon slips loose and falls away
            const t = eased((T - p.phase * 0.03) / 1.1);
            x += (Math.sign(x || p.vx) * 0.75 + p.vx * 0.2) * t; y += (-0.75 * t + 0.25 * Math.sin(t * 3)) * t; z += p.vz * 0.25 * t;
            light *= 1 - t;
          } else if (p.part === LID) {                  // the lid lifts, tips back and turns to stardust
            const t = eased((T - 0.25) / 1.3), s = smooth((T - 0.6) / 1.1), tip = t * 0.55, zz = z + DEEP;
            const y2 = y * Math.cos(tip) + zz * Math.sin(tip), z2 = zz * Math.cos(tip) - y * Math.sin(tip) - DEEP;
            y = y2 + t * 0.55 + p.vy * s * 0.8; z = z2 - t * 0.4 + p.vz * s * 0.5; x += p.vx * s * 0.7;
            light *= 1 - s;
          } else {
            const s = smooth((T - 1.0) / 1.3);
            y += p.vy * s * 0.5; x += p.vx * s * 0.4;
          }
        }
      }

      // gathering from stardust
      const k = reduced ? 1 : smooth((time - p.delay) / 1.5);
      if (k < 1) { x = p.sx + (x - p.sx) * k; y = p.sy + (y - p.sy) * k; z = p.sz + (z - p.sz) * k; }

      const rx = x * cs + z * sn, rz = z * cs - x * sn, depth = rz * cp + y * sp, f = 7 / (7 - depth);
      const px = cx + rx * R * f, py = topY - (y * cp - rz * sp) * R * f;
      if (p.part !== FLOWER) {
        // far sides of the box stay faint, and the flower casts a little shade
        light *= clamp(0.62 + depth * 0.62, 0.1, 1);
        if (k === 1 && (px - dx) * (px - dx) + (py - dy) * (py - dy) < shade2) light *= 0.14;
      } else {
        light = back ? dim : 1;
      }
      light *= (0.84 + 0.16 * Math.sin(time * 3 + p.phase)) * (0.35 + 0.65 * k) * clamp(time * 1.4, 0, 1);
      const tint = k < 0.4 ? 1 - k / 0.4 : 0;
      field.dot(px, py, p.size * scale * f * clamp(R / (120 * scale), 0.75, 1.35),
        (p.r + (255 - p.r) * tint) * light, (p.g + (226 - p.g) * tint) * light, (p.b + (190 - p.b) * tint) * light);
    }

    // light pouring out of the open box
    if (T > 0 && !reduced) {
      for (const e of embers) {
        const t = (T - e.at) / e.life;
        if (t <= 0 || t >= 1) continue;
        const r = e.r + t * 0.9, [px, py] = project(Math.cos(e.a + t) * r, -0.2 + e.v * t * (1.4 - 0.4 * t), Math.sin(e.a + t) * r * 0.7);
        const light = Math.sin(Math.PI * t) * (0.65 + 0.35 * Math.sin(time * 14 + e.p));
        field.dot(px, py, 2.6 * scale, 255 * light, 222 * light, 150 * light);
      }
      const beam = Math.sin(Math.PI * clamp((T - 0.3) / 2, 0, 1));
      if (beam > 0.01) {
        const glow = ctx.createRadialGradient(cx, topY, 0, cx, topY, R * 2.8);
        glow.addColorStop(0, `rgba(255,214,140,${0.5 * beam})`);
        glow.addColorStop(0.4, `rgba(255,180,90,${0.16 * beam})`);
        glow.addColorStop(1, 'rgba(255,170,80,0)');
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, w, h);
      }
    }
    field.show(1);
  }

  function resize() {
    const fine = card ? 2.4 : 1; // a small card is drawn large and shrunk, or it would blow out
    field.resize((canvas.clientWidth || window.innerWidth) * fine, (canvas.clientHeight || window.innerHeight) * fine);
  }
  function show(withPresent) {
    present = withPresent; time = 0; opened = -1; onOpen = null; stay = false;
    resize();
  }
  function open(keep, then) {
    if (opened >= 0) return;
    opened = 0; stay = keep; onOpen = then;
    time = Math.max(time, 3); // a quick tap skips the gathering
  }
  // one finished picture, for the form cards
  function still() { card = true; show(true); time = 5; draw(); }

  resize();
  return { setFlower, show, open, still, frame, resize, cancel() { onOpen = null; } };
};
