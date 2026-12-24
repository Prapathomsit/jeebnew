// Public-domain carols, own arrangement. Notation: "pitch:beats", R = rest.
const JB_VERSE = `G4:1 E5:1 D5:1 C5:1 G4:3 G4:.5 G4:.5 G4:1 E5:1 D5:1 C5:1 A4:4
A4:1 F5:1 E5:1 D5:1 B4:4 G5:1 G5:1 F5:1 D5:1 E5:4
G4:1 E5:1 D5:1 C5:1 G4:4 G4:1 E5:1 D5:1 C5:1 A4:3 A4:1
A4:1 F5:1 E5:1 D5:1 G5:1 G5:1 G5:1 G5:1 A5:1 G5:1 F5:1 D5:1 C5:2 G5:2`;
const JB_CHORUS = `E5:1 E5:1 E5:2 E5:1 E5:1 E5:2 E5:1 G5:1 C5:1.5 D5:.5 E5:4
F5:1 F5:1 F5:1.5 F5:.5 F5:1 E5:1 E5:1 E5:.5 E5:.5 E5:1 D5:1 D5:1 E5:1 D5:2 G5:2
E5:1 E5:1 E5:2 E5:1 E5:1 E5:2 E5:1 G5:1 C5:1.5 D5:.5 E5:4
F5:1 F5:1 F5:1.5 F5:.5 F5:1 E5:1 E5:1 E5:.5 E5:.5 G5:1 G5:1 F5:1 D5:1 C5:4`;
const DH_A = `G5:1.5 F5:.5 E5:1 D5:1 C5:1 D5:1 E5:1 C5:1 D5:.5 E5:.5 F5:.5 D5:.5 E5:1.5 D5:.5 C5:1 B4:1 C5:2`;
const DH_B = `D5:1.5 E5:.5 F5:1 D5:1 E5:1.5 F5:.5 G5:1 D5:1 E5:.5 F#5:.5 G5:1 A5:.5 B5:.5 C6:1 B5:1 A5:1 G5:2`;
const DH_C = `G5:1.5 F5:.5 E5:1 D5:1 C5:1 D5:1 E5:1 C5:1 A5:.5 A5:.5 A5:.5 A5:.5 G5:1.5 F5:.5 E5:1 D5:1 C5:2`;
const WW_A = `C5:1 C5:.5 D5:.5 C5:.5 B4:.5 A4:1 A4:1 A4:1 D5:1 D5:.5 E5:.5 D5:.5 C5:.5 B4:1 G4:1 G4:1
E5:1 E5:.5 F5:.5 E5:.5 D5:.5 C5:1 A4:1 G4:.5 G4:.5 A4:1 D5:1 B4:1 C5:2 G4:1`;
const WW_B = `C5:1 C5:1 C5:1 B4:2 B4:1 C5:1 B4:1 A4:1 G4:2 D5:1
E5:1 D5:1 C5:1 G5:1 G4:1 G4:.5 G4:.5 A4:1 D5:1 B4:1 C5:2 G4:1`;
const CB = 'Bb4:1 A4:.5 Bb4:.5 G4:1 ';
const CB_UP = 'D5:1 C5:.5 D5:.5 Bb4:1 ';
const CB_HI = 'G5:1 F5:.5 G5:.5 Eb5:1 ';
const CB_RUN = 'D4:.5 E4:.5 F#4:.5 G4:.5 A4:.5 Bb4:.5 C5:.5 Bb4:.5 A4:1 G4:1 ';

const rep = (s, n) => Array(n).fill(s).join(' ');

export const SONGS = [
  {
    id: 'jingle', title: 'Jingle Bells', level: 'ง่าย', tag: '#35cf74', by: 'J. Pierpont, 1857', bpm: 112, bar: 4,
    melody: `${JB_CHORUS} ${JB_VERSE} ${JB_CHORUS}`,
    chords: (() => { const ch = 'C C C C F C D7 G C C C C F C G C', v = 'C C C F F G G C C C C F F G G C'; return `${ch} ${v} ${ch}`; })(),
  },
  {
    id: 'deck', title: 'Deck the Halls', level: 'กลาง', tag: '#ffc62e', by: 'ทำนองเวลส์ ศตวรรษที่ 16', bpm: 132, bar: 4,
    melody: rep(`${DH_A} ${DH_A} ${DH_B} ${DH_C}`, 2),
    chords: rep('C C G C C C G C G C D G C C F C', 2),
  },
  {
    id: 'wish', title: 'We Wish You a Merry Christmas', level: 'เริ่มยาก', tag: '#ff8f3d', by: 'เพลงพื้นบ้านอังกฤษ', bpm: 146, bar: 3, pickup: 1,
    melody: `G4:1 ${rep(`${WW_A} ${WW_B}`, 2)} ${WW_A.replace(/C5:2 G4:1$/, 'C5:3')}`,
    chords: [...Array(2).fill('C F D G E Am F C C G Am G C G F C'), 'C F D G E Am F C'].join(' '),
  },
  {
    id: 'carol', title: 'Carol of the Bells', level: 'โหด', tag: '#ff4457', by: 'M. Leontovych, 1916', bpm: 144, bar: 3,
    melody: [rep(CB, 8), rep(CB_UP, 4), rep(CB, 4), rep(CB_HI, 4), rep(CB_UP, 4), rep(CB_RUN, 4), rep(CB, 8), 'G4:3'].join(' '),
    chords: ['Gm F Eb D Gm F Eb D', 'Gm F Eb D', 'Gm F Eb D', 'Cm Cm Gm Gm', 'Gm F Eb D', rep('D Gm', 4), 'Gm F Eb D Gm Gm Gm Gm', 'Gm'].join(' '),
  },
];

const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function midi(name) {
  const m = /^([A-G])([#b]?)(\d)$/.exec(name);
  if (!m) throw new Error('bad pitch ' + name);
  return SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) + 1) * 12;
}

export function parseSong(song) {
  const spb = 60 / song.bpm;
  let beat = 0;
  const notes = [];
  for (const tok of song.melody.trim().split(/\s+/)) {
    const [p, len] = tok.split(':');
    const l = Number(len);
    if (p !== 'R') notes.push({ t: beat * spb, dur: l * spb, p: midi(p), w: (beat % 1 === 0 ? 2 : 1) });
    beat += l;
  }
  const chords = song.chords.trim().split(/\s+/).map((c, i) => {
    const m = /^([A-G][#b]?)(m?)(7?)$/.exec(c);
    const root = midi(m[1] + '3');
    const third = root + (m[2] ? 3 : 4);
    return { t: ((song.pickup || 0) + i * song.bar) * spb, tones: m[3] ? [root, third, root + 10] : [root, third, root + 7] };
  });
  return { notes, chords, beats: beat, spb, duration: beat * spb };
}
