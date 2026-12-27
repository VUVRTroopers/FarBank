// The songbook: the short tunes that open a game, mark a swap, and close a game won or lost. They are
// all played on the same plucked strings (audio.js), and each game has its own key, so one game's
// opening, winning run and ending belong together and the next game's sound a little different.
//
// Notes are written as semitone@beat: semitones from the key's home note (0; 4 and 7 make its chord,
// 12 is the octave) and beats of `beat` seconds.
//   lead     the melody, and `double` adds each note an octave down
//   low      a second, darker string underneath
//   strum    chords, a few notes joined by commas, brushed across
//   pad      the same, held softly on a squeezebox
//   wood, stone   beats for a soft knock of timber or of stone
//   echo     the last note comes back twice off the gorge walls
//   level    evens the tunes out, so none of a kind is louder than the rest
//   cross    the melody travels from the Woodsman's side to the Mason's (and `low` the other way)

export const TUNES = {
  // A new game: a few notes to open the day.
  start: [
    { name: 'Morning', level: 1.15, beat: 0.1, lead: '0@0 7@1 12@2' },
    { name: 'First Light', level: 0.9, beat: 0.09, lead: '0@0 4@1 7@2 14@3.6', low: '-12@0' },
    { name: 'Up and At It', beat: 0.115, wood: '0 1', lead: '7@2.2 12@3.2', low: '-5@2.2 0@3.2' },
    { name: 'Across the Gorge', level: 1.2, beat: 0.13, lead: '7@0 12@1.2', low: '-5@0 0@1.2', echo: true },
    { name: 'Open Road', level: 0.75, beat: 0.13, strum: '-12,-5,0,4@0 -7,0,5@1.5 -12,-5,0,7@3' },
    { name: 'The Latch', level: 0.8, beat: 0.11, lead: '4@0 2@0.8 0@1.6 7@2.7', low: '-12@0 -5@2.7' },
    { name: 'Stepping Stones', level: 0.8, beat: 0.078, lead: '0@0 2@1 4@2 7@3 12@4.6', low: '-12@0' },
    { name: 'Both Banks', level: 0.87, beat: 0.13, wood: '0', stone: '1.2', lead: '7@2.5', strum: '-12,-5,0,4@2.4' },
    { name: 'Good Day to You', level: 0.85, beat: 0.1, lead: '7@0 9@1 7@2 12@3.3', low: '-12@0 -8@2' },
  ],
  // The swap rule used: the piece changes hands.
  swap: [
    { name: 'Swap', level: 1.13, beat: 0.07, lead: '0@0 4@1 7@2 12@3' },
    { name: 'Crossing Over', level: 0.9, beat: 0.08, lead: '0@0 4@1 7@2 12@3', low: '12@0 7@1 4@2 0@3', cross: true },
    { name: 'Turnabout', level: 0.78, beat: 0.075, lead: '7@0 4@1 0@2 4@3.4 7@4.4 12@5.4', cross: true },
    { name: 'Fair Trade', level: 0.81, beat: 0.08, lead: '0@0 7@1 12@2.6 7@3.6 12@4.6', low: '-12@0 -5@2.6', cross: true },
    { name: 'Round the Post', level: 0.86, beat: 0.066, lead: '7@0 9@1 7@2 5@3 7@4 12@5.4', cross: true },
  ],
  // A puzzle solved: a click of something falling into place, and a nod.
  solved: [
    { name: 'There It Is', level: 1.0, beat: 0.09, lead: '4@0 7@1 12@2.2 16@4', low: '0@4' },
    { name: 'The Penny Drops', level: 0.95, beat: 0.085, wood: '0', lead: '12@1.2 7@2.2 9@3.2 12@4.6', low: '-12@1.2 0@4.6' },
    { name: 'Fits Like a Peg', level: 0.85, beat: 0.1, wood: '0 1', lead: '7@2 12@3.4', strum: '-12,-5,0,4@3.4' },
    { name: 'Keyhole', level: 0.9, beat: 0.08, stone: '0', lead: '0@1 4@2 2@3 7@4 12@5.6', low: '-5@4 -12@5.6' },
    { name: 'Clear as Day', level: 0.8, beat: 0.11, lead: '7@0 11@1 12@2 16@3.4', strum: '-5,-1,2@0 -12,-5,0,4@3.4' },
    { name: 'Well Spotted', level: 0.95, beat: 0.095, lead: '9@0 7@1 12@2 14@3 16@4.4', low: '-7@0 -12@2' },
  ],
  // The bridge is built: reels, jigs and camp calls, with a bit of hammering.
  wood: [
    { name: 'The Bridge', beat: 1, lead: '0@0 4@0.14 7@0.28 12@0.42 11@0.56 12@0.66 16@0.82 19@1', double: true, strum: '-10,-3,2@1.25 -5,2,7@1.55' },
    { name: 'Barn Raising', level: 0.86, beat: 0.118, lead: '0@0 4@1 7@2 9@3 7@4 4@5 7@6 11@7 14@8 12@9 16@12', double: true, strum: '-12,-5,0,4@9 -12,-5,0,7@12' },
    { name: 'Rolling Logs', level: 0.78, beat: 0.13, lead: '7@0 7@1.5 9@2 12@3.5 16@4 14@5.5 12@6 14@7.5 12@8', double: true, strum: '-12,-5,0@0 -15,-8,-3@4 -17,-10,-5@6 -12,-5,0,4,7@8' },
    { name: 'Camp Call', beat: 0.14, lead: '0@0 7@2 7@3 12@4 7@6 12@7 16@8', double: true, strum: '-12,-5,0,4@8', echo: true },
    { name: 'Sawdust Reel', level: 0.66, beat: 0.088, lead: '12@0 14@1 12@2 9@3 7@4 9@5 7@6 4@7 2@8 4@9 7@10 9@11 12@12 16@14', double: true, strum: '-12,-5,0@0 -12,-5@4 -17,-10,-5@8 -12,-5,0,4@12 -12,-5,0,7@14' },
    { name: 'Homeward', level: 0.8, beat: 0.2, lead: '4@0 7@1 12@2 9@3 11@4 14@5 12@6 16@7', double: true, strum: '-12,-5,0@0 -7,0,5@3 -5,-1,2@4 -12,-5,0,4@6', pad: '-7,0,5@3 -5,-1,2@4 -12,-5,0,4@6' },
    { name: 'The Last Nail', level: 0.81, beat: 0.135, wood: '0 1 2 8', lead: '7@3 9@3.5 12@4 16@5 14@6 12@7 16@8', double: true, strum: '-17,-10,-5@6 -12,-5,0,4,7@8' },
  ],
  // The wall stands: statelier, in marches, bells and one voice laid upon another.
  stone: [
    { name: 'The Wall', beat: 1, lead: '0@0 7@0.16 12@0.32 9@0.48 12@0.6 16@0.75 19@0.95', double: true, strum: '-10,-3,2@1.25 -5,2,7@1.55' },
    { name: 'Keystone', level: 0.73, beat: 0.22, lead: '7@0 12@1 11@2 14@3 12@4 16@5', double: true, strum: '-12,-5,0,4@0 -7,0,5@1 -5,-1,2@2 -12,-5,0,4@4', pad: '-12,-5,0,4@0 -7,0,5@1 -5,-1,2@2 -12,-5,0,4@4' },
    { name: 'Course on Course', level: 0.84, beat: 0.155, lead: '0@0 4@1 7@2 12@3 11@4 7@5 14@6 11@7 12@8', low: '-12@2 -8@3 -5@4 0@5 -1@6 -5@7 -12@8', strum: '-5,0,4,7@8' },
    { name: 'Quarry Bells', level: 0.85, beat: 0.128, lead: '16@0 14@1 12@2 7@3 14@4 12@5 11@6 7@7 12@8', double: true, strum: '-12,-5,0@0 -17,-10,-5@4 -12,-5,0,4@8' },
    { name: 'Capstone', beat: 0.16, stone: '0 2 4 8', low: '-12@0 -5@2 0@4', lead: '4@5 7@6 12@7 16@8', double: true, strum: '-12,-5,0,7@8' },
    { name: 'Falls to Falls', level: 0.8, beat: 0.084, lead: '0@0 4@1 7@2 12@3 0@4 5@5 9@6 12@7 2@8 7@9 11@10 14@11 16@12', low: '-12@0 -7@4 -5@8 -12@12', strum: '-5,0,4,7@12.2' },
    { name: 'The Long March', level: 0.68, beat: 0.145, stone: '0 2 4 6 8', lead: '0@0 0@1.5 0@2 4@3 7@4 4@5.5 7@6 9@7 12@8', double: true, strum: '-12,-5@0 -12,-5,0@4 -17,-10,-5@6 -12,-5,0,4@8' },
  ],
  // A game lost: quiet, a little wistful, never scolding, and some already looking to the next one.
  lose: [
    { name: 'Packing Up', level: 1.15, beat: 0.25, lead: '2@0 0@1 -3@2 -5@3.4' },
    { name: 'Long Shadows', beat: 0.27, lead: '4@0 2@1 0@2 -3@3.5', strum: '-15,-8,-3@3.6' },
    { name: 'Lanterns Out', beat: 0.27, lead: '9@0 7@0.7 5@1.8 4@2.5 2@3.6 0@4.3', low: '-7@1.8 -12@4.3' },
    { name: 'Another Day', beat: 0.22, lead: '7@0 4@1 2@2 0@3 2@4.4 4@5.3', strum: '-12,-5,0@5.4' },
    { name: 'The Leaves Turn', level: 0.8, beat: 0.27, lead: '9@0.4 8@2.4 7@4.4', strum: '-7,0,5@0 -7,0,5@2 -12,-5,0,4@4', pad: '-7,0,5@0 -7,0,5@2 -12,-5,0@4' },
    { name: 'The Walk Home', beat: 0.25, lead: '7@0 4@2 5@3 4@4', low: '-5@0 -7@1 -8@2 -10@3 -12@4' },
    { name: 'Rain on the Roof', beat: 0.21, lead: '7@0 0@0.9 4@1.5 -3@2.6 2@3.2 -5@4.4 0@5.6', low: '-12@5.6' },
    { name: 'Goodnight Waltz', level: 0.8, beat: 0.2, lead: '4@0 5@1 4@2 0@3 2@4 -1@5 0@6', low: '-12@0 -15@3 -17@4 -12@6', pad: '-12,-5@6' },
  ],
};

// The keys a game may be in, as steps from the home the first tunes were written in.
export const KEYS = [-5, -4, -3, -2, -1, 0, 1, 2];
// The next game's key. With music playing it is one that music can slip into: up a fourth or down a tone, where
// the chord that leads home in the new key is one already at home in the old. From any key that takes in all the
// others before it comes round again.
export function nextKey(key, playing, rnd = Math.random) {
  const near = KEYS.filter(k => [5, 10].includes((((k - key) % 12) + 12) % 12)), from = playing && near.length ? near : KEYS.filter(k => k !== key);
  return from[Math.floor(rnd() * from.length)];
}

// How a tune sits in the music round it: how long it runs to its last note or chord, in its own beats, and
// whether that is the chord of home, so that the music can come in right on it.
export function ending(tune) {
  const notes = ['lead', 'low', 'strum'].flatMap(part => read(tune[part])), last = Math.max(...notes.map(e => e.at));
  const chord = notes.filter(e => e.at >= last - 0.35).flatMap(e => e.notes);
  return { last, home: chord.every(n => [0, 4, 7].includes(((n % 12) + 12) % 12)) };
}

// The run up the winning chain, from the first piece to the last: notes from the home note, climbing
// two and a half octaves. A game keeps one way of climbing it.
const SCALE = [-12, -10, -8, -5, -3, 0, 2, 4, 7, 9, 12, 14, 16, 19];
const CHORD = [-12, -8, -5, 0, 4, 7, 12, 16, 19];
const on = (row, f) => Math.round(f * (row.length - 1));
export const RUNS = [
  (k, f) => SCALE[on(SCALE, f)],                                                  // straight up
  (k, f) => SCALE[f < 1 && k % 2 ? Math.max(0, on(SCALE, f) - 2) : on(SCALE, f)], // rocking back every other step
  (k, f) => CHORD[on(CHORD, f)],                                                  // up the chord
  (k, f) => SCALE[k % 2 ? Math.min(13, on(SCALE, f) + 2) : on(SCALE, f)],         // reaching ahead every other step
];
// The note for piece k of a winning chain `len` long.
export const runNote = (way, k, len) => RUNS[way % RUNS.length](k, len > 1 ? k / (len - 1) : 1);

// '0@0 4,7@1.5' as [{ at: 0, notes: [0] }, { at: 1.5, notes: [4, 7] }], in beats.
export const read = part => (part || '').split(' ').filter(Boolean).map(s => {
  const [notes, at] = s.split('@');
  return { at: Number(at), notes: notes.split(',').map(Number) };
});
export const beats = part => (part || '').split(' ').filter(Boolean).map(Number);

// The next tune of a kind: any but those heard most recently, so none comes back until at least half
// the others have been played. `heard` is the names played so far, oldest first.
export function pickTune(kind, heard = [], rnd = Math.random) {
  const all = TUNES[kind], recent = new Set(heard.slice(-Math.ceil(all.length / 2)));
  const fresh = all.filter(t => !recent.has(t.name));
  return fresh[Math.floor(rnd() * fresh.length)];
}

// What has been heard lately is kept in this browser, so a fresh visit doesn't open on the last tune.
const KEY = 'farbank.tunes.v1';
export function loadHeard() {
  let v = null;
  try { v = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { /* private mode, or not ours */ }
  return Object.fromEntries(Object.keys(TUNES).map(k => [k, v && Array.isArray(v[k]) ? v[k].filter(n => typeof n === 'string').slice(-12) : []]));
}
export function saveHeard(heard) {
  try { localStorage.setItem(KEY, JSON.stringify(heard)); } catch { /* private mode: it lasts the visit */ }
}

// The pace of a whole game going up at speed: how far through it (0..1) the piece this far down the
// list comes down. The first few at a builder's pace, then faster and faster. The board (board.js,
// assemble) and the patter that goes with it (audio.js) both keep to it.
export const assemblyPace = u => Math.pow(u, 0.72);
