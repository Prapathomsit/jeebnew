import { bell } from './synth.js';
let ctx;
export function audio() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    try { navigator.audioSession.type = 'playback'; } catch {} // iPhone: play even with the mute switch on
  }
  if (ctx.state !== 'running') ctx.resume();
  return ctx;
}
export const chime = (m, v = 0.16) => { const c = audio(); bell(c, c.destination, m, c.currentTime, v, 0.7); };

// Songs arrive at very different levels: bring quiet ones up without clipping.
export function loudness(buffer) {
  const d = buffer.getChannelData(0); let sum = 0, peak = 0, n = 0;
  for (let i = 0; i < d.length; i += 7) { sum += d[i] * d[i]; peak = Math.max(peak, Math.abs(d[i])); n++; }
  return Math.max(0.5, Math.min(6, 0.2 / (Math.sqrt(sum / n) || 1), 0.97 / (peak || 1)));
}

// Clock contract: at(perfMs) → song seconds; negative during the count-in.
export class BufferPlayer {
  constructor(stems, duration) { this.stems = stems; this.duration = duration; }
  async start(lead = 3) {
    this.t0 = this.off = null;
    const c = this.c = audio();
    await c.resume();
    this.t0 = c.currentTime + lead;
    this.nodes = this.stems.map(s => {
      const src = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter();
      src.buffer = s.buffer; g.gain.value = s.vol ?? 1; f.type = 'lowpass'; f.frequency.value = 20000;
      src.connect(f).connect(g).connect(c.destination); src.start(this.t0);
      return { src, g, f, role: s.role };
    });
  }
  // The audio clock moves in uneven steps, so follow it with a smooth offset from the page clock.
  at(perf = performance.now()) {
    const c = this.c;
    if (this.t0 == null) return -3; // sound is still waking up
    let base = c.currentTime - (c.outputLatency || c.baseLatency || 0), p = performance.now();
    const ts = c.getOutputTimestamp?.();
    if (ts && ts.performanceTime > 0 && Math.abs(p - ts.performanceTime) < 300 && ts.contextTime > 0 && Math.abs(c.currentTime - ts.contextTime) < 0.6) {
      base = ts.contextTime; p = ts.performanceTime;
    }
    const off = base - this.t0 - p / 1000;
    this.off = this.off == null || Math.abs(off - this.off) > 0.06 ? off : this.off + (off - this.off) * 0.04;
    return perf / 1000 + this.off;
  }
  // Missing notes dulls the song a little; it must always stay clearly audible.
  mood(good) {
    const t = this.c.currentTime;
    for (const n of this.nodes) {
      if (n.role === 'melody') n.g.gain.setTargetAtTime(good ? 1 : 0.5, t, 0.03);
      if (n.role === 'full') n.f.frequency.setTargetAtTime(good ? 20000 : 4000, t, 0.05);
    }
  }
  async pause() { this.off = null; await this.c.suspend(); }
  async resume() { this.off = null; await this.c.resume(); }
  stop() { this.nodes?.forEach(n => { try { n.src.stop(); } catch {} n.g.disconnect(); }); this.nodes = null; this.c?.resume(); }
}
