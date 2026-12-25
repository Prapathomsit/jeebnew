import { FINGERS } from './lanes.js';
const KEYS = globalThis.matchMedia?.('(hover: hover)').matches;
export const PERFECT = 0.085, GOOD = 0.19;
const TRAVEL = { easy: 1.9, mid: 1.6, hard: 1.35 };

export function loadLag() { try { return Number(localStorage.getItem('jeeb.lag')) || 0; } catch { return 0; } }

export class Game {
  constructor({ notes, player, duration, diff, title, sub, source }) {
    Object.assign(this, { player, duration, diff, title, sub, source });
    this.notes = notes.map(n => ({ t: n.t, lane: n.lane, p: n.p, state: 0 }));
    this.travel = TRAVEL[diff];
    this.score = 0; this.combo = 0; this.best = 0; this.perfect = 0; this.good = 0; this.miss = 0;
    this.byLane = [0, 1, 2, 3].map(() => ({ hit: 0, miss: 0 }));
    this.head = 0; this.flash = [0, 0, 0, 0]; this.fx = []; this.pop = null; this.now = -3; this.missRun = 0;
    this.lag = source === 'camera' ? loadLag() : 0; this.errs = [];
  }
  start() { return this.player.start(3); }

  // perf: when the finger actually touched (performance.now timebase)
  tap(lane, perf, alts = []) {
    const t = this.player.at(perf) - this.lag;
    this.flash[lane] = 1;
    let hit = this.find(lane, t);
    for (const a of alts) if (!hit) hit = this.find(a, t); // neighbour finger also touching: trust the song
    this.learn(hit ? hit.lane : lane, t);
    if (!hit) return null;
    const e = Math.abs(t - hit.t), perfect = e <= PERFECT;
    hit.state = 1; hit.at = performance.now();
    this.combo++; this.best = Math.max(this.best, this.combo); this.missRun = 0;
    this[perfect ? 'perfect' : 'good']++; this.byLane[hit.lane].hit++;
    this.score += (perfect ? 100 : 60) * this.mult;
    this.pop = { text: perfect ? 'เป๊ะ!' : t < hit.t ? 'เร็วไปนิด' : 'ช้าไปนิด', color: perfect ? '#ffe06a' : '#cfe0ff', at: performance.now() };
    this.player.mood(true);
    return { note: hit, perfect };
  }
  find(lane, t) {
    for (let i = this.head; i < this.notes.length; i++) {
      const n = this.notes[i];
      if (n.t > t + GOOD) return null;
      if (n.lane === lane && !n.state && t - n.t <= GOOD) return n;
    }
    return null;
  }
  // Cameras differ in delay, so quietly learn this one from how early/late the player lands.
  learn(lane, t) {
    if (this.source !== 'camera') return;
    let b = null;
    for (const n of this.notes) { if (n.t > t + .4) break; if (n.lane === lane && Math.abs(n.t - t) < .38 && (b === null || Math.abs(n.t - t) < Math.abs(b))) b = t - n.t; }
    if (b === null) return;
    this.errs.push(b);
    if (this.errs.length < 6) return;
    const m = this.errs.slice().sort((a, b) => a - b)[3];
    this.lag = Math.max(-.12, Math.min(.35, this.lag + m * .5)); this.errs = [];
    try { localStorage.setItem('jeeb.lag', this.lag.toFixed(3)); } catch {}
  }
  get mult() { return 1 + Math.min(3, Math.floor(this.combo / 10)); }
  get accuracy() { const n = this.perfect + this.good + this.miss; return n ? (this.perfect + this.good * .6) / n : 0; }

  update(ms) {
    this.now = this.player.at(ms);
    const late = this.now - GOOD - (this.source === 'camera' ? Math.max(0, this.lag) + .16 : 0);
    while (this.head < this.notes.length && (this.notes[this.head].state || this.notes[this.head].t < late)) {
      const n = this.notes[this.head++];
      if (n.state) continue;
      n.state = 2; this.miss++; this.combo = 0; this.byLane[n.lane].miss++;
      if (++this.missRun >= 2) this.player.mood(false);
      this.pop = { text: 'พลาด', color: '#ff8b96', at: performance.now() };
    }
    if (this.now >= this.duration) this.done = true;
  }

  layout(W, H) {
    const port = H > W, short = H < 480;
    if (port) {
      const top = 112, h = Math.min(H * .43, 420);
      this.board = { x: 18, y: top, w: W - 36, h };
      this.area = { x: 0, y: top + h + 6, w: W, h: H - top - h - 6 };
    } else {
      const top = short ? 62 : 118, w = Math.min(W * .46, Math.max(370, (H - top) * .95));
      this.board = { x: Math.max(24, W * .25 - w / 2), y: top, w, h: H - top - (short ? 14 : 34) };
      this.area = { x: W * .5, y: H * .02, w: W * .5, h: H * .98 };
    }
  }
  laneX(f) { const b = this.board, i = this.flip ? 3 - f : f, p = 8, w = (b.w - p * 5) / 4; return { x: b.x + p + i * (w + p), w }; }
  laneAt(x, y) { const b = this.board; if (y < b.y) return -1; for (let f = 0; f < 4; f++) { const l = this.laneX(f); if (x >= l.x - 4 && x <= l.x + l.w + 4) return f; } return -1; }

  // Everything that looks the same each frame is painted once and then only copied.
  art(k, rh, ty) {
    const b = this.board, id = [b.x, b.y, b.w, b.h, k, this.flip, document.fonts?.check('600 20px Kanit', 'ก')].join();
    if (this.artId === id) return this.artwork;
    this.artId = id;
    const make = (w, h, paint) => { const cv = document.createElement('canvas'); cv.width = Math.ceil(w * k); cv.height = Math.ceil(h * k); const c = cv.getContext('2d'); c.scale(cv.width / w, cv.height / h); c.textAlign = 'center'; c.textBaseline = 'middle'; paint(c); return cv; };
    const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
    const w = this.laneX(0).w;
    const back = make(b.w + 48, b.h + 48, c => {
      c.translate(24 - b.x, 24 - b.y); c.fillStyle = '#080c1c'; rr(c, b.x, b.y, b.w, b.h, 14); c.fill(); c.clip();
      FINGERS.forEach((F, f) => { c.globalAlpha = .13; c.fillStyle = F.color; c.fillRect(this.laneX(f).x, b.y, w, b.h); });
    });
    const front = make(b.w + 48, b.h + 48, c => { // snow ledge
      c.translate(24 - b.x, 24 - b.y); c.strokeStyle = '#e9efff'; c.lineWidth = 4; rr(c, b.x, b.y, b.w, b.h, 14); c.stroke();
      c.fillStyle = '#f6f9ff'; c.beginPath(); for (let x = b.x - 6, i = 0; x <= b.x + b.w + 6; x += 13, i++) { const r = 9 + (i * 5 % 4) * 1.6; c.moveTo(x + r, b.y); c.arc(x, b.y, r, 0, 7); } c.fill();
    });
    const keys = FINGERS.map(F => make(w, rh * 2, c => {
      c.fillStyle = '#0a1024'; c.strokeStyle = F.color; c.lineWidth = 3; rr(c, 3, rh / 2, w - 6, rh, 10); c.fill(); c.stroke();
      c.fillStyle = F.color; c.font = `600 ${Math.min(20, w * .27)}px Kanit`; c.fillText(this.source === 'keys' && KEYS ? `${F.name} ${F.key}` : F.name, w / 2, rh + 1);
    }));
    const notes = FINGERS.map(F => make(w, rh * 2, c => {
      c.fillStyle = F.color; c.strokeStyle = '#0a1024'; c.lineWidth = 2; rr(c, 4, rh * .6, w - 8, rh * .8, 9); c.fill(); c.stroke();
      c.fillStyle = '#f6f9ff'; c.beginPath();
      const sw = (w - 14) / 5; for (let j = 0; j < 5; j++) { const cx = 7 + sw * (j + .5), r = sw * (.5 + (j * 7 % 3) * .06); c.moveTo(cx + r, rh * .64); c.ellipse(cx, rh * .64, r, rh * .13, 0, 0, 7); } c.fill();
      c.fillStyle = F.dark; c.font = `600 ${Math.min(19, w * .26)}px Kanit`; c.fillText(F.name, w / 2, rh + 3);
    }));
    return this.artwork = { back, front, keys, notes };
  }

  draw(c, dt) {
    const b = this.board, now = this.now, rh = Math.max(34, Math.min(50, b.h * .11)), ty = b.y + b.h - rh / 2 - 10, sp = (ty - b.y) / this.travel;
    const rr = (x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const A = this.art(c.getTransform().a, rh, ty);
    c.drawImage(A.back, b.x - 24, b.y - 24, b.w + 48, b.h + 48);
    c.save(); c.beginPath(); c.rect(b.x, b.y, b.w, b.h); c.clip();
    for (let f = 0; f < 4; f++) {
      const l = this.laneX(f), F = FINGERS[f];
      if (this.flash[f] > 0) { c.globalAlpha = this.flash[f] * .55; const g = c.createLinearGradient(0, b.y + b.h * .3, 0, b.y + b.h); g.addColorStop(0, F.color + '00'); g.addColorStop(1, F.color); c.fillStyle = g; c.fillRect(l.x, b.y, l.w, b.h); }
      c.globalAlpha = 1; this.flash[f] = Math.max(0, this.flash[f] - dt * 4.5);
      c.drawImage(A.keys[f], l.x, ty - rh, l.w, rh * 2);
    }
    let from = this.head; while (from > 0 && ty - (this.notes[from - 1].t - now) * sp < b.y + b.h + rh) from--;
    for (let i = from; i < this.notes.length; i++) {
      const n = this.notes[i], y = ty - (n.t - now) * sp;
      if (y < b.y - rh) break;
      if (n.state === 1) continue;
      const l = this.laneX(n.lane);
      c.globalAlpha = n.state === 2 ? .3 : 1; c.drawImage(A.notes[n.lane], l.x, y - rh, l.w, rh * 2);
    }
    c.globalAlpha = 1;
    c.restore();

    // frame: snow ledge and lights
    c.drawImage(A.front, b.x - 24, b.y - 24, b.w + 48, b.h + 48);
    const beat = Math.floor(Math.max(0, now) * 2);
    for (let i = 0, n = Math.floor(b.h / 42); i < n; i++) for (const s of [0, 1]) {
      const on = (i + s + beat) % 2; c.globalAlpha = on ? 1 : .4; c.fillStyle = FINGERS[(i + s) % 4].color;
      c.beginPath(); c.arc(s ? b.x + b.w + 7 : b.x - 7, b.y + 34 + i * 42, 4.5, 0, 7); c.fill();
    } c.globalAlpha = 1;

    // header
    const small = b.y < 100, W = b.w;
    c.textAlign = 'left'; c.fillStyle = '#fff'; c.font = `italic 800 ${small ? 20 : 26}px Kanit`; c.textBaseline = 'alphabetic';
    let title = this.title; const room = W - (small ? 170 : 60);
    if (c.measureText(title).width > room) { while (title.length > 4 && c.measureText(title + '…').width > room) title = title.slice(0, -1); title += '…'; }
    c.fillText(title, b.x, small ? 36 : 46);
    c.font = `600 ${small ? 17 : 20}px Kanit`; c.fillStyle = '#cfe0ff';
    const sc = this.score.toLocaleString('en');
    if (small) { c.textAlign = 'right'; c.fillText(sc, b.x + W - 46, 36); }
    else { c.fillText(sc, b.x, 78); c.textAlign = 'right'; if (this.mult > 1) { c.fillStyle = '#ffe06a'; c.fillText(`คะแนน ×${this.mult}`, b.x + W, 78); } }
    c.fillStyle = 'rgba(255,255,255,.2)'; c.fillRect(b.x, b.y - 20, W, 4); c.fillStyle = '#ffe06a'; c.fillRect(b.x, b.y - 20, W * Math.max(0, Math.min(1, now / this.duration)), 4);

    // judgement and combo
    c.textAlign = 'center'; const cx = b.x + b.w / 2, P = performance.now();
    const a = this.area, port = a.y > b.y + b.h, jx = a.x + a.w / 2, jy = port ? a.y + 34 : small ? 40 : 74; // beside the hand, never over the notes
    if (this.pop && P - this.pop.at < 520) {
      const k = (P - this.pop.at) / 520; c.globalAlpha = 1 - k * k; c.font = `italic 800 ${32 + 8 * Math.max(0, 1 - k * 5)}px Kanit`;
      c.lineWidth = 7; c.lineJoin = 'round'; c.strokeStyle = '#0a1024'; const y = jy - k * 8; c.strokeText(this.pop.text, jx, y); c.fillStyle = this.pop.color; c.fillText(this.pop.text, jx, y); c.globalAlpha = 1;
    }
    if (this.combo >= 4) { c.font = 'italic 800 24px Kanit'; c.lineWidth = 6; c.strokeStyle = '#0a1024'; const [x, y] = port ? [a.x + 14, a.y + 34] : [jx, jy + 36], s = port ? `×${this.combo}` : `${this.combo} ต่อเนื่อง`; if (port) c.textAlign = 'left'; c.strokeText(s, x, y); c.fillStyle = '#fff'; c.fillText(s, x, y); c.textAlign = 'center'; }
    if (now < 0) { const n = Math.ceil(-now); if (n <= 3) { const k = 1 - (-now % 1); c.font = `italic 800 ${120 - k * 24}px Kanit`; c.lineWidth = 14; c.strokeStyle = '#0a1024'; c.strokeText(n, cx, b.y + b.h * .5); c.fillStyle = '#ffe06a'; c.fillText(n, cx, b.y + b.h * .5); } }
  }
}
