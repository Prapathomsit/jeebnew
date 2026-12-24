// Turns 21 hand landmarks into "finger X just touched the thumb" events.
const TIPS = [8, 12, 16, 20];
export const BASE_ON = [0.34, 0.35, 0.37, 0.39];
const TRAVEL = 0.12; // a finger must close at least this much since the last tap
const REOPEN = 0.1;
const REST = 0.12; // same finger cannot really tap twice faster than this (seconds)

export function palmSize(p) {
  const d = (a, b) => Math.hypot(p[a].x - p[b].x, p[a].y - p[b].y);
  return Math.max(d(0, 9), d(5, 17) * 1.25, 1e-4);
}

export function pinchDistances(p) {
  const s = palmSize(p), th = p[4];
  return TIPS.map(i => {
    const q = p[i];
    return Math.hypot(q.x - th.x, q.y - th.y, 0.5 * ((q.z || 0) - (th.z || 0))) / s;
  });
}

export class PinchDetector {
  constructor(sensitivity = 1) { this.sensitivity = sensitivity; this.reset(); }
  reset() { this.lastAt = [-9, -9, -9, -9]; this.peak = [0, 0, 0, 0]; this.low = [null, null, null, null]; this.prev = null; this.prevT = 0; this.held = -1; this.d = [9, 9, 9, 9]; }

  // p: landmarks in square units (x already scaled by aspect ratio); t: seconds
  update(p, t) {
    const d = pinchDistances(p);
    this.d = d;
    const on = BASE_ON.map(v => v * this.sensitivity);
    let n = 0;
    for (let i = 1; i < 4; i++) if (d[i] - on[i] < d[n] - on[n]) n = i;
    let event = null;
    for (let i = 0; i < 4; i++) {
      if (this.low[i] !== null) { // already used by a tap: must open again before it counts
        this.low[i] = Math.min(this.low[i], d[i]);
        if (d[i] < this.low[i] + REOPEN) { this.peak[i] = d[i]; continue; }
        this.low[i] = null;
      }
      this.peak[i] = Math.max(this.peak[i], d[i]);
    }
    if (d[n] < on[n] && this.peak[n] - d[n] > TRAVEL && t - this.lastAt[n] > REST) {
      let at = t;
      if (this.prev && this.prev[n] > on[n]) {
        const f = (this.prev[n] - on[n]) / (this.prev[n] - d[n]);
        at = this.prevT + (t - this.prevT) * f;
      }
      const alts = [0, 1, 2, 3].filter(i => i !== n && d[i] < on[i] * 1.25 && d[i] - d[n] < 0.12);
      event = { finger: n, t: at, alts };
      this.held = n; this.lastAt[n] = t;
      for (let i = 0; i < 4; i++) { this.peak[i] = d[i]; if (d[i] < on[i]) this.low[i] = d[i]; }
    }
    if (this.held >= 0 && d[this.held] > on[this.held] + 0.1) this.held = -1;
    this.prev = d; this.prevT = t;
    return event;
  }
}
