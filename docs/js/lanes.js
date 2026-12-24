// นิ้วทั้งสี่: 0 ชี้, 1 กลาง, 2 นาง, 3 ก้อย
export const FINGERS = [
  { name: 'ชี้', color: '#ffc62e', dark: '#4a3300', key: 'D' },
  { name: 'กลาง', color: '#ff4457', dark: '#4d0610', key: 'F' },
  { name: 'นาง', color: '#35cf74', dark: '#04391b', key: 'J' },
  { name: 'ก้อย', color: '#4db4ff', dark: '#06305a', key: 'K' },
];

export const MIN_GAP = { easy: 0.5, mid: 0.33, hard: 0.18 };

// Split notes into phrases, then give each phrase the pitch→finger map
// that keeps "melody goes up → finger moves right" with the fewest clashes.
export function assignLanes(notes, phraseGap = 0.9, maxLen = 16) {
  let phrase = [];
  const flush = () => { if (phrase.length) mapPhrase(phrase); phrase = []; };
  notes.forEach((n, i) => {
    const prev = notes[i - 1];
    if (prev && (n.t - prev.t > phraseGap || phrase.length >= maxLen)) flush();
    phrase.push(n);
  });
  flush();
  return notes;
}

function mapPhrase(ph) {
  const ps = [...new Set(ph.map(n => n.p))].sort((a, b) => a - b);
  const k = ps.length;
  let lanes;
  if (k === 1) lanes = [2];
  else if (k === 2) lanes = [1, 2];
  else if (k === 3) lanes = [0, 1, 2];
  else if (k === 4) lanes = [0, 1, 2, 3];
  else {
    let best = Infinity;
    for (let a = 1; a < k - 2; a++) for (let b = a + 1; b < k - 1; b++) for (let c = b + 1; c < k; c++) {
      const lane = i => (i < a ? 0 : i < b ? 1 : i < c ? 2 : 3);
      let cost = 0;
      const count = [0, 0, 0, 0];
      ph.forEach((n, i) => {
        const l = lane(ps.indexOf(n.p));
        count[l]++;
        if (i && ph[i - 1].p !== n.p && lane(ps.indexOf(ph[i - 1].p)) === l) cost += 1;
      });
      cost += (Math.max(...count) / ph.length) * 2;
      if (cost < best) { best = cost; lanes = ps.map((_, i) => lane(i)); }
    }
  }
  ph.forEach(n => { n.lane = lanes[ps.indexOf(n.p)]; });
}

// Keep the strongest notes such that no two are closer than `gap` seconds.
export function thin(notes, gap) {
  const kept = [];
  const order = notes.map((n, i) => [n.w ?? 1, -i, n]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  for (const [, , n] of order) {
    let lo = 0, hi = kept.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (kept[m].t < n.t) lo = m + 1; else hi = m; }
    if (lo > 0 && n.t - kept[lo - 1].t < gap - 0.004) continue;
    if (lo < kept.length && kept[lo].t - n.t < gap - 0.004) continue;
    kept.splice(lo, 0, n);
  }
  return kept;
}
