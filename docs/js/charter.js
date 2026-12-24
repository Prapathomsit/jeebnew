// Listens to any song (mono samples) and writes a chart for it: onsets → beat grid → pitch → fingers.
import { assignLanes, thin, MIN_GAP } from './lanes.js';
export const SR = 22050;
const N = 2048, HOP = 441, FPS = SR / HOP;

function makeFFT(n) {
  const cos = new Float32Array(n / 2), sin = new Float32Array(n / 2), rev = new Uint32Array(n), bits = Math.log2(n);
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = Math.sin(2 * Math.PI * i / n); }
  for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b); rev[i] = r; }
  return (re, im) => {
    for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let size = 2; size <= n; size *= 2) {
      const h = size / 2, st = n / size;
      for (let i = 0; i < n; i += size) for (let j = 0, k = 0; j < h; j++, k += st) {
        const a = i + j, b = a + h, tr = re[b] * cos[k] + im[b] * sin[k], ti = im[b] * cos[k] - re[b] * sin[k];
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
      }
    }
  };
}

export async function analyse(x, onProgress = () => {}) {
  const frames = Math.max(0, Math.floor((x.length - N) / HOP));
  if (frames < FPS * 5) throw new Error('เพลงสั้นเกินไป ต้องยาวอย่างน้อย 5 วินาที');
  const fft = makeFFT(N), win = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
  const re = new Float32Array(N), im = new Float32Array(N), bins = 768; // up to ~8.3 kHz
  let prev = new Float32Array(bins), cur = new Float32Array(bins);
  const flux = new Float32Array(frames), P0 = 50, PN = 40, sal = new Float32Array(frames * PN);
  for (let f = 0; f < frames; f++) {
    for (let i = 0; i < N; i++) { re[i] = x[f * HOP + i] * win[i]; im[i] = 0; }
    fft(re, im);
    let s = 0;
    for (let b = 1; b < bins; b++) {
      const m = Math.hypot(re[b], im[b]);
      cur[b] = Math.log1p(m * 4);
      const d = cur[b] - prev[b];
      if (d > 0) s += d * (b < 10 ? 2.2 : b < 190 ? 1 : 0.45);
    }
    flux[f] = f ? s : 0;
    for (let k = 0; k < PN; k++) {
      const c = 440 * 2 ** ((P0 + k - 69) / 12) * N / SR;
      let v = 0;
      for (let h = 1; h <= 3; h++) { const b = c * h, i = b | 0; if (i + 1 < bins) v += Math.max(cur[i], cur[i + 1]) / h; }
      sal[f * PN + k] = v;
    }
    [prev, cur] = [cur, prev];
    if (f % 400 === 0) { onProgress(f / frames); await new Promise(r => setTimeout(r)); }
  }

  // local-average normalised onset envelope
  const env = new Float32Array(frames), W = Math.round(FPS * 0.5);
  let sum = 0;
  const pre = new Float64Array(frames + 1);
  for (let i = 0; i < frames; i++) pre[i + 1] = pre[i] + flux[i];
  for (let i = 0; i < frames; i++) {
    const a = Math.max(0, i - W), b = Math.min(frames, i + W);
    env[i] = Math.max(0, flux[i] - (pre[b] - pre[a]) / (b - a) * 1.1);
    sum += env[i];
  }
  const mean = sum / frames || 1;
  for (let i = 0; i < frames; i++) env[i] /= mean;

  // tempo by autocorrelation, gently preferring ~115 bpm
  let bestLag = 0, best = -1;
  const ac = lag => { let v = 0; for (let i = lag; i < frames; i++) v += Math.min(env[i], 8) * Math.min(env[i - lag], 8); return v / (frames - lag); };
  for (let lag = Math.round(FPS * 60 / 185); lag <= Math.round(FPS * 60 / 65); lag++) {
    const bpm = 60 * FPS / lag, prior = Math.exp(-0.5 * (Math.log2(bpm / 115) / 0.7) ** 2);
    const v = (ac(lag) + 0.5 * ac(lag * 2)) * prior;
    if (v > best) { best = v; bestLag = lag; }
  }

  // beat tracking (Ellis dynamic programming)
  const score = new Float32Array(frames), back = new Int32Array(frames).fill(-1);
  for (let i = 0; i < frames; i++) {
    let bs = 0, bi = -1;
    for (let j = i - Math.round(bestLag * 1.6); j <= i - Math.round(bestLag * 0.6); j++) {
      if (j < 0) continue;
      const v = score[j] - 60 * Math.log((i - j) / bestLag) ** 2;
      if (bi < 0 || v > bs) { bs = v; bi = j; }
    }
    score[i] = Math.min(env[i], 8) + (bi >= 0 ? Math.max(0, bs) : 0);
    back[i] = bi >= 0 && bs > 0 ? bi : -1;
  }
  let e = frames - 1;
  for (let i = Math.max(0, frames - bestLag * 2); i < frames; i++) if (score[i] > score[e]) e = i;
  const beats = [];
  for (let i = e; i >= 0; i = back[i]) beats.unshift(i);

  // candidate notes on the beat / half / quarter grid, snapped to the real onset
  const time = f => (f * HOP + N * 0.5 + HOP) / SR;
  const cands = [];
  for (let b = 0; b + 1 < beats.length; b++) for (let q = 0; q < 4; q++) {
    const c = beats[b] + (beats[b + 1] - beats[b]) * q / 4;
    let pk = -1, pv = 0;
    for (let f = Math.max(0, Math.round(c - 2)); f <= Math.min(frames - 1, Math.round(c + 2)); f++) if (env[f] > pv) { pv = env[f]; pk = f; }
    if (pk < 0 || pv < (q === 0 ? 0.5 : q === 2 ? 1.0 : 1.8)) continue;
    let bp = 0, bv = -1;
    for (let k = 0; k < PN; k++) {
      let v = 0;
      for (let f = pk + 1; f < Math.min(frames, pk + 7); f++) v += sal[f * PN + k];
      const pvBefore = pk > 3 ? sal[(pk - 3) * PN + k] * 2 : 0; // favour what just started sounding
      v -= pvBefore;
      if (v > bv) { bv = v; bp = k; }
    }
    cands.push({ t: time(pk), p: P0 + bp, w: Math.min(pv, 8) * [1.7, 0.8, 1.15, 0.8][q] });
  }
  return { cands, bpm: 60 * FPS / bestLag, duration: x.length / SR };
}

export function chartFrom(cands, diff) {
  const gap = MIN_GAP[diff];
  const notes = thin(cands.map(c => ({ ...c })), diff === 'hard' ? 0.2 : gap);
  assignLanes(notes, 0.8, 12);
  // the same finger twice in a hurry is very hard to pinch: move the second one next door
  for (let i = 1; i < notes.length; i++) {
    const a = notes[i - 1], b = notes[i];
    if (a.lane === b.lane && b.t - a.t < 0.3) b.lane = b.lane === 3 ? 2 : b.lane + 1;
  }
  return notes.map(({ t, p, lane }) => ({ t, p, lane }));
}

// ---- tap tempo, for YouTube links where a web page cannot read the audio ----
export function fitTaps(taps) {
  if (taps.length < 8) return null;
  const gaps = taps.slice(1).map((t, i) => t - taps[i]).sort((a, b) => a - b), med = gaps[gaps.length >> 1];
  if (med < 0.2 || med > 1.6) return null;
  let k = 0;
  const pts = taps.map((t, i) => { if (i) k += Math.max(1, Math.round((t - taps[i - 1]) / med)); return [k, t]; });
  const n = pts.length, mx = pts.reduce((s, p) => s + p[0], 0) / n, my = pts.reduce((s, p) => s + p[1], 0) / n;
  const period = pts.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / pts.reduce((s, p) => s + (p[0] - mx) ** 2, 0);
  const t0 = my - period * mx;
  const err = Math.sqrt(pts.reduce((s, p) => s + (p[1] - t0 - period * p[0]) ** 2, 0) / n);
  return { period, t0, err, steady: err < period * 0.16 };
}

export function beatChart({ period, t0 }, duration, diff, seed = 1) {
  let r = seed >>> 0 || 1;
  const rnd = () => ((r = Math.imul(r ^ (r >>> 15), 2246822519) + 0x9e3779b9 >>> 0) / 2 ** 32);
  while (period < 0.36) period *= 2;
  const pats = { easy: ['1010', '1110', '1010', '1110'], mid: ['1010', '1110', '1111', '1011'], hard: ['1111', '1111', '1110', '1111'] }[diff];
  const step = diff === 'hard' ? period / 2 : period, out = [];
  if (diff === 'easy' && period > 0.7) pats.splice(0, 4, '1111', '1110', '1111', '1011');
  let lane = 1, motif = [], i = 0;
  const from = Math.max(0, t0 % period);
  for (let bar = 0; ; bar++) {
    if (bar % 4 === 0) motif = Array.from({ length: 4 }, () => [Math.floor(rnd() * 3) - 1, Math.floor(rnd() * 3) - 1, rnd() < 0.5 ? 1 : -1, rnd() < 0.5 ? 1 : -1]);
    const pat = bar % 4 === 3 ? pats[2] : pats[bar % 2 ? 1 : 0];
    for (let s = 0; s < 4; s++, i++) {
      const t = from + i * step;
      if (t > duration - 1) return out;
      if (pat[s] !== '1') continue;
      let mv = motif[bar % 4][s];
      if (diff === 'hard' && !mv) mv = 1;
      lane += mv; if (lane < 0) lane = 1; if (lane > 3) lane = 2;
      if (t >= t0 - period * 0.5) out.push({ t, lane, p: 60 + lane * 3 });
    }
  }
}
