import test from 'node:test';
import assert from 'node:assert/strict';
import { SONGS, parseSong } from '../docs/js/songs.js';
import { assignLanes, thin, MIN_GAP } from '../docs/js/lanes.js';
import { PinchDetector } from '../docs/js/pinch.js';
import { puppet } from '../docs/js/hand.js';
import { clean, pick, pageOf } from '../docs/js/find.js';
import { analyse, chartFrom, SR } from '../docs/js/charter.js';

for (const s of SONGS) test(`${s.id}: melody fills whole bars and matches its chords`, () => {
  const p = parseSong(s);
  assert.equal((p.beats - (s.pickup || 0)) / s.bar, p.chords.length);
  for (const d of ['easy', 'mid', 'hard']) {
    const n = thin(assignLanes(p.notes.map(x => ({ ...x })), 1.2, 14), MIN_GAP[d]);
    n.forEach((x, i) => { assert.ok(x.lane >= 0 && x.lane < 4); if (i) assert.ok(x.t - n[i - 1].t >= MIN_GAP[d] - .005); });
    assert.ok(new Set(n.map(x => x.lane)).size >= 3, 'uses the hand');
    console.log(s.id, d, n.length, 'notes', p.duration.toFixed(0) + 's', n.slice(0, 16).map(x => x.lane).join(''));
  }
});

// sequence of [finger, start, length] played by the puppet at 30 fps
function perform(seq, noise = 0) {
  const det = new PinchDetector(), out = [];
  for (let t = 0; t < seq.at(-1)[1] + 1; t += 1 / 30) {
    const k = [0, 0, 0, 0];
    for (const [f, s, l] of seq) if (t > s && t < s + l) k[f] = Math.min(1, Math.sin((t - s) / l * Math.PI) * 1.3);
    const lm = puppet(k).map(p => ({ x: p.x + (Math.random() - .5) * noise, y: p.y + (Math.random() - .5) * noise, z: 0 }));
    const e = det.update(lm, t); if (e) out.push(e);
  }
  return out;
}
test('each finger registers once, repeats included', () => {
  const seq = [2, 2, 2, 0, 1, 3, 3, 1, 0].map((f, i) => [f, .3 + i * .4, .3]);
  assert.deepEqual(perform(seq, .04).map(e => e.finger), seq.map(s => s[0]));
});
test('an open jittery hand never fires', () => assert.equal(perform([[0, 20, .1]], .08).filter(e => e.t < 19).length, 0));

function clicks(bpm, sec, off) {
  const x = new Float32Array(sec * SR), times = [];
  for (let i = 0, t = off; t < sec - 1; i++, t = off + i * 60 / bpm) {
    times.push(t); const f = [262, 330, 392, 523][i % 4], s = Math.round(t * SR);
    for (let j = 0; j < SR * .35 && s + j < x.length; j++) x[s + j] += Math.sin(2 * Math.PI * f * j / SR) * Math.exp(-j / SR * 9) * .5;
  }
  return { x, times };
}
for (const bpm of [90, 124]) test(`auto chart finds the notes at ${bpm} BPM`, async () => {
  const { x, times } = clicks(bpm, 30, .7), a = await analyse(x), n = chartFrom(a.cands, 'mid');
  const near = times.slice(1, -2).map(t => n.reduce((b, c) => (Math.abs(c.t - t) < Math.abs(b) ? c.t - t : b), 9));
  const ok = near.filter(e => Math.abs(e) < .05), bias = ok.reduce((s, e) => s + e, 0) / ok.length;
  console.log('bpm', a.bpm.toFixed(1), 'found', ok.length, '/', near.length, 'bias ms', (bias * 1000).toFixed(1), 'total', n.length, n.slice(4, 16).map(c => c.lane).join(''));
  assert.ok(ok.length / near.length > .93); assert.ok(Math.abs(bias) < .025);
});
const T = (trackName, artistName) => ({ trackName, artistName, previewUrl: 'x' });
test('a video title finds the right track', () => {
  const l = [T('แสงสุดท้าย (Karaoke)', 'Bodyslam'), T('แสงสุดท้าย', 'Someone'), T('แสงสุดท้าย', 'Bodyslam')];
  const r = pick(l, 'แสงสุดท้าย - bodyslam【OFFICIAL MV】'); assert.equal(r.artistName, 'Bodyslam'); assert.equal(r.trackName, 'แสงสุดท้าย');
  assert.equal(pick([T('Hello', 'Adele')], 'My cat video'), null);
  assert.equal(clean('Rick Astley - Never Gonna Give You Up (Official Video) (4K Remaster)'), 'Rick Astley Never Gonna Give You Up');
  assert.ok(pageOf('https://youtu.be/dQw4w9WgXcQ?si=a').oembed.includes('dQw4w9WgXcQ')); assert.equal(pageOf('https://a.com/x.mp3'), null);
});
