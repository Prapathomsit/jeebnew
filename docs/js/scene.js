// Winter night backdrop: painted once per resize, with live snow on top.
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

export class Scene {
  constructor() { this.flakes = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random(), r: .8 + Math.random() * 2.4, v: .02 + Math.random() * .045, p: Math.random() * 7 })); }
  resize(w, h, dpr) {
    this.w = w; this.h = h; seed = 7;
    const cv = this.cv = document.createElement('canvas'); cv.width = w * dpr; cv.height = h * dpr;
    const c = cv.getContext('2d'); c.scale(dpr, dpr);
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#070d26'); g.addColorStop(.6, '#1b2c63'); g.addColorStop(1, '#3a4f94');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 110; i++) { c.fillStyle = `rgba(255,255,255,${.2 + rnd() * .6})`; const r = rnd() * 1.3 + .3; c.fillRect(rnd() * w, rnd() * h * .55, r, r); }
    const u = Math.min(w, h), port = h > w, mx = w * (port ? .86 : .93), my = u * .11, mr = u * .055;
    const mg = c.createRadialGradient(mx, my, mr, mx, my, mr * 5); mg.addColorStop(0, 'rgba(255,244,205,.35)'); mg.addColorStop(1, 'rgba(255,244,205,0)');
    c.fillStyle = mg; c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff3cf'; c.beginPath(); c.arc(mx, my, mr, 0, 7); c.fill();
    c.fillStyle = '#efdcae'; for (const [x, y, r] of [[-.35, -.2, .2], [.3, .25, .26], [.1, -.5, .12]]) { c.beginPath(); c.arc(mx + x * mr, my + y * mr, r * mr, 0, 7); c.fill(); }
    const hor = h * (port ? .6 : .66);
    this.hill(c, hor - u * .1, u * .05, '#24386f', 2.2); this.forest(c, hor - u * .05, u * .1, '#17284f', 34);
    this.hill(c, hor, u * .035, '#6d82bd', 1.4); this.forest(c, hor + u * .015, u * .13, '#123a45', 16, true);
    for (const x of port ? [.12, .7] : [.52, .62, .87]) this.house(c, w * x, hor + u * .035, u * .06);
    this.hill(c, hor + u * .07, u * .03, '#a9b9e2', 1.1); this.hill(c, hor + u * .2, u * .03, '#d3ddf5', .8);
    const tx = w * (port ? .87 : .925), ty = h * (port ? .93 : .95), ts = u * (port ? .26 : .33);
    this.tree(c, tx, ty, ts); this.gifts(c, w * (port ? .12 : .565), h * .955, u * .075);
  }
  hill(c, y, a, col, f) { c.fillStyle = col; c.beginPath(); c.moveTo(0, this.h); for (let x = 0; x <= this.w + 8; x += 8) c.lineTo(x, y + Math.sin(x / this.w * 6 * f + f * 3) * a); c.lineTo(this.w, this.h); c.fill(); }
  pine(c, x, y, s, col, snow) {
    for (let i = 0; i < 3; i++) {
      const t = y - s * (1 - i * .25), b = y - s * (.5 - i * .25), hw = s * (.15 + i * .07);
      c.fillStyle = col; c.beginPath(); c.moveTo(x, t); c.lineTo(x + hw, b); c.lineTo(x - hw, b); c.fill();
      if (snow) { c.fillStyle = 'rgba(225,234,255,.8)'; c.beginPath(); c.moveTo(x, t); c.lineTo(x + hw * .42, t + (b - t) * .42); c.lineTo(x, t + (b - t) * .3); c.lineTo(x - hw * .42, t + (b - t) * .42); c.fill(); }
    }
  }
  forest(c, y, s, col, n, snow) { for (let i = 0; i < n; i++) this.pine(c, (i + rnd() * .8) / n * this.w, y + rnd() * s * .2, s * (.7 + rnd() * .6), col, snow); }
  house(c, x, y, s) {
    c.fillStyle = '#5a3228'; c.fillRect(x - s, y - s, s * 2, s);
    c.fillStyle = '#ffd36b'; for (const k of [-.6, .25]) c.fillRect(x + k * s, y - s * .7, s * .35, s * .38);
    c.fillStyle = '#eef3ff'; c.beginPath(); c.moveTo(x - s * 1.25, y - s * .9); c.lineTo(x, y - s * 1.75); c.lineTo(x + s * 1.25, y - s * .9); c.closePath(); c.fill();
  }
  tree(c, x, y, s) {
    c.lineJoin = 'round'; c.strokeStyle = '#1b1330'; c.lineWidth = s * .025;
    c.fillStyle = '#6b3d25'; c.beginPath(); c.rect(x - s * .06, y - s * .14, s * .12, s * .14); c.fill(); c.stroke();
    for (let i = 3; i >= 0; i--) {
      const t = y - s * (1.02 - i * .2), b = y - s * (.66 - i * .18), hw = s * (.17 + i * .075);
      c.fillStyle = i % 2 ? '#1c7a48' : '#23905a'; c.beginPath(); c.moveTo(x, t); c.lineTo(x + hw, b); c.quadraticCurveTo(x, b + s * .06, x - hw, b); c.closePath(); c.stroke(); c.fill();
      ['#ffc62e', '#ff4457', '#4db4ff', '#fff'].forEach((k, j) => { if (j > i + 1) return; c.fillStyle = k; c.beginPath(); c.arc(x + ((j + .5) / (i + 2) - .5) * hw * 1.5, b - s * .025, s * .02, 0, 7); c.fill(); });
    }
    c.fillStyle = '#ffe06a'; c.beginPath(); for (let i = 0; i < 10; i++) { const r = s * (i % 2 ? .035 : .08), a = i * Math.PI / 5 - Math.PI / 2; c.lineTo(x + Math.cos(a) * r, y - s * 1.04 + Math.sin(a) * r); } c.closePath(); c.stroke(); c.fill();
  }
  gifts(c, x, y, s) {
    c.strokeStyle = '#1b1330'; c.lineWidth = s * .06;
    const box = (bx, by, w, h, col, rib) => { c.fillStyle = col; c.beginPath(); c.rect(bx, by - h, w, h); c.fill(); c.fillStyle = rib; c.fillRect(bx + w * .42, by - h, w * .16, h); c.stroke(); c.fillStyle = rib; for (const k of [-1, 1]) { c.beginPath(); c.ellipse(bx + w / 2 + k * w * .14, by - h - s * .08, w * .15, s * .09, k * .5, 0, 7); c.fill(); c.stroke(); } };
    box(x - s * .9, y, s * 1.1, s * .95, '#d92b3a', '#ffd257'); box(x + s * .3, y + s * .08, s * .85, s * .65, '#1f9a63', '#f3f6ff');
    box(x - s * .65, y - s * .95, s * .65, s * .6, '#7a4fd0', '#ffb3d1');
  }
  draw(c, t) {
    c.drawImage(this.cv, 0, 0, this.w, this.h);
  }
  snow(c, t) {
    c.fillStyle = 'rgba(255,255,255,.8)'; c.beginPath();
    for (const f of this.flakes) { const y = ((f.y + t * f.v) % 1) * this.h, x = ((f.x + Math.sin(t * .4 + f.p) * .012 + 1) % 1) * this.w; c.moveTo(x + f.r, y); c.arc(x, y, f.r, 0, 7); }
    c.fill();
  }
}
