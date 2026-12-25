// Draws the player's hand as a cartoon mitt, straight from the 21 landmarks.
import { FINGERS } from './lanes.js';
import { palmSize } from './pinch.js';
const INK = '#1b1330', SKIN = '#f7b183', SHADE = '#d98a62';

// Rest pose, thumb on the left, palm size = 1.
const REST = [[0, 0], [-.32, -.2], [-.6, -.48], [-.82, -.74], [-1, -.98], [-.28, -.95], [-.4, -1.38], [-.46, -1.64], [-.51, -1.88],
  [0, -1], [-.02, -1.5], [-.03, -1.79], [-.04, -2.05], [.25, -.93], [.32, -1.38], [.36, -1.65], [.39, -1.9], [.47, -.78], [.62, -1.1], [.71, -1.3], [.79, -1.5]];
const MEET = [[-.52, -.98], [-.2, -.82], [.08, -.7], [.33, -.55]];
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];

// Puppet hand for the menu and for keyboard / touch play. k[f] = 0..1 how pinched.
export function puppet(k) {
  const p = REST.map(v => v.slice());
  let f = 0; for (let i = 1; i < 4; i++) if (k[i] > k[f]) f = i;
  for (let i = 0; i < 4; i++) {
    const a = 5 + i * 4, m = MEET[i], q = k[i], b = REST[a];
    const pip = [b[0] + (REST[a + 1][0] - b[0]) * .8 + (m[0] - b[0]) * .12, b[1] - .3];
    p[a + 1] = mix(REST[a + 1], pip, q); p[a + 2] = mix(REST[a + 2], mix(pip, m, .45), q); p[a + 3] = mix(REST[a + 3], [m[0] + .02, m[1] - .06], q);
  }
  const m = MEET[f], q = k[f];
  p[2] = mix(REST[2], [-.46, -.42], q); p[3] = mix(REST[3], mix([-.46, -.42], m, .55), q); p[4] = mix(REST[4], [m[0] - .03, m[1] + .07], q);
  return p.map(([x, y]) => ({ x, y, z: 0 }));
}

// Any hand size/distance → same on-screen size, still following the player around a little.
export function frameHand(lm, area, view) {
  const s = palmSize(lm), S = Math.min(area.h / 3.9, area.w / 2.9);
  const cx = (lm[0].x + lm[9].x) / 2, cy = (lm[0].y + lm[9].y) / 2;
  let ox = area.x + area.w / 2, oy = area.y + area.h * 0.67;
  if (view) { ox += (cx / view - .5) * area.w * .3; oy += (cy - .55) * area.h * .16; }
  return { S, pts: lm.map(p => ({ x: ox + (p.x - cx) / s * S, y: oy + (p.y - cy) / s * S, z: p.z })) };
}

export function drawHand(c, pts, S, glow = [0, 0, 0, 0]) {
  const w = [.4, .36, .37, .35, .29].map(v => v * S), ink = Math.max(3, S * .055);
  const path = ids => { c.beginPath(); ids.forEach((i, n) => (n ? c.lineTo(pts[i].x, pts[i].y) : c.moveTo(pts[i].x, pts[i].y))); };
  const line = (ids, col, lw) => { path(ids); c.strokeStyle = col; c.lineWidth = lw; c.stroke(); };
  const fingers = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
  const palm = (col, lw) => { path([0, 1, 2, 5, 9, 13, 17]); c.closePath(); c.fillStyle = c.strokeStyle = col; c.lineWidth = lw; c.stroke(); c.fill(); };
  c.save(); c.lineCap = c.lineJoin = 'round';

  // sleeve
  const a = Math.atan2(pts[0].y - pts[9].y, pts[0].x - pts[9].x) - Math.PI / 2;
  c.save(); c.translate(pts[0].x, pts[0].y); c.rotate(a);
  c.fillStyle = '#c9202f'; c.strokeStyle = INK; c.lineWidth = ink;
  c.beginPath(); c.moveTo(-.44 * S, .2 * S); c.lineTo(-.56 * S, 3 * S); c.lineTo(.56 * S, 3 * S); c.lineTo(.44 * S, .2 * S); c.closePath(); c.fill(); c.stroke();
  c.restore();

  palm(INK, S * .34 + ink * 2);
  fingers.forEach((f, i) => line(f, INK, w[i] + ink * 2));
  palm(SKIN, S * .34);
  fingers.forEach((f, i) => line(f, SKIN, w[i]));
  // palm creases
  const at = (i, j, k) => ({ x: pts[i].x + (pts[j].x - pts[i].x) * k, y: pts[i].y + (pts[j].y - pts[i].y) * k });
  c.strokeStyle = SHADE; c.lineWidth = S * .025;
  const q = (p, m, r) => { c.beginPath(); c.moveTo(p.x, p.y); c.quadraticCurveTo(m.x, m.y, r.x, r.y); c.stroke(); };
  q(at(5, 0, .22), at(9, 0, .5), at(0, 9, .12)); q(at(5, 0, .2), at(9, 0, .38), at(17, 0, .42)); q(at(17, 0, .16), at(13, 0, .26), at(9, 0, .1));

  // folded fingers are redrawn on top of the palm, with their own outline
  const cap = (f, i, col) => {
    const t = pts[f[3]], d = pts[f[2]], b = { x: t.x + (d.x - t.x) * .5, y: t.y + (d.y - t.y) * .5 };
    c.lineWidth = w[i] + ink * .1; c.strokeStyle = col; c.beginPath(); c.moveTo(b.x, b.y); c.lineTo(t.x, t.y); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.38)'; c.lineWidth = w[i] * .16;
    const nx = -(t.y - d.y), ny = t.x - d.x, l = Math.hypot(nx, ny) || 1, o = w[i] * .24;
    c.beginPath(); c.moveTo(b.x - nx / l * o, b.y - ny / l * o); c.lineTo(t.x - nx / l * o, t.y - ny / l * o); c.stroke();
  };
  const len = (i, j) => Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
  for (const i of [4, 3, 2, 1]) {
    const f = fingers[i];
    if (len(f[3], 0) < len(f[1], 0) * 1.08) {
      line(f.slice(1), 'rgba(90,30,30,.28)', w[i] + ink * 5);
      line(f.slice(1), INK, w[i] + ink * 2); line(f, SKIN, w[i]);
    }
    const g = glow[i - 1];
    if (g > 0) { c.globalAlpha = .28 * g; line(f.slice(2), FINGERS[i - 1].color, w[i] + S * .36); line(f.slice(2), FINGERS[i - 1].color, w[i] + S * .2); c.globalAlpha = 1; }
    cap(f, i, FINGERS[i - 1].color);
  }
  line([2, 3, 4], INK, w[0] + ink * 2); line([1, 2, 3, 4], SKIN, w[0]); cap(fingers[0], 0, '#f4f7ff');

  // fluffy cuff
  c.translate(pts[0].x, pts[0].y); c.rotate(a);
  const puff = (r, col) => { c.fillStyle = col; c.beginPath(); for (let i = -4; i <= 4; i++) for (const y of [.26, .44]) { c.moveTo(i * .135 * S + r, y * S); c.arc(i * .135 * S, y * S, r, 0, 7); } c.fill(); };
  puff(.145 * S + ink, INK); puff(.145 * S, '#fdfdff');
  c.fillStyle = '#1f9a55'; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(s * .13 * S, .33 * S, .13 * S, .06 * S, s * -.35, 0, 7); c.fill(); }
  c.fillStyle = '#e5253a'; for (const [x, y] of [[-.03, .31], [.04, .33], [0, .38]]) { c.beginPath(); c.arc(x * S, y * S, .045 * S, 0, 7); c.fill(); }
  c.restore();
}
