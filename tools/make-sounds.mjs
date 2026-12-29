// Composes and synthesizes every sound on the site (original work, CC0):  node tools/make-sounds.mjs
// Needs ffmpeg only to turn the results into MP3. The site itself never runs this.
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

const SR = 44100, TAU = Math.PI * 2, PAD = 0.25; // loops carry PAD seconds of themselves at both ends (see audio.js)
const out = path.join(import.meta.dirname, '..', 'sounds');
mkdirSync(out, { recursive: true });

let seed = 7;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const rand = (a, b) => a + rnd() * (b - a);
const hz = (note) => 440 * Math.pow(2, (note - 69) / 12); // MIDI note number
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
const stereo = (sec) => { const n = Math.round(sec * SR); return [new Float32Array(n), new Float32Array(n)]; };

// writes fn(t) for `len` seconds into a buffer; in a loop the tail wraps round to the start
function put(buf, at, len, pan, gain, fn) {
  const n = buf[0].length, from = Math.round(at * SR), count = Math.round(len * SR);
  const l = gain * Math.cos((pan + 1) * Math.PI / 4), r = gain * Math.sin((pan + 1) * Math.PI / 4);
  for (let i = 0; i < count; i++) {
    let j = from + i;
    if (j >= n) { if (!buf.loop) break; j %= n; }
    const v = fn(i / SR, i);
    buf[0][j] += v * l; buf[1][j] += v * r;
  }
}

// ---------- instruments ----------
const partials = (f, list) => (t) => { let v = 0; for (const [ratio, amp, decay] of list) v += amp * Math.exp(-t * decay) * Math.sin(TAU * f * ratio * t); return v; };
const soft = (attack, fn) => (t) => fn(t) * Math.min(1, t / attack);
function bell(b, at, note, gain, pan = 0) { // celesta / music box
  put(b, at, 3.2, pan, gain, soft(0.003, partials(hz(note), [[1, 1, 1.9], [2.003, 0.28, 3.2], [3.98, 0.16, 6.5], [6.9, 0.05, 14]])));
}
function harp(b, at, note, gain, pan = 0) {
  const list = []; for (let n = 1; n < 9; n++) list.push([n * (1 + 0.00012 * n * n), Math.pow(n, -1.55) * (n % 5 ? 1 : 0.3), 1.25 + n * 0.75]);
  put(b, at, 3.4, pan, gain, soft(0.004, partials(hz(note), list)));
}
function piano(b, at, note, gain, pan = 0) { // felt piano
  const list = [], f = hz(note), low = clamp((72 - note) / 40);
  for (let n = 1; n < 11; n++) for (const d of [-0.0006, 0.0007]) list.push([n * (1 + d) * Math.sqrt(1 + 0.0004 * n * n), 0.5 * Math.pow(n, -1.75 + low * 0.25), 0.55 + n * (0.42 - low * 0.15)]);
  const tone = partials(f, list); let lp = 0;
  put(b, at, 5, pan, gain, (t) => { lp += 0.02 * (rnd() * 2 - 1 - lp); return tone(t) * Math.min(1, t / 0.008) * clamp((5 - t) / 0.6) + lp * Math.exp(-t * 45) * 0.9; });
}
function pad(b, at, len, note, gain, pan = 0) { // warm strings: slow bow, slightly detuned
  const f = hz(note), voices = [-0.0028, 0.0004, 0.0031].map((d) => [f * (1 + d), rand(0, TAU), rand(0.08, 0.2)]);
  put(b, at, len + 2.6, pan, gain / 3, (t) => {
    const env = smooth(t / 1.9) * smooth((len + 2.6 - t) / 2.5); let v = 0;
    for (const [w, p, wob] of voices) { const a = TAU * w * t + p + 0.5 * Math.sin(TAU * wob * t); v += Math.sin(a) + 0.32 * Math.sin(2 * a) + 0.13 * Math.sin(3 * a) + 0.05 * Math.sin(4 * a); }
    return v * env;
  });
}
// noise through a resonant band whose centre can move
function noise(b, at, len, pan, gain, centre, q, env) {
  let low = 0, band = 0;
  put(b, at, len, pan, gain, (t) => {
    const f = 2 * Math.sin(Math.PI * clamp(centre(t), 20, 9000) / SR), x = rnd() * 2 - 1;
    low += f * band; const high = x - low - q * band; band += f * high;
    return band * env(t);
  });
}
// small hall: eight combs and three all-passes per side; loops run twice so the tail meets the start
function reverb(b, wet, size = 0.82) {
  const n = b[0].length;
  for (let c = 0; c < 2; c++) {
    const src = b[c], combs = [1557, 1617, 1491, 1422, 1277, 1356, 1188, 1116].map((d) => ({ buf: new Float32Array(d + c * 23), i: 0, lp: 0 }));
    const aps = [225, 556, 441].map((d) => ({ buf: new Float32Array(d + c * 23), i: 0 })), tail = new Float32Array(n);
    for (let pass = b.loop ? 0 : 1; pass < 2; pass++) for (let k = 0; k < n; k++) {
      let v = 0;
      for (const q of combs) { const y = q.buf[q.i]; q.lp = y * 0.62 + q.lp * 0.38; q.buf[q.i] = src[k] * 0.06 + q.lp * size; q.i = (q.i + 1) % q.buf.length; v += y; }
      for (const q of aps) { const y = q.buf[q.i]; q.buf[q.i] = v + y * 0.5; v = y - v; q.i = (q.i + 1) % q.buf.length; }
      if (pass) tail[k] = v;
    }
    for (let k = 0; k < n; k++) src[k] += tail[k] * wet;
  }
}

// ---------- music: four short pieces on the same chords, so any scene can melt into the next ----------
const BEAT = 60 / 72, BAR = BEAT * 4, LOOP = BAR * 8;
//             Dmaj9            Bm7              Gmaj7            Asus4            D/F#             Bm7              Em9              A
const CHORDS = [[38, 57, 61, 66], [35, 57, 62, 66], [43, 59, 62, 66], [45, 57, 62, 64], [42, 57, 62, 66], [35, 54, 62, 66], [40, 55, 62, 66], [45, 57, 61, 64]];
const loop = () => { const b = stereo(LOOP); b.loop = true; return b; };
const melody = (b, play, notes, gain, pan = () => 0) => notes.forEach(([beat, note, g = 1]) => play(b, beat * BEAT + rand(0, 0.014), note, gain * g, pan(note)));
const spread = (note) => clamp((note - 76) / 26, -0.55, 0.55);

const music = {
  landing() { // a music box in a quiet room
    const b = loop();
    CHORDS.forEach((c, i) => c.slice(1).forEach((n, k) => pad(b, i * BAR, BAR, n, 0.032, k - 1)));
    melody(b, bell, [[0, 78], [1.5, 81, 0.7], [2, 85, 0.8], [4, 83], [6.5, 78, 0.7], [8, 79], [9.5, 83, 0.7], [10, 86, 0.8], [12, 85, 0.9], [14, 81, 0.7],
      [16, 78], [17.5, 81, 0.7], [18, 90, 0.7], [20, 86], [22, 83, 0.7], [24, 79], [25.5, 78, 0.7], [26, 76, 0.8], [28, 81, 0.9], [30.5, 76, 0.6]], 0.15, spread);
    CHORDS.forEach((c, i) => { bell(b, i * BAR, c[2], 0.05, -0.4); bell(b, i * BAR + BEAT * 2, c[1], 0.04, 0.4); });
    reverb(b, 0.9, 0.86); return b;
  },
  bridge() { // wide strings and a slow harp over the river
    const b = loop();
    CHORDS.forEach((c, i) => {
      pad(b, i * BAR, BAR, c[0], 0.085); pad(b, i * BAR, BAR, c[0] + 12, 0.035, 0.2);
      c.slice(1).forEach((n, k) => { pad(b, i * BAR, BAR, n, 0.05, (k - 1) * 0.7); });
      [c[1], c[2], c[3], c[1] + 12, c[2] + 12, c[1] + 12, c[3], c[2]].forEach((n, k) => harp(b, i * BAR + k * BEAT / 2 + rand(0, 0.02), n, 0.055 * (k === 0 ? 1.3 : 1), Math.sin(k * 0.8) * 0.6));
    });
    melody(b, (x, at, n, g) => pad(x, at, BEAT * 2.4, n, g), [[0, 78], [4, 74], [8, 71], [10, 74], [12, 76], [16, 81], [20, 78], [24, 79], [26, 78], [28, 76]], 0.045);
    reverb(b, 0.85, 0.87); return b;
  },
  bouquet() { // flowing harp in threes, music box answering
    const b = loop();
    CHORDS.forEach((c, i) => {
      pad(b, i * BAR, BAR, c[0] + 12, 0.045); c.slice(1).forEach((n, k) => pad(b, i * BAR, BAR, n, 0.034, k - 1));
      const up = [c[1], c[2], c[3], c[1] + 12, c[2] + 12, c[3] + 12];
      for (let k = 0; k < 12; k++) harp(b, i * BAR + k * BEAT / 3 + rand(0, 0.012), up[k < 6 ? k : 11 - k], 0.06 * (k % 3 ? 0.75 : 1), (k % 6 - 2.5) * 0.22);
    });
    melody(b, bell, [[2, 86, 0.7], [3, 85], [6, 83, 0.8], [7, 81], [10, 83, 0.7], [11, 86], [14, 88, 0.8], [18, 90], [19, 86, 0.7], [22, 85, 0.8], [23, 83], [26, 86, 0.7], [27, 83], [30, 81, 0.8]], 0.085, spread);
    reverb(b, 0.75, 0.85); return b;
  },
  letter() { // a felt piano, close by
    const b = loop();
    CHORDS.forEach((c, i) => {
      piano(b, i * BAR, c[0] < 40 ? c[0] + 12 : c[0], 0.17, -0.25); piano(b, i * BAR + BEAT, c[1], 0.075, -0.1); piano(b, i * BAR + BEAT * 2, c[2], 0.075); piano(b, i * BAR + BEAT * 3, c[1], 0.06, -0.1);
      c.slice(1).forEach((n, k) => pad(b, i * BAR, BAR, n, 0.016, k - 1));
    });
    melody(b, piano, [[0, 73], [1.5, 74, 0.7], [2, 78], [4, 74], [6, 73, 0.7], [7, 71, 0.8], [8, 74], [10.5, 73, 0.6], [11, 71, 0.8], [12, 69], [16, 73], [17.5, 74, 0.7], [18, 81], [20, 78], [22, 76, 0.7], [23, 74, 0.8], [24, 71], [26, 74, 0.8], [27, 76, 0.8], [28, 73]], 0.16, () => 0.2);
    reverb(b, 0.55, 0.8); return b;
  }
};

// ---------- effects ----------
const crackle = (b, at, len, count, gain) => { for (let i = 0; i < count; i++) { const t = at + len * Math.pow(rnd(), 0.8), g = gain * rand(0.2, 1) * (1 - (t - at) / len * 0.8), f = rand(1800, 5200); put(b, t, 0.03, rand(-0.8, 0.8), g, (s) => Math.sin(TAU * f * s) * Math.exp(-s * rand(170, 320)) + (rnd() - 0.5) * Math.exp(-s * 400)); } };
const thump = (b, from, to, decay, gain) => { let ph = 0; put(b, 0, 2.5, 0, gain, (t) => { ph += TAU * (to + (from - to) * Math.exp(-t * 9)) / SR; return Math.sin(ph) * Math.exp(-t * decay) * Math.min(1, t / 0.004); }); };
const PENTA = [74, 76, 78, 81, 83, 86, 88, 90, 93, 95, 98];

const sfx = {
  whistle() { const b = stereo(1.6); let ph = 0;
    const env = (t) => smooth(t / 0.12) * smooth((1.5 - t) / 0.9);
    put(b, 0, 1.6, 0, 0.12, (t) => { ph += TAU * (620 + 900 * smooth(t / 1.5) + 14 * Math.sin(TAU * 11 * t)) / SR; return Math.sin(ph) * env(t); });
    noise(b, 0, 1.6, 0, 0.5, (t) => 900 + 1500 * t, 0.5, env); reverb(b, 0.35); return b; },
  'boom-small'() { const b = stereo(2.4); thump(b, 150, 48, 6, 0.9); noise(b, 0, 1.6, 0, 1.1, (t) => 190 + 1500 * Math.exp(-t * 14), 1, (t) => Math.exp(-t * 4.6) * Math.min(1, t / 0.003)); crackle(b, 0.12, 0.9, 34, 0.1); reverb(b, 0.7, 0.84); return b; },
  'boom-big'() { const b = stereo(4.6); thump(b, 120, 34, 2.7, 1); noise(b, 0, 3.6, -0.2, 1.3, (t) => 120 + 1700 * Math.exp(-t * 9), 1, (t) => Math.exp(-t * 2) * Math.min(1, t / 0.004)); noise(b, 0.03, 3.6, 0.3, 0.8, (t) => 90 + 700 * Math.exp(-t * 4), 1, (t) => Math.exp(-t * 1.7)); crackle(b, 0.5, 2.6, 190, 0.13); reverb(b, 0.9, 0.88); return b; },
  tick() { const b = stereo(2); bell(b, 0, 74, 0.5); bell(b, 0, 62, 0.35); put(b, 0, 0.05, 0, 0.3, (t) => (rnd() - 0.5) * Math.exp(-t * 160)); reverb(b, 0.8, 0.84); return b; },
  chime() { const b = stereo(4.2); PENTA.forEach((n, i) => bell(b, 0.055 * i, n, 0.2, (i % 3 - 1) * 0.5)); [62, 69, 74, 78].forEach((n) => harp(b, 0, n, 0.16)); reverb(b, 0.9, 0.87); return b; },
  wind() { const b = stereo(7.4); // follows the six-second flight: burst out of the haze, long dive, soft landing
    const env = (t) => smooth(t / 0.7) * (0.55 + 0.45 * Math.sin(Math.PI * clamp((t - 1.2) / 4))) * smooth((7.2 - t) / 2.6);
    const mid = (t) => 330 + 420 * Math.sin(Math.PI * clamp(t / 5.6)) + 60 * Math.sin(t * 2.3);
    noise(b, 0, 7.4, -0.6, 0.85, mid, 0.55, env); noise(b, 0, 7.4, 0.6, 0.85, (t) => mid(t + 0.35) * 1.12, 0.55, env); noise(b, 0, 7.4, 0, 0.1, (t) => 1500 + 900 * Math.sin(t * 1.1), 0.35, (t) => env(t) * (0.5 + 0.5 * Math.sin(t * 1.7)));
    reverb(b, 0.35); return b; },
  river() { const b = stereo(9.6); b.loop = true; const L = 9.6;
    const swell = (p, k) => (t) => 0.55 + 0.45 * Math.sin(TAU * k * t / L + p);
    // noise beds written with overlapping fades, so they wrap without a seam
    for (let i = 0; i < 6; i++) { const env = (t) => Math.sin(Math.PI * t / 3.2); noise(b, i * L / 6, 3.2, i % 2 ? 0.5 : -0.5, 0.5, (t) => 260 + 90 * Math.sin(t * 2 + i), 0.9, (t) => env(t) * swell(i, 2)(t + i * 1.6)); noise(b, i * L / 6, 3.2, i % 2 ? -0.4 : 0.4, 0.13, (t) => 900 + 300 * Math.sin(t * 3 + i), 0.6, env); }
    for (let i = 0; i < 46; i++) { const f = rand(380, 1100), up = rand(300, 1300), g = rand(0.012, 0.05); let ph = 0; put(b, rand(0, L), rand(0.05, 0.13), rand(-0.8, 0.8), g, (t) => { ph += TAU * (f + up * t * 6) / SR; return Math.sin(ph) * Math.exp(-t * 34) * Math.min(1, t / 0.006); }); }
    reverb(b, 0.4, 0.8); return b; },
  lamp() { const b = stereo(1.1); bell(b, 0, 86, 0.34); bell(b, 0, 74, 0.14); put(b, 0, 0.03, 0, 0.35, (t) => (rnd() - 0.5) * Math.exp(-t * 260)); reverb(b, 0.7); return b; },
  button() { const b = stereo(0.32); put(b, 0, 0.3, 0, 0.5, (t) => (Math.sin(TAU * 587 * t) + 0.4 * Math.sin(TAU * 880 * t)) * Math.exp(-t * 24) * Math.min(1, t / 0.003)); put(b, 0, 0.02, 0, 0.3, (t) => (rnd() - 0.5) * Math.exp(-t * 320)); return b; },
  lantern() { const b = stereo(2.6); noise(b, 0, 1.7, 0, 0.5, (t) => 380 + 520 * t, 0.7, (t) => smooth(t / 0.45) * smooth((1.7 - t) / 1.1)); bell(b, 0.18, 69, 0.13, -0.2); bell(b, 0.42, 74, 0.1, 0.3); reverb(b, 0.8, 0.86); return b; },
  envelope() { const b = stereo(1.1); put(b, 0, 0.05, 0, 0.5, (t) => (rnd() - 0.5) * Math.exp(-t * 130)); put(b, 0.01, 0.12, 0, 0.35, (t) => Math.sin(TAU * 190 * t) * Math.exp(-t * 42));
    noise(b, 0.14, 0.75, 0.1, 0.55, (t) => 1500 + 2600 * t, 0.7, (t) => Math.sin(Math.PI * clamp(t / 0.7)) * (0.55 + 0.45 * rnd())); reverb(b, 0.2); return b; },
  paper() { const b = stereo(1.5); let g = 0, goal = 0;
    for (const [at, len, f, v] of [[0, 0.42, 2600, 0.6], [0.34, 0.5, 3400, 0.75], [0.82, 0.45, 2100, 0.4]]) noise(b, at, len, rand(-0.3, 0.3), v, (t) => f + 900 * Math.sin(t * 19), 0.8, (t) => { if (rnd() < 0.006) goal = Math.pow(rnd(), 2); g += (goal - g) * 0.01; return Math.sin(Math.PI * clamp(t / len)) * (0.18 + g); });
    reverb(b, 0.18); return b; },
  dissolve() { const b = stereo(4.4);
    for (let i = 0; i < 54; i++) { const t = 2.7 * Math.pow(i / 54, 0.85); bell(b, t + rand(0, 0.05), PENTA[Math.min(10, Math.floor(i / 54 * 8 + rand(0, 3)))] + (i % 9 === 0 ? 12 : 0), 0.085 * (1 - i / 70), rand(-0.8, 0.8)); }
    noise(b, 0, 3, 0, 0.16, (t) => 1400 + 1700 * t, 0.5, (t) => smooth(t / 0.9) * smooth((3 - t) / 1.6)); reverb(b, 1, 0.89); return b; },
  present() { const b = stereo(4.4); // satin slipping loose, the lid, then light
    noise(b, 0, 0.55, -0.2, 0.55, (t) => 1700 + 3200 * t, 0.7, (t) => Math.sin(Math.PI * clamp(t / 0.55)) * (0.7 + 0.3 * Math.sin(t * 90))); put(b, 0.36, 0.2, 0, 0.35, (t) => Math.sin(TAU * 150 * t) * Math.exp(-t * 24));
    PENTA.concat([100, 102]).forEach((n, i) => bell(b, 0.55 + i * 0.085, n, 0.13, (i % 3 - 1) * 0.6)); [50, 57, 62, 66, 69].forEach((n, i) => pad(b, 0.3, 1.2, n, 0.085, (i - 2) * 0.35)); reverb(b, 0.95, 0.87); return b; }
};

function save(name, b, kbps, level) {
  const isLoop = b.loop, n = b[0].length, extra = isLoop ? Math.round(PAD * SR) : 0, total = n + extra * 2;
  let peak = 0, sum = 0;
  for (const c of b) for (const v of c) { peak = Math.max(peak, Math.abs(v)); sum += v * v; }
  // music and beds are matched by loudness, effects by peak
  let gain = isLoop ? level / Math.sqrt(sum / n / 2) : level / peak;
  gain = Math.min(gain, 0.95 / peak);
  const pcm = new Float32Array(total * 2);
  for (let i = 0; i < total; i++) {
    const fade = isLoop ? 1 : smooth((n - 1 - i) / (0.3 * n)); // effects never end abruptly
    for (let c = 0; c < 2; c++) pcm[i * 2 + c] = b[c][(i - extra + n) % n] * gain * fade;
  }
  return new Promise((ok, bad) => {
    const p = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', SR, '-ac', 2, '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', kbps + 'k', path.join(out, name + '.mp3')], { stdio: ['pipe', 'inherit', 'inherit'] });
    p.on('close', (code) => (code ? bad(new Error(name)) : (console.log(name.padEnd(15), (total / SR).toFixed(2) + 's', 'gain', gain.toFixed(2)), ok())));
    p.stdin.end(Buffer.from(pcm.buffer));
  });
}

const only = process.argv.slice(2), want = (n) => !only.length || only.includes(n);
const jobs = [];
for (const [name, make] of Object.entries(music)) if (want('music-' + name)) jobs.push(save('music-' + name, make(), 80, 0.075));
for (const [name, make] of Object.entries(sfx)) if (want(name)) jobs.push(save(name, make(), 72, name === 'river' ? 0.075 : 0.85));
await Promise.all(jobs);
