/*
 * A bouquet made of thousands of points of light, in real 3D, over the shared night sky.
 *   const bouquet = createBouquet(canvas, { onCaption, onDone });
 *   bouquet.setFlower('rose', 'mixed');
 *   bouquet.start();            gathers from stardust and plays the camera moves
 *   bouquet.dissolve(done);     drifts apart into the night, then calls done
 *   bouquet.gather();           the finished bouquet drifts back together
 *   bouquet.clear();            only the night sky, for the letter
 * Call bouquet.frame(dt) on every animation frame while it is on screen.
 */
window.createBouquet = function (canvas, hooks) {
  'use strict';

  const { TAU, rand, clamp, smooth, reduced } = window.Lights;
  const field = window.Lights.field(canvas), { ctx } = field;
  const END = 17, DISSOLVE = reduced ? 0.6 : 2.6, GATHER = reduced ? 0.5 : 1.5;

  let points = [], heads = [], info = null;
  let time = 0, shot = -1, done = false, empty = true;
  let apart = 0, apartDir = 0, onApart = null; // 0 = whole, 1 = gone
  let drag = 0, dragFrom = null, card = false;

  // ------------------------------------------------------------
  // Flower positions: x, y, z, radius  (y points up, z towards you)
  // ------------------------------------------------------------
  const HEADS = [
    [0.00, 1.22, 0.62, 0.40],
    [-0.62, 1.30, 0.34, 0.33],
    [0.62, 1.32, 0.34, 0.33],
    [-0.30, 1.80, 0.16, 0.33],
    [0.36, 1.82, 0.12, 0.33],
    [-0.92, 1.66, -0.12, 0.27],
    [0.94, 1.68, -0.12, 0.27],
    [0.02, 2.16, -0.22, 0.29]
  ];

  // ------------------------------------------------------------
  // BUILD THE POINT CLOUD
  // ------------------------------------------------------------
  // head = which flower the point belongs to (-1 = none)
  function add(x, y, z, color, size, delay, head, glint) {
    const [r, g, b] = window.Flowers.rgb(color);
    const a = rand(0, TAU), c = Math.acos(rand(-1, 1)), d = Math.cbrt(Math.random());
    const out = Math.atan2(z, x) + rand(-0.7, 0.7), far = rand(0.35, 1.5);
    points.push({
      x, y, z, r, g, b,
      size, delay: reduced ? -9 : delay + rand(0, 0.35), head: head === undefined ? -1 : head,
      glint: !!glint, phase: rand(0, TAU),
      // where it floats before it finds its place
      sx: Math.sin(c) * Math.cos(a) * d * 1.9,
      sy: 0.8 + Math.cos(c) * d * 1.1,
      sz: Math.sin(c) * Math.sin(a) * d * 1.4,
      // where it drifts when the bouquet lets go: outward and up, the top leaving first
      ox: Math.cos(out) * far, oy: rand(0.5, 1.7), oz: Math.sin(out) * far * 0.8,
      wait: clamp(0.34 - y * 0.14, 0, 0.42) + rand(0, 0.16)
    });
  }

  function buildWrap([dark, light, rim]) {
    // upper cone: dotted pleats opening towards the flowers
    const pleats = 84;
    for (let i = 0; i < pleats; i++) {
      const a = (i / pleats) * TAU;
      const front = Math.max(0, Math.cos(a - Math.PI / 2)); // lower edge at the front
      const top = 1.28 - front * 0.42 + 0.09 * Math.sin(a * 7);
      for (let k = 0; k <= 46; k++) {
        const u = k / 46;
        const rad = 0.09 + 0.93 * Math.pow(u, 0.92) + 0.025 * Math.sin(a * 14) * u;
        add(Math.cos(a) * rad, u * top, Math.sin(a) * rad * 0.66,
          k > 43 ? rim : (i % 2 ? dark : light), k > 43 ? 1.5 : 1, 0.8 + u * 0.8);
      }
    }
    for (let i = 0; i < 520; i++) { // scalloped gold rim
      const a = (i / 520) * TAU;
      const front = Math.max(0, Math.cos(a - Math.PI / 2));
      const top = 1.29 - front * 0.42 + 0.09 * Math.sin(a * 7);
      add(Math.cos(a) * 1.02, top, Math.sin(a) * 0.68, '#ffcf8a', 1.3, 1.7, -1, i % 23 === 0);
    }
    // lower skirt below the ribbon
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * TAU;
      for (let k = 0; k <= 26; k++) {
        const u = k / 26;
        const rad = 0.09 + 0.34 * u;
        add(Math.cos(a) * rad, -u * 0.72 - (k === 26 ? 0.03 * Math.sin(a * 8) : 0), Math.sin(a) * rad * 0.66,
          k > 24 ? rim : (i % 2 ? dark : light), 1, 0.9 + u * 0.5);
      }
    }
  }

  function buildBow() {
    const z = 0.2;
    const strands = 11;
    for (let s = 0; s < strands; s++) {
      const w = s / (strands - 1) - 0.5; // position across the ribbon
      const edge = s === 0 || s === strands - 1;
      const color = edge ? '#fff3dc' : '#d9b784';
      for (const side of [-1, 1]) {
        for (let k = 0; k < 120; k++) { // loop
          const a = (k / 120) * TAU;
          const out = (1 - Math.cos(a)) / 2;
          add(side * out * 0.62, Math.sin(a) * (0.2 + w * 0.12) * (0.35 + out) + out * 0.07,
            z + Math.sin(a / 2) * 0.12 + w * 0.05, color, edge ? 1.4 : 1, 3.5 + k / 240, -1, k % 41 === 0);
        }
        for (let k = 0; k < 80; k++) { // tail
          const u = k / 80;
          add(side * (0.03 + u * 0.33 + w * (0.07 + u * 0.1)), -u * 0.68 + (k > 72 ? Math.abs(w) * 0.12 : 0),
            z + 0.06 + u * 0.14, color, edge ? 1.4 : 1, 3.8 + u * 0.7);
        }
      }
    }
    for (let i = 0; i < 260; i++) { // knot
      const a = rand(0, TAU), r = Math.sqrt(Math.random()) * 0.085;
      add(Math.cos(a) * r, Math.sin(a) * r * 1.2, z + 0.1, '#fff6dc', 1.3, 3.5);
    }
  }

  function buildHead(index, kind, colour) {
    const [cx, cy, cz] = HEADS[index], R = HEADS[index][3] * (kind === 'tulip' ? 1 : kind === 'lotus' ? 1.12 : 1);
    const [sideways, updown, up, out] = info.axis;
    const { n, u, v } = window.Flowers.basis(cx * sideways, (cy - 1.45) * updown + up, cz * 0.4 + out);
    const base = kind === 'tulip' ? R * 0.7 : kind === 'lotus' ? R * 0.3 : 0; // where the stem meets the flower
    const delay = 1.9 + index * 0.22;
    const place = (a, b, lift) => [
      cx + u[0] * a + v[0] * b + n[0] * (lift - base),
      cy + u[1] * a + v[1] * b + n[1] * (lift - base),
      cz + u[2] * a + v[2] * b + n[2] * (lift - base)];
    window.Flowers.build(kind, colour === 'mixed' ? window.Flowers.MIX[index] : colour, R, kind === 'rose' ? 0.8 : 1, (a, b, lift, color, size, when, glint) => {
      const [x, y, z] = place(a, b, lift);
      add(x, y, z, color, size, delay + when, index, glint);
    });
    const middle = place(0, 0, info.disc[0] * R);
    heads.push([...middle, R * info.disc[1]]);
    // stem down into the wrap
    const [ex, ey, ez] = place(0, 0, 0);
    for (let k = 0; k < 70; k++) {
      const t = k / 70;
      add(ex * t * t, 0.02 + (ey - 0.02) * t, ez * t * t - 0.05, '#7fae3c', 1, 1.5 + t * 0.6);
    }
  }

  function buildLeaf(angle, height, out, length, delay) {
    const [edge, rib, vein] = info.leaf, wide = info.leafShape[1];
    length *= info.leafShape[0];
    const bx = Math.cos(angle) * out, bz = Math.sin(angle) * out * 0.66;
    const steep = wide < 0.2 ? 1.1 : 0.35; // tulip blades stand up
    const dx = Math.cos(angle) * (steep > 1 ? 0.55 : 1), dy = steep, dz = Math.sin(angle) * 0.6;
    const px = steep > 1 ? 0.9 : -Math.sin(angle) * 0.35, py = steep > 1 ? -0.3 : 0.9, pz = Math.cos(angle) * 0.25;
    const at = (t, side, color, size) => {
      const w = side * length * wide * Math.sin(Math.PI * Math.pow(t, 0.8));
      add(bx + dx * length * t + px * w, height + dy * length * t + py * w, bz + dz * length * t + pz * w, color, size, delay + t * 0.5);
    };
    for (let k = 0; k <= 44; k++) {
      const t = k / 44;
      at(t, 1, edge, 1.2); at(t, -1, edge, 1.2); at(t, 0, rib, 1);
      if (k % 6 === 3) for (let j = 1; j < 7; j++) { at(Math.min(1, t + j * 0.018), j / 8, vein, 1); at(Math.min(1, t + j * 0.018), -j / 8, vein, 1); }
    }
  }

  function buildBlossomSprigs() {
    // tiny white flowers on thin stems, like baby's breath
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * TAU + rand(-0.1, 0.1);
      const reach = rand(0.85, 1.3);
      const tx = Math.cos(a) * reach, tz = Math.sin(a) * reach * 0.6;
      const ty = rand(1.25, 2.15) - (Math.sin(a) > 0.3 ? 0.35 : 0);
      for (let k = 4; k < 26; k++) {
        const t = k / 26;
        add(tx * t, 0.3 + (ty - 0.3) * Math.sqrt(t), tz * t, '#9a8a55', 0.9, 2.2 + t * 0.8);
      }
      for (let j = 0; j < 16; j++) {
        add(tx + rand(-0.11, 0.11), ty + rand(-0.09, 0.11), tz + rand(-0.08, 0.08), '#fff4e2', j % 5 ? 1.1 : 2, 3 + rand(0, 0.5), -1, j === 0);
      }
    }
  }

  function setFlower(kind, colour) {
    info = window.Flowers.INFO[kind];
    points = []; heads = [];
    buildWrap(info.wrap);
    HEADS.forEach((_, i) => buildHead(i, kind, colour));
    [[0.15, 1.02, 0.8], [2.99, 1.04, 0.8], [0.75, 0.96, 0.6], [2.4, 0.98, 0.6], [-0.5, 1.2, 0.7], [3.65, 1.2, 0.7], [-1.2, 1.4, 0.7], [4.35, 1.4, 0.7]]
      .forEach(([a, h, len], i) => buildLeaf(a, h, 0.85, len * 0.75, 2.4 + i * 0.1));
    buildBlossomSprigs();
    buildBow();
  }

  // two orbiting rings of light
  const rings = [{ y: 0.55, rx: 1.34, tilt: 0.2, speed: 0.25 }, { y: 0.95, rx: 1.46, tilt: -0.16, speed: -0.18 }];

  // ------------------------------------------------------------
  // CAMERA: what we look at during each part of the show
  // ------------------------------------------------------------
  const SHOTS = [
    //  at     zoom  focusY pitch  turn   caption
    { at: 0.0, zoom: 0.92, fy: 0.75, pitch: 0.06, turn: -0.5 },
    { at: 1.2, zoom: 1.0, fy: 0.75, pitch: 0.06, turn: -0.2, caption: 0 },
    { at: 5.6, zoom: 2.15, fy: -0.02, pitch: 0.0, turn: 0.22, caption: 1 },
    { at: 8.6, zoom: 1.85, fy: 1.55, pitch: 0.12, turn: -0.3, caption: 2 },
    { at: 11.8, zoom: 1.12, fy: 1.45, pitch: 0.75, turn: 0.12, caption: 3 },
    { at: 15.0, zoom: 1.0, fy: 0.75, pitch: 0.08, turn: 0.0, caption: 4 }
  ];
  const FINAL = SHOTS[SHOTS.length - 1];
  const cam = {};
  const setCam = ({ zoom, fy, pitch, turn }) => Object.assign(cam, { zoom, fy, pitch, turn });
  setCam(SHOTS[0]);

  // ------------------------------------------------------------
  // DRAWING
  // ------------------------------------------------------------
  function direct(dt) {
    time += dt;
    let next = 0;
    while (next + 1 < SHOTS.length && time >= SHOTS[next + 1].at) next++;
    const target = reduced ? FINAL : SHOTS[next]; // the captions still play, the camera stays put
    const ease = 1 - Math.exp(-dt * 2.1);
    for (const k of ['zoom', 'fy', 'pitch', 'turn']) cam[k] += (target[k] - cam[k]) * ease;
    if (next !== shot) {
      shot = next;
      if (SHOTS[next].caption !== undefined) hooks.onCaption(SHOTS[next].caption);
    }
    if (!done && time >= END) { done = true; hooks.onDone(); }
  }

  function frame(dt) {
    if (!empty && apartDir) {
      apart = clamp(apart + apartDir * dt / (apartDir > 0 ? DISSOLVE : GATHER), 0, 1);
      if (apart === 1) {
        const then = onApart;
        clear();
        if (then) then();
      } else if (apart === 0) apartDir = 0;
    }
    if (!empty) direct(dt);
    draw();
    drag *= Math.exp(-dt * 0.35);
  }

  function draw() {
    const { w, h, scale } = field;
    window.Lights.backdrop(ctx, w, h);
    if (!empty) drawBouquet(w, h, scale);
    window.Lights.drift(ctx, w, h, scale);
    if (empty || card) return;
    // soft shade at the bottom so the caption is always easy to read; it melts away with the bouquet
    const dark = 0.88 * (1 - smooth(apart * 1.4)) * smooth(time * 1.2);
    const shade = ctx.createLinearGradient(0, h * 0.66, 0, h * 0.84);
    shade.addColorStop(0, 'rgba(2,5,13,0)');
    shade.addColorStop(1, `rgba(2,5,13,${dark})`);
    ctx.fillStyle = shade;
    ctx.fillRect(0, h * 0.66, w, h * 0.34);
  }

  function drawBouquet(w, h, scale) {
    // the camera leans in a little while everything lets go
    const zoom = cam.zoom * (1 + (reduced ? 0 : 0.16 * smooth(apart)));
    const unit = Math.min(w / 2.9, h * (card ? 0.92 : 0.58) / 3.1) * zoom;
    const fineness = clamp(unit / zoom / (115 * scale), 0.6, 1); // smaller bouquet, smaller points
    const midX = w / 2, midY = h * (card ? 0.49 : 0.43);
    const yaw = cam.turn + (reduced ? 0 : Math.sin(time * 0.42) * 0.2) + drag;
    const cy_ = Math.cos(yaw), sy_ = Math.sin(yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const whole = 1 - smooth(apart * 1.6); // rings and sparkles leave first

    function project(x, y, z) {
      const rx = x * cy_ + z * sy_;
      const rz = -x * sy_ + z * cy_;
      const ry = y - cam.fy;
      const depth = rz * cp + ry * sp;
      const f = 6 / (6 - depth);
      return [midX + rx * unit * f, midY - (ry * cp - rz * sp) * unit * f, depth, f];
    }

    // where each flower is on screen, so flowers in front can hide what is behind
    const bloom = reduced ? 1 : smooth((time - 2.6) / 2.4) * (1 - smooth(apart * 3));
    const discs = heads.map(([x, y, z, R]) => {
      const p = project(x, y, z);
      return { x: p[0], y: p[1], d: p[2], r2: Math.pow(R * unit * p[3], 2) };
    });

    field.clear();
    const sparkleAt = [];
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const k = smooth((time - p.delay) / 1.25);
      const loose = 1 - k;
      let x = p.sx + (p.x - p.sx) * k + Math.sin(time * 1.3 + p.phase) * 0.05 * loose;
      let y = p.sy + (p.y - p.sy) * k + Math.cos(time * 1.1 + p.phase) * 0.05 * loose;
      let z = p.sz + (p.z - p.sz) * k;
      let go = 0;
      if (apart > 0) {
        go = reduced ? apart : clamp((apart - p.wait) / 0.44, 0, 1);
        if (go >= 1) continue;
        if (!reduced && go) {
          const away = go * go * (1.6 - 0.6 * go);
          x += p.ox * away + Math.sin(time * 1.7 + p.phase) * 0.07 * go;
          y += p.oy * away;
          z += p.oz * away;
        }
      }
      // project(), written out: this runs for every point on every frame
      const rx = x * cy_ + z * sy_, rz = z * cy_ - x * sy_, ry = y - cam.fy;
      const depth = rz * cp + ry * sp, f = 6 / (6 - depth);
      const px = midX + rx * unit * f, py = midY - (ry * cp - rz * sp) * unit * f;

      let light = clamp(0.82 + depth * 0.26, 0.34, 1.05);
      light *= 0.86 + 0.14 * Math.sin(time * 3 + p.phase);
      if (k < 1) light *= (0.3 + 0.7 * k) * clamp(time * 1.6, 0, 1) * (Math.sin(time * 7 + p.phase * 5) > 0.3 ? 1 : 0.55);
      else {
        for (let j = 0; j < discs.length; j++) {
          const c = discs[j];
          if (j === p.head) {
            if (depth < c.d - 0.02) light *= 1 - (1 - info.behind) * bloom;
          } else if (depth < c.d - 0.06 && (px - c.x) * (px - c.x) + (py - c.y) * (py - c.y) < c.r2) {
            light *= 1 - 0.84 * bloom;
            break;
          }
        }
      }
      if (go) {
        light *= Math.pow(1 - go, 1.3);
        if (!reduced) light *= 0.62 + 0.38 * Math.sin(time * 11 + p.phase * 7); // twinkling decay
      }
      const tint = Math.max(k < 0.35 ? 1 - k / 0.35 : 0, reduced ? 0 : go * 0.75); // pale gold stardust before and after
      field.dot(px, py, p.size * scale * f * fineness * Math.sqrt(zoom) * 0.95,
        (p.r + (255 - p.r) * tint) * light, (p.g + (226 - p.g) * tint) * light, (p.b + (190 - p.b) * tint) * light);
      if (p.glint && k === 1) sparkleAt.push(px, py, p.phase, light);
    }

    // rings of light
    const ringIn = smooth((time - 4.4) / 2);
    if (ringIn > 0 && whole > 0.01) {
      rings.forEach((ring, n) => {
        const wide = ring.rx * (1 + smooth(apart) * 0.5);
        for (let i = 0; i < 260; i++) {
          if (i / 260 > ringIn) break;
          const a = (i / 260) * TAU + time * ring.speed;
          const [px, py, depth, f] = project(Math.cos(a) * wide, ring.y + Math.sin(a) * ring.tilt + apart * 0.5, Math.sin(a) * wide * 0.62);
          const hot = (i + n * 90) % 65 < 2;
          const light = clamp(0.7 + depth * 0.35, 0.25, 1) * (hot ? 1 : 0.62) * whole;
          field.dot(px, py, (hot ? 2.6 : 1) * scale * f, 255 * light, 214 * light, 160 * light);
        }
      });
    }

    field.show(1);

    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < sparkleAt.length; i += 4) {
      const tw = Math.sin(time * 2.4 + sparkleAt[i + 2] * 3);
      if (tw > 0.35) window.Lights.star(ctx, sparkleAt[i], sparkleAt[i + 1], (3 + 6 * tw) * scale, tw * 0.85 * Math.min(1, sparkleAt[i + 3]) * (0.25 + 0.75 * whole), '#fff3cf', time * 0.2);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  // ------------------------------------------------------------
  // CONTROL: every entry point resets everything, so nothing is ever left half dissolved
  // ------------------------------------------------------------
  function resize() {
    const fine = card ? 2.4 : 1; // a small card is drawn large and shrunk, or it would blow out
    field.resize((canvas.clientWidth || window.innerWidth) * fine, (canvas.clientHeight || window.innerHeight) * fine);
  }

  function reset(at) {
    time = at; shot = -1; done = false; empty = false;
    apart = 0; apartDir = 0; onApart = null; drag = 0; dragFrom = null;
    resize();
  }

  function start() {
    reset(0);
    setCam(reduced ? FINAL : SHOTS[0]);
    if (reduced) { apart = 0.999; apartDir = -1; } // simply fades in, already in full bloom
  }

  function gather() {
    reset(END + 1);
    setCam(FINAL);
    done = true; shot = SHOTS.length - 1;
    apart = 0.999; apartDir = -1;
    hooks.onCaption(FINAL.caption);
  }

  function dissolve(then) {
    if (empty || apartDir > 0) return; // repeat taps change nothing
    apartDir = 1; onApart = then;
  }

  function clear() { empty = true; apart = 0; apartDir = 0; onApart = null; }

  // one finished picture, for the form cards
  function still() { card = true; reset(END + 1); setCam(FINAL); draw(); }

  // drag sideways to turn the bouquet
  canvas.addEventListener('pointerdown', (e) => { dragFrom = e.clientX; });
  window.addEventListener('pointerup', () => { dragFrom = null; });
  window.addEventListener('pointercancel', () => { dragFrom = null; });
  canvas.addEventListener('pointermove', (e) => {
    if (dragFrom === null) return;
    drag += (e.clientX - dragFrom) * 0.008;
    dragFrom = e.clientX;
  });

  resize();
  return { setFlower, start, gather, dissolve, clear, still, frame, resize, cancel() { onApart = null; } };
};
