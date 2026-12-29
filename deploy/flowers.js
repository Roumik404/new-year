/*
 * Four flowers made of points of light, each with its own petals and shape.
 * Flowers.build(kind, colour, R, density, emit) calls emit(a, b, lift, hex, size, when, glint):
 *   a, b = across the flower, lift = along its axis, when = 0..1, the order in which it gathers.
 */
window.Flowers = (function () {
  'use strict';

  const { TAU, rand, clamp } = window.Lights;

  // deep shade, body, light edge, highlight
  const ROSE = {
    red: ['#5a0410', '#c80a1c', '#ff343a', '#ffa892'],
    pink: ['#66202c', '#e2506c', '#ff93a0', '#ffe0da'],
    white: ['#40332e', '#ab9683', '#fff0dc', '#fffaf0'],
    yellow: ['#6e3a04', '#d88c14', '#ffcf48', '#fff0a8'],
    lavender: ['#2d1d60', '#7352cc', '#ad90ff', '#e6daff']
  };
  const COLOURS = Object.keys(ROSE);
  const MIX = ['red', 'pink', 'white', 'lavender', 'yellow', 'pink', 'red', 'white'];

  const INFO = {
    sunflower: {
      name: 'Sunflower', many: 'sunflowers', line: 'so you always face the sun',
      wrap: ['#c94a52', '#ee7b68', '#ffd9b8'], leaf: ['#c3d45a', '#e9e58a', '#8fb23f'], leafShape: [1, 0.27],
      axis: [0.55, 0.55, 0.18, 0.85], behind: 1, disc: [0, 0.86]
    },
    rose: {
      name: 'Rose', many: 'roses', line: 'for everything too soft to say aloud',
      wrap: ['#8f7a5c', '#d8c09a', '#fff0d2'], leaf: ['#5f9a55', '#a9d08a', '#3f7a45'], leafShape: [0.92, 0.3],
      axis: [0.6, 0.6, 0.3, 0.8], behind: 1, disc: [0.1, 0.9]
    },
    tulip: {
      name: 'Tulip', many: 'tulips', line: 'the first promise of spring',
      wrap: ['#2c7f86', '#62bdb8', '#d6fff1'], leaf: ['#7fc07a', '#c5eaa0', '#4d9a5e'], leafShape: [1.45, 0.13],
      axis: [0.5, 0, 1, 0.34], behind: 0.3, disc: [0.8, 0.74]
    },
    lotus: {
      name: 'Lotus', many: 'lotuses', line: 'that open again with every dawn',
      wrap: ['#3f4fae', '#7f95ea', '#dfe6ff'], leaf: ['#4fae8a', '#a5e6bd', '#2f8168'], leafShape: [0.85, 0.52],
      axis: [0.55, 0.35, 0.72, 0.72], behind: 0.6, disc: [0.3, 0.8]
    }
  };

  function sunflower(R, q, emit) {
    const rows = Math.round(22 * q);
    // two layers of pointed petals, each drawn as outline, midrib and soft filling
    [[17, 1.0, -0.05, 0], [17, 0.82, 0.075, Math.PI / 17]].forEach(([count, reach, lift, turn], layer) => {
      for (let p = 0; p < count; p++) {
        const angle = (p / count) * TAU + turn + rand(-0.05, 0.05);
        const length = R * reach * rand(0.93, 1.07), width = R * 0.135;
        const cos = Math.cos(angle), sin = Math.sin(angle);
        const at = (t, side, color, size, glint) => {
          const radial = R * 0.38 + (length - R * 0.38) * t;
          const across = side * width * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.75)), 0.85);
          emit(cos * radial - sin * across, sin * radial + cos * across,
            R * (lift + Math.sin(t * Math.PI) * 0.11 + t * t * 0.05), color, size, 0.2 + t * 0.4 + layer * 0.1, glint);
        };
        const tone = (t) => (t > 0.72 ? '#fff0a0' : t > 0.3 ? '#ffc52e' : '#ff8f14');
        for (let k = 0; k <= rows; k++) {
          const t = k / rows;
          at(t, 1, tone(t), 1.25, k === rows && p % 5 === 0);
          at(t, -1, tone(t), 1.25);
          if (t < 0.77) at(t, 0, '#ffab1c', 1);
        }
        for (let k = 0; k < 16 * q; k++) at(Math.random(), rand(-0.7, 0.7), '#c98a12', 1);
      }
    });
    // golden-angle seed head
    const seeds = Math.round(260 * q);
    for (let i = 1; i <= seeds; i++) {
      const f = Math.sqrt(i / seeds), theta = i * 2.399963, rad = f * R * 0.42;
      emit(Math.cos(theta) * rad, Math.sin(theta) * rad, (1 - f * f) * R * 0.17 + R * 0.05,
        f > 0.86 ? '#ffd45e' : f > 0.55 ? '#b9651a' : i % 3 ? '#7a3c10' : '#e8962e', f > 0.86 ? 1.5 : 1.25, 0.05 + f * 0.3);
    }
  }

  function rose(R, q, emit, colour) {
    const pick = (layer) => (colour === 'mixed' ? ROSE[['red', 'pink', 'yellow', 'white', 'lavender'][layer]] : ROSE[colour] || ROSE.red);
    // overlapping cupped petals, from the tight heart out to the open skirt: count, reach, height
    const layers = [[3, 0.3, 0.6], [4, 0.48, 0.54], [5, 0.67, 0.42], [5, 0.86, 0.24], [6, 1.04, 0.02]];
    layers.forEach(([count, reach, height], n) => {
      const [deep, body, edge, light] = pick(n);
      const half = (Math.PI / count) * 1.32;
      for (let p = 0; p < count; p++) {
        const turn = (p / count) * TAU + n * 0.9 + rand(-0.06, 0.06), size = reach * rand(0.96, 1.04);
        const at = (s, t, color, dot, glint) => {
          // each petal tucks one side under its neighbour, which gives the rose its swirl
          const rim = size * (1 - 0.08 * s - 0.3 * Math.pow(Math.abs(s), 5) + 0.05 * Math.max(0, 1 - Math.abs(s) * 2.2));
          const rad = R * rim * (0.42 + 0.58 * t), ang = turn + s * half;
          const curl = t > 0.86 ? (t - 0.86) * 0.7 : 0; // the lip rolls back
          emit(Math.cos(ang) * rad, Math.sin(ang) * rad, R * (height * Math.pow(t, 0.7) - curl - n * 0.02), color, dot, 0.1 + n * 0.1 + t * 0.15, glint);
        };
        const wide = Math.round((14 + reach * 34) * q);
        for (let k = 0; k <= wide; k++) {
          const s = (k / wide) * 2 - 1, near = 1 - Math.abs(s);
          at(s, 1, near > 0.62 ? light : near > 0.12 ? edge : body, near > 0.3 ? 1.5 : 1.2, p % 2 === 0 && k === wide >> 1 && n > 1);
          at(s, 0.93, near > 0.4 ? edge : body, 1.15);
          if (k % 2) at(s, 0.82, body, 1.1);
        }
        for (let k = 0; k < (40 + reach * 170) * q; k++) {
          const t = Math.sqrt(Math.random());
          at(rand(-0.95, 0.95), t * 0.9, t > 0.6 ? body : deep, 1.15);
        }
      }
    });
    // the wound-up heart
    const [, body, edge, light] = pick(0), turns = Math.round(130 * q);
    for (let k = 0; k < turns; k++) {
      const t = k / turns, a = t * TAU * 2.6, rad = R * (0.02 + 0.2 * t);
      emit(Math.cos(a) * rad, Math.sin(a) * rad, R * (0.66 - t * 0.06), k % 3 ? edge : light, 1.3, t * 0.1);
      emit(Math.cos(a) * rad * 0.94, Math.sin(a) * rad * 0.94, R * (0.6 - t * 0.06), body, 1.1, t * 0.1);
    }
  }

  function tulip(R, q, emit) {
    // a tall cup: three petals inside, three outside
    [[0.86, Math.PI / 6, 1.6], [1, Math.PI / 2, 1.46]].forEach(([wide, turn, tall], layer) => {
      for (let p = 0; p < 3; p++) {
        const mid = turn + (p / 3) * TAU;
        const at = (s, t, color, size, glint) => {
          const belly = 0.74 * Math.pow(Math.sin(Math.PI * Math.pow(t * 0.83 + 0.02, 0.62)), 0.8);
          const rad = R * wide * (belly + 0.16 * Math.pow(t, 4));
          const reach = 1.02 * Math.pow(1 - Math.pow(t, 3.6), 0.62); // narrows to a pointed tip
          const ang = mid + s * reach;
          emit(Math.cos(ang) * rad, Math.sin(ang) * rad, R * (tall * t - 0.12 * s * s * t), color, size, 0.1 + t * 0.45 + layer * 0.1, glint);
        };
        const tone = (t) => (t < 0.1 ? '#e9c65a' : t < 0.3 ? '#ff9a4a' : t < 0.62 ? '#ff6a4d' : '#ff5570');
        const rows = Math.round(44 * q);
        for (let k = 0; k <= rows; k++) {
          const t = k / rows;
          at(1, t, t > 0.55 ? '#ffe3a8' : '#ffb25e', 1.5, k === rows);
          at(-1, t, t > 0.55 ? '#ffe3a8' : '#ffb25e', 1.5);
          if (t < 0.94) at(0, t, '#ff9f86', 1.2);
          if (k % 2 && t < 0.9) for (const s of [-0.7, -0.45, -0.22, 0.22, 0.45, 0.7]) at(s, t, tone(t), 1.05); // fine silk lines
        }
        for (let k = 0; k < 420 * q; k++) { const t = Math.random(); at(rand(-0.96, 0.96), t, t < 0.3 ? '#c8602e' : t < 0.65 ? '#d63c40' : '#d8405c', 1.15); }
      }
    });
  }

  function lotus(R, q, emit) {
    // pointed spoon petals in three rings, the inner ones standing up: count, length, angle, width
    [[10, 1.04, 0.2, 0.25], [9, 0.94, 0.62, 0.24], [7, 0.78, 1.02, 0.2]].forEach(([count, length, rise, width], ring) => {
      for (let p = 0; p < count; p++) {
        const angle = ((p + ring * 0.5) / count) * TAU + ring * 0.12;
        const cos = Math.cos(angle), sin = Math.sin(angle);
        const at = (s, t, color, size, glint) => {
          const w = s * width * Math.pow(Math.sin(Math.PI * Math.pow(0.04 + t * 0.96, 1.15)), 0.72);
          const el = rise + 0.42 * t; // curls up towards the tip
          const radial = R * (0.12 + length * t * Math.cos(el)), across = R * w;
          emit(cos * radial - sin * across, sin * radial + cos * across,
            R * (length * t * Math.sin(el) * 0.92 + s * s * 0.09 * Math.sin(Math.PI * t)), color, size, 0.1 + t * 0.4 + ring * 0.1, glint);
        };
        const tone = (t) => (t > 0.8 ? '#ff5fa6' : t > 0.55 ? '#ff93c4' : t > 0.28 ? '#d995b8' : '#9a7f86');
        const rows = Math.round(30 * q);
        for (let k = 0; k <= rows; k++) {
          const t = k / rows;
          at(1, t, t > 0.7 ? '#ff9ccb' : t > 0.3 ? '#ffd3e6' : '#c39aae', 1.35, k === rows && p % 2 === 0);
          at(-1, t, t > 0.7 ? '#ff9ccb' : t > 0.3 ? '#ffd3e6' : '#c39aae', 1.35);
          if (k % 2) { at(0, t * 0.93, tone(t), 1.1); at(0.5, t * 0.9, tone(t), 1); at(-0.5, t * 0.9, tone(t), 1); }
        }
        for (let k = 0; k < 34 * q; k++) { const t = Math.random(); at(rand(-0.9, 0.9), t, t > 0.55 ? '#b03a78' : '#a07a92', 1); }
      }
    });
    // seed pod and golden stamens
    for (let i = 1; i <= 90 * q; i++) {
      const f = Math.sqrt(i / (90 * q)), a = i * 2.399963;
      emit(Math.cos(a) * f * R * 0.17, Math.sin(a) * f * R * 0.17, R * 0.34, i % 5 ? '#e6d65a' : '#8fae3a', 1.3, 0.1);
    }
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * TAU, tip = rand(0.26, 0.34);
      for (let k = 0; k <= 5 * q; k++) {
        const t = k / (5 * q);
        emit(Math.cos(a) * R * (0.17 + (tip - 0.17) * t), Math.sin(a) * R * (0.17 + (tip - 0.17) * t), R * (0.12 + 0.3 * t), t > 0.8 ? '#fff0a0' : '#ffb52e', t > 0.8 ? 1.7 : 1.1, 0.2);
      }
    }
  }

  const DRAW = { sunflower, rose, tulip, lotus };
  const build = (kind, colour, R, density, emit) => DRAW[kind](R, density, emit, colour);

  // three directions for a flower that faces (nx, ny, nz)
  function basis(nx, ny, nz) {
    const len = Math.hypot(nx, ny, nz);
    nx /= len; ny /= len; nz /= len;
    let ux = nz, uz = -nx;
    const ul = Math.hypot(ux, uz) || 1;
    ux /= ul; uz /= ul;
    return { n: [nx, ny, nz], u: [ux, 0, uz], v: [ny * uz, nz * ux - nx * uz, -ny * ux] };
  }

  const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

  // The five lines under the bouquet
  function captions(kind, colour) {
    const info = INFO[kind], tint = kind === 'rose' && colour !== 'mixed' ? colour + ' ' : '';
    return ['Every light is a little wish', 'Tied with one bow', `Eight ${tint}${info.many}`,
      colour === 'mixed' && kind === 'rose' ? 'one in every colour of the year' : info.line, 'All of this is for you'];
  }

  // A still flower on a small canvas: the gift button, the form cards
  function portrait(canvas, kind, colour, cssSize) {
    const f = window.Lights.field(canvas), { ctx } = f;
    f.resize(cssSize, cssSize);
    ctx.clearRect(0, 0, f.w, f.h);
    f.clear();
    const upright = kind === 'tulip', R = f.w * (upright ? 0.42 : kind === 'lotus' ? 0.45 : 0.43);
    const { n, u, v } = upright ? basis(0, 1, 0.22) : kind === 'lotus' ? basis(0, 0.72, 0.62) : basis(0.12, 0.16, 1);
    const cy = f.h * (upright ? 0.84 : kind === 'lotus' ? 0.64 : 0.5);
    const all = [];
    build(kind, colour, R, clamp(cssSize / 90, 0.6, 1.8), (a, b, lift, hex, size) => {
      const x = u[0] * a + v[0] * b + n[0] * lift, y = v[1] * b + n[1] * lift, z = u[2] * a + v[2] * b + n[2] * lift;
      all.push([x, y, z, hex, size]);
    });
    const dim = INFO[kind].behind;
    for (const [x, y, z, hex, size] of all) {
      const [r, g, b] = rgb(hex), light = z < -R * 0.08 ? dim : 1;
      f.dot(f.w / 2 + x, cy - y, size * f.scale * (cssSize > 90 ? 1.1 : 0.85), r * light, g * light, b * light);
    }
    if (upright) { // a stem and two long leaves
      for (let k = 0; k < 60; k++) f.dot(f.w / 2 + Math.sin(k / 30) * 2, cy + (k / 60) * f.h * 0.15, 1.4 * f.scale, 127, 192, 122);
    }
    f.show(0.8);
  }

  return { INFO, COLOURS, MIX, build, basis, rgb, captions, portrait };
})();
