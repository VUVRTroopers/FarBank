// The score: the music that plays under a game. It grows out of the songbook (tunes.js). The Crossing, the
// main theme, opens on the three notes of 'Morning', climbs like 'The Bridge' and comes home the way the
// tunes for a lost game do, so a winning or losing tune sounds like the end of what was playing. One note is
// kept back: the top of the winning run (19) is never heard until somebody wins.
//
// The notes are written as in the songbook, semitone@beat from the key's home note, four beats to a bar and
// eight bars to a part:
//   chords        one to a bar
//   lead          the melody, on the plucked strings
//   wood, stone   short answers to it on tuned bars of timber (the Woodsman's side) and stone (the Mason's)
//   heat          how far along a game this part belongs, from 0 (quiet) to 1 (nearly over)
//
// arrange() turns one bar into the notes to play. Nothing is switched on or off as a game warms up: each
// line of the accompaniment fades in at its own point, so the music fills out a little with every bar.

import { read } from './tunes.js';

export const BAR = 4, BARS = 8, TOP = 16;       // beats in a bar, bars in a part, and the highest note of a melody

export const PARTS = [
  { name: 'The Crossing', theme: true, heat: [0, 1],
    chords: 'I IV I V vi IV V I',
    lead: '0@0 7@1.5 12@2 9@4 7@6 4@8 7@9.5 9@10 7@12 2@14 0@16 7@17.5 12@18 14@20 12@21.5 9@22 7@24 4@25.5 2@26 0@28',
    wood: '0@7 2@7.5 -5@15 -1@15.5 0@29 7@30', stone: '12@23 9@23.5 12@30.5 9@31 7@31.5' },
  { name: 'The Crossing, Higher Up', theme: true, heat: [0, 1],
    chords: 'I IV vi V IV I V I',
    lead: '0@0 7@1.5 12@2 9@4 11@5.5 12@6 16@8 14@9.5 12@10 14@12 7@14 12@16 9@17.5 7@18 4@20 7@21.5 4@22 2@24 -1@26 0@28',
    wood: '2@15 5@15.5 0@29 4@29.5 7@30', stone: '7@23 4@23.5 12@30.5 7@31' },
  { name: 'The River', heat: [0, 0.6],
    chords: 'I vi IV V I vi ii V',
    lead: '4@0 5@1 4@2 0@3 -3@4 0@6 5@8 4@9 2@10 0@11 2@12 4@16 5@17 7@18 9@19 12@20 9@22 9@24 7@25 5@26 4@27 2@28 -1@30',
    wood: '0@7 4@7.5 -1@13 2@13.5 7@14', stone: '11@15 7@15.5 12@23 9@23.5' },
  { name: 'Smoke from the Chimney', heat: [0, 0.6],
    chords: 'IV I V vi IV I V I',
    lead: '9@0 7@2 4@4 7@6 2@8 4@9.5 7@10 9@12 12@14 14@16 12@17.5 9@18 7@20 4@22 2@24 4@25.5 2@26 0@28',
    wood: '0@7 4@7.5 0@29 4@29.5 7@30', stone: '9@15 12@15.5 12@23 7@23.5 9@30.5 7@31' },
  { name: 'Rain on the Gorge', heat: [0, 0.35],
    chords: 'I vi ii V I vi V I',
    lead: '7@0 0@2 4@4 -3@6 2@8 5@10 7@12 2@14 7@16 12@17.5 7@18 9@20 4@22 2@24 7@25.5 2@26 0@28',
    wood: '0@7 4@7.5 -5@15 -1@15.5 0@30', stone: '12@23 9@23.5 7@30.5 12@31' },
  { name: 'Stone by Stone', heat: [0.2, 1],
    chords: 'vi iii IV I vi iii IV V',
    lead: '-3@0 4@1.5 9@2 7@4 4@6 5@8 9@9.5 12@10 7@12 9@16 12@17.5 16@18 14@20 11@22 12@24 9@25.5 5@26 7@28 2@30',
    wood: '-1@7 4@7.5 0@13 4@13.5 7@14 -5@31 -1@31.5', stone: '12@14.5 7@15 4@15.5 7@23 11@23.5' },
  { name: 'Both Sides at Work', heat: [0.45, 1],
    chords: 'I I IV V vi IV V I',
    lead: '12@0 14@0.5 12@1 9@1.5 7@2 9@2.5 7@3 4@3.5 2@4 4@4.5 7@5 9@5.5 12@6 9@8 12@9 9@10 7@10.5 5@11 7@12 11@13 14@14 '
      + '16@16 14@16.5 12@17 9@17.5 12@18 9@18.5 7@19 4@19.5 5@20 9@20.5 12@21 14@21.5 12@22 9@23 7@24 11@24.5 14@25 11@25.5 7@26 2@27 4@28 2@29 0@30',
    wood: '0@7 4@7.5 0@31', stone: '7@15 11@15.5 7@31.5' },
  { name: 'Nearly There', heat: [0.65, 1],
    chords: 'IV V vi V IV I ii V',
    lead: '5@0 9@1 12@1.5 9@2.5 7@4 11@5 14@5.5 11@6.5 9@8 12@9 16@9.5 12@10.5 14@12 11@13 7@14 12@16 9@17 12@17.5 14@18.5 16@20 12@21 7@22 14@24 9@25 5@26 7@28 11@29 14@30',
    wood: '-1@15 2@15.5 0@23 4@23.5', stone: '7@15 11@15.5 11@31 7@31.5' },
];
// A bar or two to breathe between parts while things are quiet, and the bar each playing opens with.
export const BREATH = { name: 'A breath', chords: 'I IV', lead: '', wood: '', stone: '' };

// What is played while something is awaited: the board for a new game, or the run up the winning chain. It stays
// on the chord that leads home until it is told to go there.
export const WAIT = { name: 'Till ready', chords: 'V V V V', lead: '', wood: '', stone: '' };
export const TURN = { name: 'The turn', chords: 'V7 V7 V7 V7', lead: '', wood: '', stone: '' };

// Each chord: its bass and the other note the bass steps to, then the notes above it, low to high.
export const CHORDS = {
  I: { bass: [-24, -17], in: [-12, -5, 0, 4] },
  ii: { bass: [-22, -15], in: [-10, -3, 2, 5] },
  iii: { bass: [-20, -13], in: [-8, -5, -1, 4] },
  IV: { bass: [-19, -24], in: [-7, -3, 0, 5] },
  V: { bass: [-17, -22], in: [-5, -1, 2, 7] },
  vi: { bass: [-15, -20], in: [-8, -3, 0, 4] },
  V7: { bass: [-17, -22], in: [-5, -1, 2, 5] },
};
const SCALE = [0, 2, 4, 5, 7, 9, 11], inKey = n => SCALE.includes(((n % 12) + 12) % 12);
export const chordsOf = part => part.chords.split(' ');

// How much of a line is heard at this heat: none until `from`, all of it a little later. Below 0: always.
export const lift = (heat, from, over = 0.2) => { const x = Math.min(1, Math.max(0, (heat - from) / over)); return from < 0 ? 1 : x * x * (3 - 2 * x); };

// The fingers of the picking hand, on the notes of the chord: beat, which note, the heat it joins in at. One
// hand for the bars where the melody moves early, and one for those where it holds.
const CALL = [[0.5, 2, 0.34], [1, 1, -1], [1.5, 3, 0.54], [2, 1, 0.74], [2.5, 2, -1], [3, 1, -1], [3.5, 2, 0.42]];
const HOLD = [[0.5, 1, 0.28], [1, 2, -1], [1.5, 1, 0.5], [2, 3, 0.7], [2.5, 1, -1], [3, 2, -1], [3.5, 3, 0.18]];
const ROLL = [[1.75, 2, 0.8], [3.25, 2, 0.84], [3.75, 1, 0.8]];

const parsed = new Map();
function lines(part) {
  if (!parsed.has(part)) {
    const bars = text => { const out = Array.from({ length: BARS }, () => []); for (const e of read(text)) out[Math.floor(e.at / BAR)].push([e.at % BAR, e.notes[0]]); return out; };
    parsed.set(part, { lead: bars(part.lead), wood: bars(part.wood), stone: bars(part.stone) });
  }
  return parsed.get(part);
}

// One bar of a part at this heat, as the notes to play: { at (beats into the bar), n, by, v }, where v is how
// loud, 1 being the melody. `by`:
//   lead, under    the melody, and the same an octave down
//   pick, bass     the picking hand and its thumb
//   brush          a chord brushed, all its notes at once
//   wood, stone    tuned bars; knock, clack: a mallet on plain timber, on plain stone
// `then` is the chord that comes after this bar.
export function arrange(part, bar, heat, then = 'I') {
  const names = chordsOf(part), name = names[bar % names.length], chord = CHORDS[name], next = CHORDS[names[bar + 1] || then];
  const { lead, wood, stone } = lines(part), tune = lead[bar], out = [];
  const add = (at, n, by, v) => { if (v > 0.02) out.push({ at, n, by, v }); };
  // the melody note sounding at a beat, and whether an inner note would rub against it there
  const sung = at => { let n = null; for (const [t, m] of tune) if (t <= at) n = m; return n; };
  const grates = (at, n) => { const m = sung(at); return m !== null && [1, 11].includes(Math.abs(m - n) % 12); };
  const rubs = (at, n) => { const m = sung(at); return grates(at, n) || (m !== null && Math.abs(m - n) <= 2); };

  tune.forEach(([at, n]) => {
    const strong = at % 2 === 0;
    add(at, n, 'lead', strong ? 1 : 0.86);
    if (n >= 0) add(at, n - 12, 'under', 0.42 * lift(heat, 0.26, 0.3));
    // two voices once it is warm: the nearest note of the chord a third to a sixth below, on stone
    if (strong) { const m = [...chord.in, ...chord.in.map(x => x + 12)].filter(x => n - x >= 3 && n - x <= 9).sort((a, b) => b - a)[0]; if (m !== undefined) add(at, m, 'stone', 0.4 * lift(heat, 0.55, 0.25)); }
  });

  // the thumb: the root, then rocking to its other note, then walking up or down to the next chord
  add(0, chord.bass[0], 'bass', 1);
  add(2, chord.bass[1], 'bass', 0.75 * lift(heat, 0.16));
  if (next !== chord) {
    const to = next.bass[0], from = to > chord.bass[0] ? -1 : 1;
    let step = to + from; while (!inKey(step)) step += from;
    add(3.5, step, 'bass', 0.6 * lift(heat, 0.58));
  }

  const busy = tune.length > 1 && tune[1][0] < 2;
  for (const [at, k, from] of [...(busy ? CALL : HOLD), ...(bar % 2 ? ROLL : [])]) {
    const n = chord.in[k];
    if (!rubs(at, n)) add(at, n, 'pick', (at % 1 ? 0.8 : 0.95) * lift(heat, from));
  }
  for (const at of [1, 3]) add(at, chord.in.filter(n => !grates(at, n)), 'brush', 0.5 * lift(heat, 0.62, 0.28));

  // the two sides answer the melody, and later work away underneath it: timber quick and low, stone slow and high
  for (const [at, n] of wood[bar]) add(at, n, 'wood', 0.8 * lift(heat, 0.12, 0.25));
  for (const [at, n] of stone[bar]) add(at, n, 'stone', 0.8 * lift(heat, 0.2, 0.25));
  const free = (list, at) => !list[bar].some(([t]) => Math.abs(t - at) < 0.5);
  for (const [at, k, from] of [[0, 1, 0.44], [1.5, 2, 0.44], [3, 1, 0.44], [0.5, 2, 0.7], [1, 1, 0.7], [2, 2, 0.7], [2.5, 1, 0.7], [3.5, 2, 0.7]]) {
    if (free(wood, at) && !grates(at, chord.in[k])) add(at, chord.in[k], 'wood', (from > 0.5 ? 0.38 : 0.55) * lift(heat, from, 0.25));
  }
  const bell = chord.in.map(x => x + 12).find(x => x >= 7 && x <= TOP && !rubs(0, x));
  if (bell !== undefined && bar % 2 === 0) add(0, bell, 'stone', 0.42 * lift(heat, 0.38, 0.25));

  // and the plain knocks of work going on
  for (const [at, v, from] of [[1, 0.8, 0.3], [3, 0.8, 0.3], [1.5, 0.35, 0.62], [3.5, 0.4, 0.62]]) add(at, 0, 'knock', v * lift(heat, from, 0.3));
  for (const [at, v, from] of [[0, 0.9, 0.46], [2, 0.7, 0.46], [2.5, 0.4, 0.74]]) add(at, 0, 'clack', v * lift(heat, from, 0.3));
  if (bar % 4 === 3) for (const [at, v] of [[3.25, 0.3], [3.75, 0.45]]) add(at, 0, 'knock', v * lift(heat, 0.68, 0.25));
  return out.sort((a, b) => a.at - b.at);
}

// The next thing to play. The theme comes round every other time, by turns as it is and higher up; between
// them something that suits how warm the game is, never the one heard last. While things are quiet there is a
// breath after each. `past` is the names of the parts played so far, breaths and all.
export function nextPart(past, heat, rnd = Math.random) {
  const played = past.filter(name => name !== BREATH.name), last = played[played.length - 1];
  if (!last) return PARTS[0];
  if (past[past.length - 1] !== BREATH.name && heat < 0.5) return { ...BREATH, bars: heat < 0.22 ? 2 : 1 };
  const byName = name => PARTS.find(p => p.name === name), before = played[played.length - 2];
  if (!byName(last).theme) return PARTS.find(p => p.theme && p.name !== before) || PARTS[0];
  const others = PARTS.filter(p => !p.theme && heat >= p.heat[0] && heat <= p.heat[1]);
  const fresh = others.length > 1 ? others.filter(p => p.name !== before) : others;
  return fresh[Math.floor(rnd() * fresh.length)];
}

// How fast it goes, in beats a minute: a stroll to begin with, a steady working pace by the end.
export const paceOf = heat => 70 + 20 * heat;
