/*
 * Sunflower bouquet made of thousands of points of light, in real 3D.
 * Usage: const bouquet = createBouquet(canvas, { onCaption, onDone });
 *        bouquet.start();  then call bouquet.frame(dt) on every animation frame.
 */
window.createBouquet = function (canvas, hooks) {
  'use strict';

  const ctx = canvas.getContext('2d');
  const layer = document.createElement('canvas');
  const lctx = layer.getContext('2d');
  const bloomA = document.createElement('canvas');
  const bloomB = document.createElement('canvas');

  let W = 360, H = 640, scale = 1, image = null;
  let time = 0, shot = -1, done = false;
  let drag = 0, dragFrom = null;

  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const TAU = Math.PI * 2;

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
  const points = [];

  // head = which flower the point belongs to (-1 = none)
  function add(x, y, z, color, size, delay, head, glint) {
    const n = parseInt(color.slice(1), 16);
    const a = rand(0, TAU), b = Math.acos(rand(-1, 1)), d = Math.cbrt(Math.random());
    points.push({
      x, y, z,
      r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255,
      size, delay: delay + rand(0, 0.35), head: head === undefined ? -1 : head,
      glint: !!glint, phase: rand(0, TAU),
      // where it floats before it finds its place
      sx: Math.sin(b) * Math.cos(a) * d * 1.9,
      sy: 0.8 + Math.cos(b) * d * 1.1,
      sz: Math.sin(b) * Math.sin(a) * d * 1.4
    });
  }

  function buildWrap() {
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
          k > 43 ? '#ffd9b8' : (i % 2 ? '#c94a52' : '#ee7b68'), k > 43 ? 1.5 : 1, 0.8 + u * 0.8);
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
          k > 24 ? '#ffd9b8' : (i % 2 ? '#c94a52' : '#ee7b68'), 1, 0.9 + u * 0.5);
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

  function basis(nx, ny, nz) {
    const len = Math.hypot(nx, ny, nz);
    nx /= len; ny /= len; nz /= len;
    let ux = nz, uy = 0, uz = -nx;
    const ul = Math.hypot(ux, uz) || 1;
    ux /= ul; uz /= ul;
    return { n: [nx, ny, nz], u: [ux, uy, uz], v: [ny * uz - nz * uy, nz * ux - nx * uz, nx * uy - ny * ux] };
  }

  function buildSunflower(index) {
    const [cx, cy, cz, R] = HEADS[index];
    const { n, u, v } = basis(cx * 0.55, (cy - 1.45) * 0.55 + 0.18, cz * 0.4 + 0.85);
    const delay = 1.8 + index * 0.22;
    // a, b = position on the flower's face; lift = out of the face
    const put = (a, b, lift, color, size, when, glint) => add(
      cx + u[0] * a + v[0] * b + n[0] * lift,
      cy + u[1] * a + v[1] * b + n[1] * lift,
      cz + u[2] * a + v[2] * b + n[2] * lift,
      color, size, delay + when, index, glint);

    // two layers of pointed petals, each drawn as outline, midrib and soft filling
    [[17, 1.0, -0.02, 0], [17, 0.82, 0.03, Math.PI / 17]].forEach(([count, reach, lift, turn], layerNo) => {
      for (let p = 0; p < count; p++) {
        const angle = (p / count) * TAU + turn + rand(-0.05, 0.05);
        const length = R * reach * rand(0.93, 1.07);
        const width = R * 0.135;
        const cos = Math.cos(angle), sin = Math.sin(angle);
        const at = (t, side, color, size, glint) => {
          const radial = R * 0.38 + (length - R * 0.38) * t;
          const across = side * width * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.75)), 0.85);
          put(cos * radial - sin * across, sin * radial + cos * across,
            lift + Math.sin(t * Math.PI) * R * 0.11 + t * t * R * 0.05, color, size, 0.3 + t * 0.6 + layerNo * 0.15, glint);
        };
        const tone = (t) => (t > 0.72 ? '#fff0a0' : t > 0.3 ? '#ffc52e' : '#ff8f14');
        for (let k = 0; k <= 22; k++) {
          const t = k / 22;
          at(t, 1, tone(t), 1.25, k === 22 && p % 5 === 0);
          at(t, -1, tone(t), 1.25);
          if (k < 17) at(t, 0, '#ffab1c', 1);
        }
        for (let k = 0; k < 16; k++) at(Math.random(), rand(-0.7, 0.7), '#c98a12', 1);
      }
    });

    // golden-angle seed head
    const seeds = 260;
    for (let i = 1; i <= seeds; i++) {
      const f = Math.sqrt(i / seeds);
      const theta = i * 2.399963;
      const rad = f * R * 0.42;
      put(Math.cos(theta) * rad, Math.sin(theta) * rad, (1 - f * f) * R * 0.17 + 0.02,
        f > 0.86 ? '#ffd45e' : f > 0.55 ? '#b9651a' : i % 3 ? '#7a3c10' : '#e8962e', f > 0.86 ? 1.5 : 1.25, 0.1 + f * 0.4);
    }

    // stem down into the wrap
    for (let k = 0; k < 70; k++) {
      const t = k / 70;
      add(cx * t * t, 0.02 + (cy - 0.02) * t, cz * t * t - 0.05, '#7fae3c', 1, 1.5 + t * 0.6);
    }
  }

  function buildLeaf(angle, height, out, length, delay) {
    const bx = Math.cos(angle) * out, bz = Math.sin(angle) * out * 0.66;
    const dx = Math.cos(angle), dy = 0.35, dz = Math.sin(angle) * 0.6;
    const px = -Math.sin(angle) * 0.35, py = 0.9, pz = Math.cos(angle) * 0.25;
    const at = (t, side, color, size) => {
      const w = side * length * 0.27 * Math.sin(Math.PI * Math.pow(t, 0.8));
      add(bx + dx * length * t + px * w, height + dy * length * t + py * w, bz + dz * length * t + pz * w, color, size, delay + t * 0.5);
    };
    for (let k = 0; k <= 44; k++) {
      const t = k / 44;
      at(t, 1, '#c3d45a', 1.2); at(t, -1, '#c3d45a', 1.2); at(t, 0, '#e9e58a', 1);
      if (k % 6 === 3) for (let j = 1; j < 7; j++) { at(Math.min(1, t + j * 0.018), j / 8, '#8fb23f', 1); at(Math.min(1, t + j * 0.018), -j / 8, '#8fb23f', 1); }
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

  buildWrap();
  HEADS.forEach((_, i) => buildSunflower(i));
  [[0.15, 1.02, 0.8], [2.99, 1.04, 0.8], [0.75, 0.96, 0.6], [2.4, 0.98, 0.6], [-0.5, 1.2, 0.7], [3.65, 1.2, 0.7], [-1.2, 1.4, 0.7], [4.35, 1.4, 0.7]]
    .forEach(([a, h, len], i) => buildLeaf(a, h, 0.85, len * 0.75, 2.4 + i * 0.1));
  buildBlossomSprigs();
  buildBow();

  // two orbiting rings of light and some drifting sparkles
  const rings = [{ y: 0.55, rx: 1.34, tilt: 0.2, speed: 0.25 }, { y: 0.95, rx: 1.46, tilt: -0.16, speed: -0.18 }];
  const flakes = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), s: rand(1.5, 4.5), v: rand(0.012, 0.05), p: rand(0, TAU) }));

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
  const cam = { zoom: 0.92, fy: 0.75, pitch: 0.06, turn: -0.5 };

  // ------------------------------------------------------------
  // DRAWING
  // ------------------------------------------------------------
  // keep the brightest value per pixel, so dense areas keep their colour
  function plot(data, w, x, y, r, g, b) {
    const i = (y * w + x) * 4;
    if (r > data[i]) data[i] = r;
    if (g > data[i + 1]) data[i + 1] = g;
    if (b > data[i + 2]) data[i + 2] = b;
    data[i + 3] = 255;
  }

  function dot(data, w, h, x, y, size, r, g, b) {
    x |= 0; y |= 0;
    if (x < 3 || y < 3 || x >= w - 3 || y >= h - 3) return;
    plot(data, w, x, y, r, g, b);
    if (size > 1.1) {
      const k = Math.min(1, size - 1.1);
      plot(data, w, x + 1, y, r * k, g * k, b * k);
      plot(data, w, x, y + 1, r * k, g * k, b * k);
      plot(data, w, x + 1, y + 1, r * k * 0.8, g * k * 0.8, b * k * 0.8);
    }
    if (size > 2.2) {
      plot(data, w, x - 1, y, r * 0.7, g * 0.7, b * 0.7);
      plot(data, w, x, y - 1, r * 0.7, g * 0.7, b * 0.7);
      plot(data, w, x + 2, y, r * 0.4, g * 0.4, b * 0.4);
      plot(data, w, x, y + 2, r * 0.4, g * 0.4, b * 0.4);
    }
  }

  function glintStar(x, y, s, alpha, color) {
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(0.7, s * 0.16);
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI / 3 + time * 0.2;
      ctx.moveTo(x - Math.cos(a) * s, y - Math.sin(a) * s);
      ctx.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s);
    }
    ctx.stroke();
  }

  function frame(dt) {
    time += dt;

    let next = 0;
    while (next + 1 < SHOTS.length && time >= SHOTS[next + 1].at) next++;
    const target = SHOTS[next];
    const ease = 1 - Math.exp(-dt * 2.1);
    cam.zoom += (target.zoom - cam.zoom) * ease;
    cam.fy += (target.fy - cam.fy) * ease;
    cam.pitch += (target.pitch - cam.pitch) * ease;
    cam.turn += (target.turn - cam.turn) * ease;
    if (next !== shot) {
      shot = next;
      if (target.caption !== undefined && hooks.onCaption) hooks.onCaption(target.caption);
    }
    if (!done && time >= 17) { done = true; if (hooks.onDone) hooks.onDone(); }

    const w = canvas.width, h = canvas.height;
    const unit = Math.min(w / 2.9, h * 0.58 / 3.1) * cam.zoom;
    const midX = w / 2, midY = h * 0.43;
    const yaw = cam.turn + Math.sin(time * 0.42) * 0.2 + drag;
    const cy_ = Math.cos(yaw), sy_ = Math.sin(yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);

    function project(x, y, z) {
      const rx = x * cy_ + z * sy_;
      const rz = -x * sy_ + z * cy_;
      const ry = y - cam.fy;
      const depth = rz * cp + ry * sp;
      const f = 6 / (6 - depth);
      return [midX + rx * unit * f, midY - (ry * cp - rz * sp) * unit * f, depth, f];
    }

    // backdrop
    const bg = ctx.createRadialGradient(midX, midY, 0, midX, midY, Math.max(w, h) * 0.72);
    bg.addColorStop(0, '#1a2c48');
    bg.addColorStop(0.5, '#0a1630');
    bg.addColorStop(1, '#02050d');
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // where each flower is on screen, so flowers in front can hide what is behind
    const bloom = smooth((time - 2.6) / 2.4);
    const discs = HEADS.map(([x, y, z, R]) => {
      const p = project(x, y, z);
      return { x: p[0], y: p[1], d: p[2], r2: Math.pow(R * 0.86 * unit * p[3], 2) };
    });

    const data = image.data;
    data.fill(0);
    const sparkleAt = [];
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const k = smooth((time - p.delay) / 1.25);
      const drift = 1 - k;
      const x = p.sx + (p.x - p.sx) * k + Math.sin(time * 1.3 + p.phase) * 0.05 * drift;
      const y = p.sy + (p.y - p.sy) * k + Math.cos(time * 1.1 + p.phase) * 0.05 * drift;
      const z = p.sz + (p.z - p.sz) * k;
      const [px, py, depth, f] = project(x, y, z);

      let light = clamp(0.82 + depth * 0.26, 0.34, 1.05);
      light *= 0.86 + 0.14 * Math.sin(time * 3 + p.phase);
      if (k < 1) light *= (0.3 + 0.7 * k) * clamp(time * 1.6, 0, 1) * (Math.sin(time * 7 + p.phase * 5) > 0.3 ? 1 : 0.55);
      else {
        for (let j = 0; j < discs.length; j++) {
          const c = discs[j];
          if (j !== p.head && depth < c.d - 0.06 && (px - c.x) * (px - c.x) + (py - c.y) * (py - c.y) < c.r2) {
            light *= 1 - 0.84 * bloom;
            break;
          }
        }
      }
      const tint = k < 0.35 ? 1 - k / 0.35 : 0; // pale gold stardust before taking its colour
      dot(data, w, h, px, py, p.size * scale * f * Math.sqrt(cam.zoom) * 0.95,
        (p.r + (255 - p.r) * tint) * light, (p.g + (226 - p.g) * tint) * light, (p.b + (190 - p.b) * tint) * light);
      if (p.glint && k === 1) sparkleAt.push(px, py, p.phase);
    }

    // rings of light
    const ringIn = smooth((time - 4.4) / 2);
    if (ringIn > 0) {
      rings.forEach((ring, n) => {
        for (let i = 0; i < 260; i++) {
          if (i / 260 > ringIn) break;
          const a = (i / 260) * TAU + time * ring.speed;
          const [px, py, depth, f] = project(Math.cos(a) * ring.rx, ring.y + Math.sin(a) * ring.tilt, Math.sin(a) * ring.rx * 0.62);
          const hot = (i + n * 90) % 65 < 2;
          const light = clamp(0.7 + depth * 0.35, 0.25, 1) * (hot ? 1 : 0.62);
          dot(data, w, h, px, py, (hot ? 2.6 : 1) * scale * f, 255 * light, 214 * light, 160 * light);
        }
      });
    }

    lctx.putImageData(image, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(layer, 0, 0);

    // glow: shrink the picture, then stretch it back softly on top
    const a = bloomA.getContext('2d'), b = bloomB.getContext('2d');
    a.clearRect(0, 0, bloomA.width, bloomA.height);
    a.drawImage(layer, 0, 0, bloomA.width, bloomA.height);
    b.clearRect(0, 0, bloomB.width, bloomB.height);
    b.drawImage(bloomA, 0, 0, bloomB.width, bloomB.height);
    ctx.globalAlpha = 0.55;
    ctx.drawImage(bloomA, 0, 0, w, h);
    ctx.globalAlpha = 0.7;
    ctx.drawImage(bloomB, 0, 0, w, h);

    for (let i = 0; i < sparkleAt.length; i += 3) {
      const tw = Math.sin(time * 2.4 + sparkleAt[i + 2] * 3);
      if (tw > 0.35) glintStar(sparkleAt[i], sparkleAt[i + 1], (3 + 6 * tw) * scale, tw * 0.85, '#fff3cf');
    }
    for (const s of flakes) {
      const y = ((s.y + time * s.v) % 1) * h;
      const x = s.x * w + Math.sin(time * 0.7 + s.p) * 14 * scale;
      glintStar(x, y, s.s * scale, 0.14 + 0.2 * (0.5 + 0.5 * Math.sin(time * 1.8 + s.p)), '#ffe6c4');
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    // soft shade at the bottom so the caption is always easy to read
    const shade = ctx.createLinearGradient(0, h * 0.66, 0, h * 0.84);
    shade.addColorStop(0, 'rgba(2,5,13,0)');
    shade.addColorStop(1, 'rgba(2,5,13,0.88)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, h * 0.66, w, h * 0.34);
    drag *= Math.exp(-dt * 0.35);
  }

  function resize() {
    W = window.innerWidth || 360;
    H = window.innerHeight || 640;
    scale = Math.min(window.devicePixelRatio || 1, 1.6);
    // large screens don't need full resolution, which keeps it smooth
    if (W * H * scale * scale > 1600000) scale = Math.sqrt(1600000 / (W * H));
    canvas.width = layer.width = Math.round(W * scale);
    canvas.height = layer.height = Math.round(H * scale);
    bloomA.width = Math.max(1, canvas.width >> 2); bloomA.height = Math.max(1, canvas.height >> 2);
    bloomB.width = Math.max(1, canvas.width >> 3); bloomB.height = Math.max(1, canvas.height >> 3);
    image = lctx.createImageData(layer.width, layer.height);
  }

  function start() {
    time = 0; shot = -1; done = false; drag = 0;
    Object.assign(cam, { zoom: 0.92, fy: 0.75, pitch: 0.06, turn: -0.5 });
    resize();
  }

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
  return { start, frame, resize };
};