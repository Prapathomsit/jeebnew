import { FINGERS, MIN_GAP, thin, assignLanes } from './lanes.js';
import { SONGS } from './songs.js';
import { renderSong } from './synth.js';
import { analyse, chartFrom, fitTaps, beatChart, SR } from './charter.js';
import { audio, chime, BufferPlayer, YouTubePlayer } from './audio.js';
import { HandCamera } from './camera.js';
import { PinchDetector } from './pinch.js';
import { puppet, frameHand, drawHand } from './hand.js';
import { Scene } from './scene.js';
import { Game } from './game.js';
import { allSongs, saveSong, dropSong } from './store.js';

const $ = id => document.getElementById(id);
const cv = $('stage'), ctx = cv.getContext('2d'), scene = new Scene(), cam = new HandCamera($('cam')), det = new PinchDetector();
const mem = { get: (k, d) => { try { return JSON.parse(localStorage.getItem('jeeb.' + k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem('jeeb.' + k, JSON.stringify(v)); } catch {} } };
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
let W, H, screen = 'home', game = null, current = null, source = 'camera', flip = false, helper = false;
let hand = null, handAt = 0, ar = 4 / 3, seen = new Set(), pinch = [0, 0, 0, 0], sparks = [], ytp = null, token = 0, lock = null;

// ---------- screens ----------
function show(name) {
  screen = name; document.body.dataset.screen = name;
  for (const s of document.querySelectorAll('.screen')) s.hidden = !(s.id === name || (name === 'play' && s.id === 'pause'));
  $('yt').hidden = !(ytp && ['tempo', 'play', 'paused'].includes(name));
  resize();
}
function resize() {
  W = innerWidth; H = innerHeight; const dpr = Math.min(2, devicePixelRatio || 1);
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr) || !scene.cv) {
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); scene.resize(W, H, dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (game) {
    game.layout(W, H, !!ytp); const b = game.board, small = b.y < 100;
    Object.assign($('pause').style, { left: b.x + b.w - (small ? 38 : 44) + 'px', top: (small ? 1 : 14) + 'px', width: small ? '38px' : '', height: small ? '38px' : '' });
    if (b.y > 100 && H > W) Object.assign($('pause').style, { left: b.x + b.w - 44 + 'px', top: '14px' });
  }
}
addEventListener('resize', resize);
const say = t => { $('msg').textContent = t; };
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const diff = () => document.querySelector('[name=diff]:checked').value;
document.querySelectorAll('[name=diff]').forEach(r => { r.checked = r.value === mem.get('diff', 'easy'); r.onchange = () => { mem.set('diff', diff()); list(); }; });

function row(s, label, color, sub, del) {
  const li = document.createElement('li'), b = document.createElement('button'), best = mem.get(`best.${s.id}.${diff()}`, 0);
  b.className = 'song';
  const em = document.createElement('em'), t = document.createElement('b'), sm = document.createElement('small');
  em.textContent = label; em.style.setProperty('--c', color); t.textContent = s.title; sm.textContent = best ? `ดีสุด ${best}%` : sub;
  b.append(em, t, sm); b.onclick = () => choose(s); li.append(b);
  if (del) { const x = document.createElement('button'); x.className = 'del'; x.textContent = 'ลบ'; x.setAttribute('aria-label', 'ลบ ' + s.title); x.onclick = async () => { await dropSong(s.id); list(); }; li.append(x); }
  return li;
}
async function list() {
  $('songs').replaceChildren(...SONGS.map(s => row(s, s.level, s.tag, '')));
  const mine = await allSongs();
  $('mine').replaceChildren(...mine.map(s => row(s, s.kind === 'yt' ? 'YouTube' : 'เพลง', '', mmss(s.duration), true)));
}

// ---------- adding songs ----------
let busy = false;
async function addBlob(blob, title) {
  say('กำลังฟังเพลง...');
  let buf;
  try { buf = await audio().decodeAudioData(await blob.arrayBuffer()); } catch { throw new Error('เปิดไฟล์นี้ไม่ได้ ลองใช้ MP3 หรือ M4A'); }
  if (buf.duration > 900) throw new Error('เพลงยาวเกิน 15 นาที ลองเพลงที่สั้นกว่านี้');
  const oc = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, Math.ceil(buf.duration * SR), SR), src = oc.createBufferSource();
  src.buffer = buf; src.connect(oc.destination); src.start();
  const mono = (await oc.startRendering()).getChannelData(0);
  const a = await analyse(mono, p => say(`กำลังแกะโน้ต ${Math.round(p * 100)}%`));
  if (a.cands.length < 8) throw new Error('หาจังหวะในเพลงนี้ไม่เจอ ลองเพลงที่มีกลองหรือทำนองชัดกว่านี้');
  await saveSong({ id: 'a' + Date.now(), kind: 'audio', title: title.slice(0, 120), blob, cands: a.cands, duration: a.duration, added: Date.now() });
  say(`เพิ่ม "${title}" แล้ว (${Math.round(a.bpm)} BPM) กดที่ชื่อเพลงเพื่อเล่น`);
  await list();
}
async function guarded(fn) {
  if (busy) return; busy = true; audio();
  try { await fn(); } catch (e) { console.error(e); say(e.message || 'มีบางอย่างผิดพลาด ลองใหม่อีกครั้ง'); } finally { busy = false; }
}
$('file').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) guarded(() => addBlob(f, f.name.replace(/\.[^.]+$/, ''))); };
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f && screen === 'home') guarded(() => addBlob(f, f.name.replace(/\.[^.]+$/, ''))); });

export function ytId(u) {
  try {
    const x = new URL(u), h = x.hostname.replace(/^(www|m|music)\./, '');
    const id = h === 'youtu.be' ? x.pathname.slice(1) : h === 'youtube.com' ? x.searchParams.get('v') || (/^\/(shorts|embed|live)\/([^/]+)/.exec(x.pathname) || [])[2] : null;
    return id && /^[\w-]{11}$/.test(id) ? id : null;
  } catch { return null; }
}
$('link').onsubmit = e => {
  e.preventDefault(); const url = $('url').value.trim();
  guarded(async () => {
    if (helper) { await fromHelper(url); $('url').value = ''; return; }
    const id = ytId(url);
    if (id) { await tempoScreen(id); return; }
    say('กำลังโหลดเพลง...');
    let r;
    try { r = await fetch(url); } catch {}
    if (!r?.ok || !/^(audio|video)\//.test(r.headers.get('content-type') || '')) throw new Error('บนเว็บใช้ได้กับ link YouTube และ link ที่ชี้ตรงไปที่ไฟล์เสียง ส่วนเว็บอื่นให้โหลดเพลงลงเครื่องก่อน แล้วเลือกจากไฟล์');
    await addBlob(await r.blob(), decodeURIComponent(new URL(url).pathname.split('/').pop()).replace(/\.\w+$/, '') || 'เพลงจาก link');
    $('url').value = '';
  });
};
async function fromHelper(url) {
  const api = async (p, o) => { const r = await fetch(p, o), j = await r.json(); if (!r.ok) throw new Error(j.error); return j; };
  const { id } = await api('api/fetch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }) });
  for (;;) {
    const j = await api('api/job/' + id);
    if (j.state === 'error') throw new Error(j.error);
    if (j.state === 'done') { await addBlob(await (await fetch('api/audio/' + id)).blob(), j.title); return; }
    say(j.pct ? `กำลังโหลดเพลง ${j.pct}%` : 'กำลังหาเพลงจาก link...');
    await new Promise(r => setTimeout(r, 500));
  }
}

// ---------- tap tempo for YouTube ----------
let taps = [];
const NEED = 16;
const tapUI = () => { $('tapn').textContent = `${taps.length} / ${NEED}`; };
async function tempoScreen(id) {
  say(''); taps = []; tapUI(); $('tapmsg').textContent = '';
  const my = ++token; closeYT(); ytp = new YouTubePlayer(id, $('yt')); show('tempo');
  try { await ytp.load(); } catch (e) { if (my === token) { goHome(); throw e; } }
}
$('tapbtn').onpointerdown = e => {
  e.preventDefault(); if (!ytp) return;
  if (ytp.state !== 1) { $('tapmsg').textContent = 'กดเล่นคลิปก่อน แล้วค่อยเริ่มเคาะ'; ytp.p?.playVideo?.(); return; }
  ytp.began = true; const t = ytp.at(); if (taps.length && t - taps.at(-1) > 3) taps = [];
  taps.push(t); $('tapmsg').textContent = ''; tapUI();
  if (taps.length < NEED) return;
  const fit = fitTaps(taps.slice(2)); // the first taps are people finding the beat
  if (!fit || !fit.steady) { taps = []; tapUI(); $('tapmsg').textContent = 'จังหวะยังไม่นิ่ง ลองเคาะใหม่ให้สม่ำเสมออีกนิด'; return; }
  const s = { id: 'y' + ytp.id, kind: 'yt', yt: ytp.id, title: ytp.title, tempo: { period: fit.period, t0: Math.max(0, taps[0]) }, duration: ytp.duration, added: Date.now() };
  s.tempo.t0 = fit.t0 - Math.floor(fit.t0 / fit.period) * fit.period; // back to the first beat of the clip
  saveSong(s).then(() => { $('url').value = ''; goHome(); say(`เพิ่ม "${s.title}" แล้ว (${Math.round(60 / fit.period)} BPM) กดที่ชื่อเพลงเพื่อเล่น`); });
};
$('taps0').onclick = () => { taps = []; tapUI(); $('tapmsg').textContent = ''; };
function closeYT() { ytp?.stop(); ytp = null; }

// ---------- playing ----------
async function choose(s) {
  current = s; audio(); const my = ++token;
  if (source === 'camera' && cam.running && seen.size === 4) return play();
  source = 'camera'; seen.clear(); hand = null; det.reset(); $('go').hidden = $('retry').hidden = true;
  $('ctitle').textContent = 'เตรียมกล้อง'; $('cmsg').textContent = 'กดอนุญาตให้ใช้กล้อง ครั้งแรกจะโหลดตัวจับมือประมาณ 10 MB'; $('cbar').hidden = false; $('cbar').value = 0;
  paintFingers(); show('check');
  try { await cam.start(p => { $('cbar').value = p; }); } catch (e) {
    if (my !== token) return;
    console.error(e); $('ctitle').textContent = 'ใช้กล้องไม่ได้'; $('cmsg').textContent = e.message; $('cbar').hidden = true; $('retry').hidden = false; return;
  }
  if (my !== token) { if (screen === 'home') cam.stop(); return; }
  $('cbar').hidden = true; $('ctitle').textContent = 'ลองแตะให้ครบทุกนิ้ว';
  $('cmsg').textContent = 'หันฝ่ามือเข้ากล้อง ห่างประมาณหนึ่งช่วงแขน แล้วเอานิ้วโป้งแตะทีละนิ้ว ใช้มือซ้ายหรือขวาก็ได้';
}
function paintFingers() {
  const order = flip ? [3, 2, 1, 0] : [0, 1, 2, 3];
  $('fingers').replaceChildren(...order.map(f => { const li = document.createElement('li'); li.textContent = FINGERS[f].name; li.style.setProperty('--c', FINGERS[f].color); li.className = seen.has(f) ? 'ok' : ''; return li; }));
}
$('go').onclick = () => play();
$('retry').onclick = () => choose(current);
$('keys').onclick = () => { token++; cam.stop(); source = 'keys'; flip = false; play(); };

async function play() {
  const my = ++token, s = current, d = diff();
  game?.player.stop(); game = null; closeYT(); sparks = []; audio();
  $('go').hidden = true;
  try {
    let notes, player, duration;
    if (s.kind === 'yt') {
      player = ytp = new YouTubePlayer(s.yt, $('yt')); $('yt').hidden = false; await player.load();
      duration = player.duration || s.duration; notes = beatChart(s.tempo, duration, d, s.yt.charCodeAt(3) * 77 + s.yt.charCodeAt(7));
    } else if (s.kind === 'audio') {
      const buffer = await audio().decodeAudioData(await s.blob.arrayBuffer());
      duration = buffer.duration; notes = chartFrom(s.cands, d); player = new BufferPlayer([{ buffer, role: 'full' }], duration);
    } else {
      const r = s.cache ||= await renderSong(s);
      duration = r.duration; notes = assignLanes(r.notes.map(n => ({ ...n })), 1.2, 14); notes = thin(notes, MIN_GAP[d]);
      player = new BufferPlayer([{ buffer: r.melody, role: 'melody' }, { buffer: r.backing, role: 'backing' }], duration);
    }
    if (my !== token) { player.stop(); return; }
    duration = Math.min(duration, (notes.at(-1)?.t ?? 0) + 4);
    game = new Game({ notes, player, duration, diff: d, title: s.title, source }); game.flip = flip;
    det.reset(); show('play'); await game.start();
    try { lock = await navigator.wakeLock?.request('screen'); } catch {}
    if (!history.state?.play) history.pushState({ play: 1 }, '');
  } catch (e) { if (my === token) { console.error(e); goHome(); say(e.message || 'เปิดเพลงนี้ไม่ได้'); } }
}
function goHome() {
  token++; game?.player.stop(); game = null; closeYT(); lock?.release?.().catch(() => {}); lock = null;
  if (cam.running) cam.stop(); seen.clear(); source = 'camera'; hand = null; pinch.fill(0); show('home'); list();
}
addEventListener('popstate', () => { if (screen !== 'home') goHome(); });
document.querySelectorAll('[data-home]').forEach(b => { b.onclick = goHome; });
document.querySelectorAll('[data-again]').forEach(b => { b.onclick = play; });
function pause() { if (screen === 'play' && game) { game.player.pause(); show('paused'); } }
async function resume() { if (screen === 'paused' && game) { await game.player.resume(); show('play'); } }
$('pause').onclick = pause; $('resume').onclick = resume;
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
$('sens').value = det.sensitivity = mem.get('sens', 1);
$('sens').oninput = e => { det.sensitivity = Number(e.target.value); mem.set('sens', det.sensitivity); };

function finish() {
  const g = game, acc = Math.round(g.accuracy * 100), key = `best.${current.id}.${g.diff}`, old = mem.get(key, 0);
  g.player.stop(); if (acc > old) mem.set(key, acc);
  $('rsong').textContent = g.title; $('rgrade').textContent = acc >= 95 ? 'นิ้วทอง' : acc >= 85 ? 'แม่นมาก' : acc >= 70 ? 'เข้าจังหวะแล้ว' : acc >= 45 ? 'เริ่มจับทางได้' : 'ลองอีกรอบ';
  $('rscore').textContent = `${g.score.toLocaleString('en')} คะแนน แม่น ${acc}%${acc > old && old ? ' สถิติใหม่' : ''}`;
  $('rstats').replaceChildren(...[['เป๊ะ', g.perfect], ['ได้', g.good], ['พลาด', g.miss], ['ต่อเนื่อง', g.best]].map(([k, v]) => { const d = document.createElement('div'), a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = k; b.textContent = v; d.append(a, b); return d; }));
  const worst = g.byLane.map((l, i) => ({ i, r: l.miss / Math.max(1, l.hit + l.miss), m: l.miss })).sort((a, b) => b.r - a.r)[0];
  $('rtip').textContent = worst.m >= 3 ? `นิ้วที่พลาดบ่อยสุดคือนิ้ว${FINGERS[worst.i].name}` : '';
  closeYT(); show('result');
}

// ---------- input ----------
function touch(f, perf, alts, at) {
  if (screen === 'check') { if (!seen.has(f)) { seen.add(f); paintFingers(); } chime([72, 76, 79, 84][f]); spark(at, FINGERS[f].color, true); if (seen.size === 4) { $('go').hidden = false; $('cmsg').textContent = 'ครบแล้ว พร้อมเมื่อไหร่กดเริ่มเพลงได้เลย'; } return; }
  if (screen !== 'play' || !game) return;
  const hit = game.tap(f, perf, alts);
  spark(at, FINGERS[hit ? hit.note.lane : f].color, !!hit);
}
function spark(at, color, big) { sparks.push({ ...(at || handSpot(0)), color, big, t: performance.now(), a: Math.random() * 6 }); if (sparks.length > 24) sparks.shift(); }
let drawn = null;
const handSpot = f => (drawn ? { x: (drawn.pts[4].x + drawn.pts[8 + f * 4].x) / 2, y: (drawn.pts[4].y + drawn.pts[8 + f * 4].y) / 2 } : { x: W / 2, y: H / 2 });

cam.onHand = (lm, perf, aspect) => {
  ar = aspect;
  if (!lm) { if (performance.now() - handAt > 250) { hand = null; det.reset(); } return; }
  handAt = performance.now();
  hand = hand ? lm.map((p, i) => ({ x: hand[i].x + (p.x - hand[i].x) * .65, y: hand[i].y + (p.y - hand[i].y) * .65, z: p.z })) : lm;
  if (screen === 'check') { const f = lm[5].x > lm[17].x; if (f !== flip) { flip = f; paintFingers(); } }
  const e = det.update(lm, perf / 1000);
  if (e) touch(e.finger, e.t * 1000, e.alts, handSpot(e.finger));
};
addEventListener('keydown', e => {
  if (e.key === 'Escape') return screen === 'play' ? pause() : resume();
  if (screen !== 'play' || e.repeat || e.metaKey || e.ctrlKey) return;
  const f = ['KeyD', 'KeyF', 'KeyJ', 'KeyK'].indexOf(e.code);
  if (f >= 0) manual(f);
});
cv.addEventListener('pointerdown', e => { if (screen === 'play' && game) { const f = game.laneAt(e.clientX, e.clientY); if (f >= 0) manual(f); } });
function manual(f) { if (source !== 'keys') return; pinch.fill(0); pinch[f] = 1.6; touch(f, performance.now(), [], handSpot(f)); }

// ---------- drawing ----------
function homeArea() { return H > W ? { x: W * .3, y: 74, w: W * .75, h: H * .4 } : { x: W * .52, y: H * .06, w: W * .46, h: H * .92 }; }
let lastT = 0, demo = 0;
function frame(ms) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (ms - lastT) / 1000 || 0), T = ms / 1000; lastT = ms;
  if (game && screen === 'play') { game.update(); if (game.done) finish(); }
  scene.draw(ctx, T); scene.snow(ctx, T);
  const area = game && screen !== 'result' ? game.area : screen === 'check' ? (H > W ? { x: 0, y: H * .44, w: W, h: H * .56 } : { x: W * .5, y: H * .02, w: W * .5, h: H * .98 }) : homeArea();
  if (game && ['play', 'paused'].includes(screen)) game.draw(ctx, dt);

  const live = source === 'camera' && cam.running;
  drawn = null;
  if (screen !== 'tempo' && screen !== 'result') {
    let pts, glow = [0, 0, 0, 0];
    if (live && hand) { pts = frameHand(hand, area, ar); if (det.held >= 0) glow[det.held] = 1; }
    else if (!live) {
      if (screen === 'home' || screen === 'check') { // the hand plays by itself on the menu
        const step = Math.floor(T / .55), k = (T / .55) % 1, f = [2, 2, 2, 9, 2, 2, 2, 9, 2, 3, 0, 1, 2, 9, 9, 9][step % 16];
        pinch.fill(0); if (f < 4) pinch[f] = Math.sin(Math.min(1, k * 1.25) * Math.PI) * 1.3;
        if (step !== demo && screen === 'home') { demo = step; setTimeout(() => { if (screen === 'home' && f < 4) spark(handSpot(f), FINGERS[f].color, true); }, 215); }
      } else pinch = pinch.map(v => Math.max(0, v - dt * 6));
      const k = pinch.map(v => Math.min(1, v)); pts = frameHand(puppet(k), area); k.forEach((v, i) => { glow[i] = v > .8 ? 1 : 0; });
    }
    if (pts) { drawn = pts; drawHand(ctx, pts.pts, pts.S, glow); }
    else if (live) {
      ctx.textAlign = 'center'; ctx.font = '600 20px Kanit'; ctx.lineWidth = 6; ctx.strokeStyle = '#0a1024'; ctx.fillStyle = '#fff';
      ['ยังไม่เห็นมือ', 'ยกให้ทั้งมืออยู่ในกล้อง'].forEach((t, i) => { const x = area.x + area.w / 2, y = area.y + area.h * .45 + i * 28; ctx.strokeText(t, x, y); ctx.fillText(t, x, y); });
    }
  }
  for (const s of sparks) {
    const k = (ms - s.t) / 480; if (k > 1 || k < 0) continue;
    ctx.globalAlpha = 1 - k; ctx.strokeStyle = s.color; ctx.lineWidth = s.big ? 6 * (1 - k) + 1 : 2; const r = (s.big ? 70 : 30) * (1 - (1 - k) ** 3) + 8;
    ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, 7); ctx.stroke();
    if (s.big) { ctx.font = '800 34px Kanit, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = s.color; for (let i = 0; i < 3; i++) ctx.fillText('♪', s.x + Math.cos(s.a + i * 2.1) * 30 + (i - 1) * 18 * k, s.y - 30 - k * (70 + i * 22)); }
  }
  ctx.globalAlpha = 1; sparks = sparks.filter(s => ms - s.t < 480);
  if (live && ['check', 'play', 'paused'].includes(screen) && $('cam').videoWidth) { // small mirror so the player can frame the hand
    const h = H > W ? 84 : Math.min(120, H * .24), w = h * ar, x = ytp ? (H > W ? 8 : area.x + 12) : W - w - 12, y = H - h - 12;
    ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.clip(); ctx.translate(x + w, y); ctx.scale(-1, 1); ctx.drawImage($('cam'), 0, 0, w, h); ctx.restore();
    ctx.strokeStyle = hand ? '#35cf74' : '#ff8b96'; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.stroke();
  }
  if (ytp?.blocked && screen === 'play') { ctx.textAlign = 'center'; ctx.font = '600 20px Kanit'; ctx.fillStyle = '#ffe06a'; ctx.fillText('แตะปุ่มเล่นที่คลิป YouTube เพื่อเริ่ม', game.board.x + game.board.w / 2, game.board.y + game.board.h * .3); }
}

show('home'); list(); requestAnimationFrame(frame);
document.fonts?.load('italic 800 30px Kanit', 'กa'); document.fonts?.load('600 20px Kanit', 'กa');
if (LOCAL) fetch('api/health').then(r => r.ok && r.json()).then(j => { helper = !!j?.ok; if (helper) $('url').placeholder = 'วาง link เพลง เช่น YouTube, TikTok, SoundCloud'; }).catch(() => {});
else if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
window.jeeb = { get state() { return { screen, game, hand, det, fps: cam.fps, seen: [...seen], flip, source }; } };
