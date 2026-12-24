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

// Clock contract: at(perfMs) → song seconds; negative during the count-in.
export class BufferPlayer {
  constructor(stems, duration) { this.stems = stems; this.duration = duration; }
  async start(lead = 3) {
    this.t0 = this.last = null;
    const c = this.c = audio();
    await c.resume();
    this.t0 = c.currentTime + lead;
    this.nodes = this.stems.map(s => {
      const src = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter();
      src.buffer = s.buffer; f.type = 'lowpass'; f.frequency.value = 20000;
      src.connect(f).connect(g).connect(c.destination); src.start(this.t0);
      return { src, g, f, role: s.role };
    });
  }
  at(perf = performance.now()) {
    const c = this.c;
    if (this.t0 == null) return -3; // sound is still waking up
    let base = c.currentTime - (c.outputLatency || c.baseLatency || 0), p = performance.now();
    const ts = c.getOutputTimestamp?.();
    if (ts && ts.performanceTime > 0 && Math.abs(p - ts.performanceTime) < 300 && ts.contextTime > 0 && Math.abs(c.currentTime - ts.contextTime) < 0.6) {
      base = ts.contextTime; p = ts.performanceTime;
    }
    let raw = base - this.t0 + (perf - p) / 1000;
    if (perf >= performance.now() - 5 && c.state === 'running') { // smooth out clock jitter for drawing
      const pred = this.last ? this.last.v + (perf - this.last.p) / 1000 : raw;
      raw = Math.abs(raw - pred) > 0.06 ? raw : pred + (raw - pred) * 0.08;
      this.last = { v: raw, p: perf };
    } else if (this.last && perf < this.last.p) raw = this.last.v - (this.last.p - perf) / 1000;
    return raw;
  }
  // Missing notes muffles the song; hitting them brings it back.
  mood(good) {
    const t = this.c.currentTime;
    for (const n of this.nodes) {
      if (n.role === 'melody') n.g.gain.setTargetAtTime(good ? 1 : 0.18, t, 0.03);
      if (n.role === 'full') n.f.frequency.setTargetAtTime(good ? 20000 : 1300, t, 0.05);
    }
  }
  async pause() { this.last = null; await this.c.suspend(); }
  async resume() { this.last = null; await this.c.resume(); }
  stop() { this.nodes?.forEach(n => { try { n.src.stop(); } catch {} n.g.disconnect(); }); this.nodes = null; this.c?.resume(); }
}

let ytReady;
export function loadYT() {
  return ytReady ||= new Promise((ok, no) => {
    window.onYouTubeIframeAPIReady = () => ok(window.YT);
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { ytReady = null; no(new Error('โหลดตัวเล่น YouTube ไม่ได้ ลองเช็กอินเทอร์เน็ต')); };
    document.head.append(s);
  });
}

export class YouTubePlayer {
  constructor(videoId, box) { this.id = videoId; this.box = box; }
  async load() {
    const YT = await loadYT(), el = document.createElement('div');
    this.box.replaceChildren(el);
    await new Promise((ok, no) => {
      const late = setTimeout(() => no(new Error('YouTube ไม่ตอบ ลองใหม่อีกครั้ง')), 15000);
      this.p = new YT.Player(el, {
        width: '100%', height: '100%', videoId: this.id, playerVars: { playsinline: 1, controls: 1, rel: 0 },
        events: {
          onReady: () => { clearTimeout(late); ok(); },
          onError: () => { clearTimeout(late); this.onError?.(); no(new Error('คลิปนี้เจ้าของไม่ให้เล่นนอก YouTube ลอง link อื่น')); },
          onStateChange: e => { this.state = e.data; this.last = null; this.onState?.(e.data); },
        },
      });
    });
    this.title = this.p.getVideoData?.().title || 'เพลงจาก YouTube';
  }
  get duration() { return this.p.getDuration() || 0; }
  async start(lead = 3) { this.lead = performance.now() + lead * 1000; this.p.pauseVideo(); this.p.seekTo(0, true); this.began = false; this.asked = 0; this.last = null; }
  at(perf = performance.now()) {
    if (!this.began) {
      const v = (perf - this.lead) / 1000;
      if (v < 0) return v;
      if (!this.asked) { this.asked = perf; this.p.playVideo(); }
      if (this.state !== 1) return 0;
      this.began = true;
    }
    const raw = this.p.getCurrentTime();
    if (this.state !== 1) return raw;
    const now = performance.now();
    if (!this.last) this.last = { v: raw, p: now, raw };
    else if (now - this.last.p > 4) {
      const pred = this.last.v + (now - this.last.p) / 1000, off = raw - pred;
      const v = Math.abs(off) > 0.35 ? raw : raw !== this.last.raw ? pred + off * 0.06 : pred;
      this.last = { v, p: now, raw };
    }
    return this.last.v + (perf - this.last.p) / 1000;
  }
  get blocked() { return !this.began && this.asked && performance.now() - this.asked > 2500; } // phone refused autoplay
  play() { this.p.playVideo(); }
  mood() {}
  async pause() { this.p.pauseVideo(); }
  async resume() { this.last = null; if (this.began) this.p.playVideo(); else this.lead = performance.now() + 2000; }
  stop() { try { this.p.destroy(); } catch {} this.box.replaceChildren(); }
}
