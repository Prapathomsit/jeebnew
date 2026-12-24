// Renders the built-in carols to audio in the browser, so there are no music files to host.
import { parseSong } from './songs.js';
const hz = m => 440 * 2 ** ((m - 69) / 12);

export function bell(ctx, out, m, t, vol = 0.3, len = 1.6) {
  [[1, 1, 1], [2.0, 0.45, 0.6], [3.01, 0.2, 0.35], [5.4, 0.12, 0.14]].forEach(([r, a, d]) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = hz(m) * r;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol * a, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0004, t + len * d);
    o.connect(g).connect(out);
    o.start(t); o.stop(t + len * d + 0.02);
  });
}

function impulse(ctx) {
  const n = ctx.sampleRate * 1.6 | 0, b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
  }
  return b;
}

function bus(ctx, wet) {
  const input = ctx.createGain(), rev = ctx.createConvolver(), g = ctx.createGain(), comp = ctx.createDynamicsCompressor();
  rev.buffer = impulse(ctx); g.gain.value = wet;
  input.connect(comp); input.connect(rev).connect(g).connect(comp); comp.connect(ctx.destination);
  return input;
}

const offline = sec => new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(2, Math.ceil(sec * 44100), 44100);

export async function renderSong(song) {
  const s = parseSong(song), len = s.duration + 2.2;

  const mel = offline(len), mo = bus(mel, 0.16);
  for (const n of s.notes) { bell(mel, mo, n.p + 12, n.t, 0.26); bell(mel, mo, n.p, n.t, 0.2, 1.1); }

  const bak = offline(len), bo = bus(bak, 0.2), lp = bak.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = 1100; lp.connect(bo);
  const noise = bak.createBuffer(1, 4410, 44100), nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  const tone = (type, m, t, d, v, out) => {
    const o = bak.createOscillator(), g = bak.createGain();
    o.type = type; o.frequency.value = hz(m);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.02);
    g.gain.setTargetAtTime(0, t + d * 0.55, d * 0.22);
    o.connect(g).connect(out); o.start(t); o.stop(t + d * 1.6);
  };
  for (const c of s.chords) {
    const bar = song.bar * s.spb;
    tone('triangle', c.tones[0] - 12, c.t, bar * 0.6, 0.3, bo);
    c.tones.forEach(m => tone('sawtooth', m + 12, c.t, bar, 0.045, lp));
    for (let b = 1; b < song.bar; b++) c.tones.slice(1).forEach(m => tone('triangle', m + 12, c.t + b * s.spb, s.spb * 0.4, 0.09, bo));
    for (let b = 0; b < song.bar * 2; b++) { // sleigh bells
      const src = bak.createBufferSource(), hp = bak.createBiquadFilter(), g = bak.createGain(), t = c.t + b * s.spb / 2;
      src.buffer = noise; hp.type = 'bandpass'; hp.frequency.value = 8200; hp.Q.value = 2.5;
      g.gain.setValueAtTime(b % 2 ? 0.07 : 0.17, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      src.connect(hp).connect(g).connect(bo); src.start(t); src.stop(t + 0.08);
    }
  }
  const [melody, backing] = await Promise.all([render(mel), render(bak)]);
  return { melody, backing, notes: s.notes, duration: s.duration + 1.2, spb: s.spb };
}

const render = c => new Promise((ok, no) => { c.oncomplete = e => ok(e.renderedBuffer); const p = c.startRendering(); p?.catch?.(no); });
