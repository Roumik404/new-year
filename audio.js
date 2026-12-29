/*
 * All sound on the site. Nothing plays before unlock(), which must be called from a tap.
 *   audio.preload([...])          fetch files early
 *   audio.play('chime', { vol, rate, pan })
 *   audio.loop('river', vol, fadeSeconds)   vol 0 fades it out
 *   audio.music('bridge')         cross-fades to that scene's music, null for silence
 *   audio.hush(fadeSeconds)       ends the effects still ringing
 */
window.createAudio = function () {
  'use strict';

  const PAD = 0.25; // every loop file carries this much of itself at both ends, so MP3 padding is never heard
  const MUSIC = 0.5;
  let ctx = null, master = null, unlocked = false, muted = false;
  const files = {}, buffers = {}, loops = {}, ringing = new Set();
  let track = null;

  const fetchFile = (key) => files[key] || (files[key] = fetch(`sounds/${key}.mp3`)
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
    .catch(() => null));

  function load(key) {
    return buffers[key] || (buffers[key] = fetchFile(key)
      .then((data) => data && new Promise((ok) => ctx.decodeAudioData(data, ok, () => ok(null))))
      .then((buffer) => { if (!buffer) { delete files[key]; delete buffers[key]; } return buffer; }));
  }

  function preload(keys) { keys.forEach((k) => (unlocked ? load(k) : fetchFile(k))); }

  function unlock() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!ctx) {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 1;
      const limiter = ctx.createDynamicsCompressor(); // keeps a busy sky from clipping
      limiter.threshold.value = -10; limiter.ratio.value = 6;
      master.connect(limiter).connect(ctx.destination);
    }
    if (ctx.state !== 'running' && !document.hidden) ctx.resume().catch(() => {});
    if (unlocked) return;
    unlocked = true;
    Object.keys(files).forEach(load);
    // whatever the scene already asked for starts now
    const wanted = track, beds = Object.entries(loops);
    track = null;
    if (wanted) music(wanted);
    beds.forEach(([key, l]) => { delete loops[key]; loop(key, l.vol, 1); });
  }

  function play(key, { vol = 0.8, rate = 1, pan = 0 } = {}) {
    if (!unlocked || muted || document.hidden) return;
    const asked = ctx.currentTime;
    load(key).then((buffer) => {
      if (!buffer || muted) return;
      const late = ctx.currentTime - asked;
      // a slow download must not play out of step: join long sounds midway, skip short ones
      if (late > 0.3 && buffer.duration < 5) return;
      const src = ctx.createBufferSource(), gain = ctx.createGain();
      src.buffer = buffer;
      src.playbackRate.value = rate;
      gain.gain.value = vol;
      let last = src.connect(gain);
      if (ctx.createStereoPanner && pan) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); last = gain.connect(p); }
      last.connect(master);
      const entry = { src, gain };
      ringing.add(entry);
      src.onended = () => { ringing.delete(entry); last.disconnect(); };
      src.start(0, late > 0.3 ? late : 0);
    });
  }

  function hush(fade = 0.6) {
    for (const { src, gain } of ringing) {
      gain.gain.setTargetAtTime(0, ctx.currentTime, fade / 3);
      src.stop(ctx.currentTime + fade * 1.6);
    }
  }

  // endless sound with its own fader
  function startLoop(key, vol, fade) {
    const l = { vol, gain: ctx.createGain(), stopped: false };
    l.gain.gain.value = 0;
    l.gain.connect(master);
    load(key).then((buffer) => {
      if (!buffer || l.stopped) return;
      l.src = ctx.createBufferSource();
      l.src.buffer = buffer;
      l.src.loop = true;
      l.src.loopStart = PAD;
      // the decoder may add a few milliseconds, so measure from the composed length
      l.src.loopEnd = PAD + (Math.abs(buffer.duration - 27.1667) < 0.3 ? 26.66667 : 9.6);
      l.src.connect(l.gain);
      l.src.start(0, PAD);
      l.gain.gain.setTargetAtTime(l.vol, ctx.currentTime, fade / 3);
    });
    return l;
  }
  function endLoop(l, fade) {
    l.stopped = true;
    if (!l.src) return;
    l.gain.gain.setTargetAtTime(0, ctx.currentTime, fade / 3);
    l.src.stop(ctx.currentTime + fade * 2);
    l.src.onended = () => l.gain.disconnect();
  }

  function loop(key, vol, fade = 2) {
    const l = loops[key];
    if (!vol) { if (l) { if (l.gain) endLoop(l, fade); delete loops[key]; } return; }
    if (l) { l.vol = vol; if (l.gain) l.gain.gain.setTargetAtTime(vol, ctx.currentTime, fade / 3); return; }
    loops[key] = unlocked ? startLoop(key, vol, fade) : { vol };
  }

  function music(name) {
    if (!unlocked) { track = name; return; }
    if (track && track.name === name) return;
    if (track) endLoop(track, 2.4);
    track = name ? Object.assign(startLoop('music-' + name, MUSIC, 2.6), { name }) : null;
  }

  function setMuted(value) {
    muted = value;
    if (!ctx) return;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.03);
  }

  // away from the tab everything pauses, and picks up exactly where it was
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend().catch(() => {});
    else ctx.resume().catch(() => {});
  });

  return {
    preload, unlock, play, loop, music, hush, setMuted,
    get muted() { return muted; },
    // for tests: what is sounding now
    get state() { return { ctx: ctx && ctx.state, muted, level: master && master.gain.value, music: track && (track.name || track), loops: Object.keys(loops), ringing: ringing.size, loaded: Object.keys(buffers) }; }
  };
};
