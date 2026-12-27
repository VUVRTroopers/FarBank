// The voices of the gorge: what the water, the reeds, the cabin door, the trees, the rocks and the
// creatures say when they are touched or go about their business.
// Everything here is made from the few things the game's music is made from, and tuned to the key the
// game is in, so that a tap on the scenery is a note in the same tune:
//   • a drop of water (a small bubble ringing as it closes), struck wood, struck stone;
//   • the reeds as a set of pipes, blown; the falls and the skipping pebbles on the plucked strings;
//   • birds that whistle in the scale.
// Leaves and rock are made of many tiny separate sounds, never one wash of noise.
// Each voice is (S, t, o): the Sound that plays it, when, and { pan, tap, … }. What the creatures do of
// their own accord goes out with the ambience, and quietly; when they have been tapped (`tap`) it is an answer.

const STEPS = [0, 2, 4, 7, 9];
const HOME = 2;                                  // the tunes' home note, in steps from A4 (audio.js)
const rand = (a, b) => a + Math.random() * (b - a);
const int = (a, b) => Math.floor(rand(a, b + 1));
const pick = list => list[Math.floor(Math.random() * list.length)];
// Step k of the game's own five-note scale, in semitones from A4 (before its key), and as a frequency.
const step = k => HOME + STEPS[((k % 5) + 5) % 5] + 12 * Math.floor(k / 5);
const hz = (S, k) => 440 * Math.pow(2, (step(k) + S.key) / 12);

// Where a sound goes: the side of the scene it comes from, and out with the ambience or the effects.
function place(S, o = {}, amb = false) {
  const c = S.ctx, dest = amb && !o.tap ? S.amb : S.sfx;
  if (!o.pan || !c.createStereoPanner) return dest;
  const p = c.createStereoPanner(); p.pan.value = Math.max(-0.8, Math.min(0.8, o.pan)); p.connect(dest);
  return p;
}
const hush = (S, o) => !S.ambienceOn && !o.tap;   // a creature minding its own business, with the ambience off
const loud = o => (o.tap ? 0.6 : 1);               // the effects channel is nearly twice as loud as the ambience

// ---- materials ---------------------------------------------------------------------------------------

// One drop: the slap of it, then the bubble it takes under, which rings a little sharper as it closes.
function drop(S, t, f, { gain = 0.05, len = 0.055, rise = 0.35, slap = 0.3, dest }) {
  const c = S.ctx, o = c.createOscillator(), g = c.createGain(), s = t + 0.012;
  o.type = 'sine'; o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(f * (1 + rise), s + len * 2.2);
  g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(gain, s + 0.003); g.gain.exponentialRampToValueAtTime(gain * 0.002, s + 0.003 + len * 2.2);
  o.connect(g).connect(dest); o.start(s); o.stop(s + len * 2.2 + 0.02);
  if (slap) S.hit(t, { freq: Math.min(3200, f * 2.2), q: 1.4, gain: gain * slap, attack: 0.001, decay: 0.012, dest });
}

// Something struck: its own few pitches, each dying at its own rate, and the knock itself.
function strike(S, t, f, parts, { gain = 0.15, knock = 0.4, at = 6, len = 0.02, dest }) {
  for (const [ratio, level, decay] of parts) S.tone(t, { freq: f * ratio * 1.03, to: f * ratio, type: 'sine', gain: gain * level, attack: 0.001, decay, dest });
  if (knock) S.hit(t, { freq: Math.min(5200, f * at), q: 1.1, gain: gain * knock, attack: 0.001, decay: len, dest });
}
const DOOR = [[1, 1, 0.13], [2.32, 0.55, 0.075], [4.1, 0.3, 0.04], [6.7, 0.14, 0.02]];
const STICK = [[1, 1, 0.03], [2.7, 0.4, 0.014]];
const PEBBLE = [[1, 1, 0.022], [2.76, 0.5, 0.012]];

// A blown pipe: breath first, the note scooped up to, a touch of the twelfth above.
function pipe(S, t, f, { gain = 0.04, len = 0.35, dest }) {
  const c = S.ctx, g = c.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.045); g.gain.setTargetAtTime(gain * 0.72, t + 0.06, 0.05); g.gain.setTargetAtTime(0, t + len, 0.07);
  g.connect(dest);
  for (const [r, l] of [[1, 1], [3, 0.09]]) {
    const o = c.createOscillator(), v = c.createGain(); v.gain.value = l;
    o.type = 'sine'; o.frequency.setValueAtTime(f * r * 0.965, t); o.frequency.exponentialRampToValueAtTime(f * r, t + 0.05);
    o.connect(v).connect(g); o.start(t); o.stop(t + len + 0.5);
  }
  S.hit(t, { freq: f * 2, q: 5, gain: gain * 1.5, attack: 0.012, decay: 0.07, dest });
  S.hit(t + 0.02, { freq: f, q: 16, gain: gain * 1.6, attack: 0.06, decay: len, dest });
}

// Leaves against each other: a flurry of dry little touches, thick at first and thinning out.
function leaves(S, t, { n = 16, span = 0.5, low = 2200, high = 4600, gain = 0.03, dry = 0.012, dest }) {
  for (let i = 0; i < n; i++) {
    const u = Math.pow(Math.random(), 1.5), v = 1 - 0.75 * u;
    S.hit(t + u * span, { freq: rand(low, high), q: rand(1.2, 3), gain: gain * v * rand(0.4, 1), attack: 0.002, decay: dry * rand(0.6, 2), dest });
  }
}

// A whistled phrase: [start, length, scale step, scale step it slides to], and how it trembles.
function whistle(S, t, notes, { gain = 0.03, dest, trill = 0, soft = 0.012 }) {
  const c = S.ctx;
  for (const [at, len, a, b = a] of notes) {
    const o = c.createOscillator(), g = c.createGain(), s = t + at;
    o.type = 'sine'; o.frequency.setValueAtTime(hz(S, a), s); o.frequency.exponentialRampToValueAtTime(hz(S, b), s + len);
    if (trill) { const l = c.createOscillator(), d = c.createGain(); l.frequency.value = trill; d.gain.value = hz(S, a) * 0.03; l.connect(d).connect(o.frequency); l.start(s); l.stop(s + len + 0.05); }
    g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(gain, s + Math.min(soft, len * 0.3)); g.gain.setTargetAtTime(gain * 0.6, s + len * 0.35, len * 0.4); g.gain.linearRampToValueAtTime(0, s + len + 0.02);
    o.connect(g).connect(dest); o.start(s); o.stop(s + len + 0.04);
  }
}

// ---- birdsong ------------------------------------------------------------------------------------------
// Scale steps 8 to 15 are the birds' own octave and a half, well above the strings.

const SONGS = {
  // two long notes, the second lower and with a catch in it
  chickadee: () => { const k = int(12, 13); return [[0, 0.3, k], [0.38, 0.15, k - 1], [0.56, 0.26, k - 1]]; },
  // three clear calls and a run down
  sparrow: () => { const k = int(10, 12), out = [[0, 0.09, k], [0.17, 0.09, k], [0.34, 0.09, k]]; for (let i = 0; i < 5; i++) out.push([0.52 + i * 0.075, 0.05, k + 2 - i, k + 1 - i]); return out; },
  // it bounces: down, up, down, up
  goldfinch: () => { const k = int(11, 13); return [[0, 0.08, k + 1, k], [0.11, 0.06, k - 1], [0.19, 0.06, k - 1, k], [0.29, 0.16, k + 1, k + 2], [0.62, 0.08, k, k - 1], [0.73, 0.12, k + 1]]; },
  // a tumble of notes, far too many of them for its size
  wren: () => { const out = []; let k = int(12, 14), at = 0; for (let i = 0; i < 13; i++) { out.push([at, 0.04, k, k + (i % 3 ? -1 : 1)]); at += i < 4 ? 0.085 : 0.062; k += pick([-2, -1, -1, 1]); k = Math.max(8, Math.min(14, k)); } return out; },
};
const CALLS = {
  chickadee: () => [[0, 0.05, 12, 11], [0.1, 0.09, 9], [0.22, 0.09, 9]],
  sparrow: () => [[0, 0.045, 12, 10], ...(Math.random() < 0.5 ? [[0.14, 0.045, 12, 10]] : [])],
  goldfinch: () => [[0, 0.05, 12, 11], [0.08, 0.05, 11], [0.16, 0.08, 13, 14]],
  wren: () => [[0, 0.03, 13, 11], [0.09, 0.03, 13, 11], [0.17, 0.03, 13, 11]],
};

export const GORGE = {
  // ---- water ----

  // A pebble touching the water on its way across: a slap, a drop, and a string plucked a step higher
  // each time. o.k: which touch it is; o.from: the step the first one starts on.
  skip(S, t, o) {
    const dest = place(S, o), k = o.k || 0, up = (o.from || 0) + k, v = 1 / (1 + k * 0.16);
    S.hit(t, { type: 'lowpass', freq: 1500, q: 0.6, gain: 0.05 * v, attack: 0.002, decay: 0.03, dest });
    drop(S, t, hz(S, up + 3), { gain: 0.06 * v, len: 0.05, slap: 0.2, dest });
    S.pluck(t + 0.008, step(up), { gain: 0.1 * v, bright: 0.4, pan: o.pan, key: S.key });
  },
  // And going under at the end: one fat, low drop and a bubble or two after it.
  sink(S, t, o) {
    const dest = place(S, o), k = o.from || 0;
    drop(S, t, hz(S, k - 4), { gain: 0.11, len: 0.085, rise: 0.8, slap: 0.35, dest });
    S.hit(t, { type: 'lowpass', freq: 900, q: 0.6, gain: 0.05, attack: 0.003, decay: 0.06, dest });
    for (let i = 0, d = 0.16; i < int(1, 3); i++, d += rand(0.07, 0.13)) drop(S, t + d, hz(S, k + int(1, 4)), { gain: 0.022, len: 0.035, slap: 0, dest });
  },
  // A piece of the old board going under (raise.js): one low round drop, a few a second at most.
  'drop-in'(S, t, o) {
    if (S.ctx.currentTime - (S.lastDropIn || 0) < 0.07) return;
    S.lastDropIn = S.ctx.currentTime;
    drop(S, t, hz(S, int(-7, -2)), { gain: 0.07, len: 0.085, rise: 0.7, slap: 0.25, dest: place(S, o) });
  },
  // Anything small and alive going in: a frog, a fish.
  plop(S, t, o) {
    const dest = place(S, o);
    drop(S, t, hz(S, int(-3, 0)), { gain: 0.085, len: 0.07, rise: 0.7, slap: 0.4, dest });
    drop(S, t + rand(0.09, 0.14), hz(S, int(2, 5)), { gain: 0.03, len: 0.04, slap: 0, dest });
  },
  // Something bigger: a duck setting down, a salmon falling back. Many drops, falling where they may.
  splash(S, t, o) {
    const dest = place(S, o);
    S.hit(t, { type: 'lowpass', freq: 700, q: 0.6, gain: 0.07, attack: 0.008, decay: 0.12, dest });
    drop(S, t, hz(S, int(-5, -3)), { gain: 0.08, len: 0.09, rise: 0.6, slap: 0.3, dest });
    for (let i = 0; i < 9; i++) { const u = Math.random() ** 1.4; drop(S, t + 0.05 + u * 0.45, hz(S, int(1, 8)), { gain: 0.03 * (1 - 0.7 * u), len: 0.035, slap: 0.25, dest }); }
  },
  // A hand put into the falls: the drops thrown off it, pattering down.
  spill(S, t, o) {
    const dest = place(S, o);
    for (let i = 0; i < 16; i++) { const u = Math.random() ** 1.3; drop(S, t + u * 1.1, hz(S, int(2, 10)), { gain: 0.026 * (1 - 0.7 * u), len: rand(0.025, 0.045), slap: 0.3, dest }); }
  },
  // One string of the falls, as its colour of the bow is drawn: red is the lowest, violet the highest.
  harp(S, t, o) {
    const k = o.k || 0, v = o.soft ? 0.65 : 1;
    S.pluck(t, step(k), { gain: 0.23 * v, bright: o.night ? 0.3 : 0.55, pan: o.pan, key: S.key });
    if (k % 2 === 0) S.pluck(t + 0.012, step(k - 5), { gain: 0.05 * v, bright: 0.3, pan: (o.pan || 0) * 0.5, key: S.key });
    drop(S, t + 0.03, hz(S, k + 5), { gain: 0.014 * v, len: 0.04, slap: 0, dest: place(S, o) });
  },

  // ---- wood, reeds and leaves ----

  // Knuckles on the cabin door, on the beats in o.at ([seconds, how hard]); from inside, through the planks.
  knock(S, t, o) {
    const c = S.ctx; let dest = place(S, o);
    if (o.inside) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 620; f.Q.value = 0.4; f.connect(dest); dest = f; }
    const f = hz(S, -8);
    (o.at || [[0, 0.9], [0.17, 0.8], [0.34, 1]]).forEach(([d, v = 1], i) => {
      const s = t + d + rand(0, 0.008);
      strike(S, s, f * (o.inside ? 0.94 : 1) * (1 + (i % 2) * 0.035 + rand(-0.01, 0.01)), DOOR, { gain: 0.11 * v * (o.inside ? 0.8 : 1), knock: o.inside ? 0.15 : 0.55, at: 7, len: 0.014, dest });
      if (!o.inside && v > 0.85) S.hit(s + 0.028, { freq: 3300, q: 9, gain: 0.04 * v, attack: 0.001, decay: 0.03, dest });       // the latch, loose in its keep
    });
  },
  // A hand through the reeds: dry stalks clicking together, and the hollow ones sounding, each its own note.
  pipes(S, t, o) {
    const dest = place(S, o);
    for (let i = 0; i < 6; i++) strike(S, t + Math.random() ** 1.3 * 0.4, rand(1500, 2300), STICK, { gain: 0.035 * rand(0.5, 1), knock: 0.3, at: 2, len: 0.008, dest });
    (o.notes || [0, 2, 1]).forEach((k, i) => pipe(S, t + 0.02 + (o.gap || 0.13) * i, hz(S, k), { gain: 0.042 * (1 - i * 0.13), len: 0.26 + 0.05 * i, dest }));
  },
  // A tree shaken, or a bush: o.kind 'pine' (soft needles and a creak of the bough), 'leaf' or 'bush'.
  rustle(S, t, o) {
    const dest = place(S, o), kind = o.kind || 'bush';
    if (kind === 'pine') {
      leaves(S, t, { n: 20, span: 0.75, low: 1500, high: 3000, gain: 0.09, dry: 0.022, dest });
      S.tone(t + 0.03, { freq: hz(S, -9) * 1.06, to: hz(S, -9), type: 'triangle', gain: 0.045, attack: 0.05, decay: 0.16, dest });
    } else if (kind === 'leaf') leaves(S, t, { n: 26, span: 0.8, low: 2300, high: 4600, gain: 0.17, dry: 0.011, dest });
    else {
      leaves(S, t, { n: 14, span: 0.35, low: 2000, high: 4200, gain: 0.13, dest });
      for (let i = 0; i < 2; i++) strike(S, t + rand(0.02, 0.2), rand(900, 1300), STICK, { gain: 0.03, knock: 0.3, at: 3, len: 0.008, dest });   // twigs
    }
  },
  // A cone dropping out of a pine: once on the ground and once more as it bounces.
  cone(S, t, o) { const dest = place(S, o); for (const [d, v] of [[0, 1], [0.13, 0.45], [0.2, 0.2]]) strike(S, t + d, hz(S, 0) * (1 + d), STICK, { gain: 0.09 * v, knock: 0.4, at: 3, len: 0.012, dest }); },
  // Long grass parted, and what was sitting in it springing off: a dry tick, and a tick further away.
  grass(S, t, o) {
    const dest = place(S, o);
    leaves(S, t, { n: 7, span: 0.16, low: 1800, high: 3400, gain: 0.11, dest });
    for (let i = 0; i < (o.n || 2); i++) for (let j = 0; j < 3; j++) strike(S, t + 0.06 + i * 0.1 + j * 0.022, 2300 + i * 260, STICK, { gain: 0.034 / (1 + i * 0.5), knock: 0, dest });
  },
  // After dark the grass gives up its fireflies, each a high, soft string.
  glow(S, t, o) { const n = o.n || 4, k = int(5, 7); for (let i = 0; i < n; i++) S.pluck(t + i * rand(0.11, 0.2), step(k + pick([0, 1, 2, 3, 4])), { gain: 0.085, bright: 0.25, pan: (o.pan || 0) + rand(-0.2, 0.2), key: S.key }); },

  // ---- rock and fire ----

  // Stones let go down a cliff: each one bounces quicker and quicker, and (o.wet) ends in the river.
  pebbles(S, t, o) {
    const dest = place(S, o);
    for (let i = 0; i < 3; i++) {
      const f = hz(S, pick([8, 9, 10, 12])) * rand(0.98, 1.02); let d = i * rand(0.05, 0.1), gap = rand(0.13, 0.2), v = 1;
      for (let j = 0; j < 6; j++) { strike(S, t + d, f * (1 + j * 0.015), PEBBLE, { gain: 0.055 * v, knock: 0.35, at: 1.6, len: 0.006, dest }); d += gap; gap *= 0.74; v *= 0.78; }
    }
    if (o.wet) for (let i = 0; i < 3; i++) drop(S, t + o.wet + i * rand(0.06, 0.16), hz(S, int(-1, 5)), { gain: 0.055, len: 0.05, dest });
  },
  crackle(S, t, o) {
    const dest = place(S, o);
    S.hit(t, { type: 'lowpass', freq: 380, q: 0.7, gain: 0.12, attack: 0.04, decay: 0.3, dest });
    for (let i = 0; i < 11; i++) strike(S, t + 0.03 + Math.random() * 0.7, rand(700, 2100), STICK, { gain: 0.07 * rand(0.3, 1), knock: 0.9, at: 2.4, len: 0.007, dest });
  },

  // ---- creatures ----

  chirp(S, t, o) { if (!hush(S, o)) whistle(S, t, (CALLS[o.sp] || CALLS.sparrow)(), { gain: 0.036 * loud(o), dest: place(S, o, true) }); },
  song(S, t, o) { if (!hush(S, o)) whistle(S, t, (SONGS[o.sp] || SONGS.sparrow)(), { gain: o.far ? 0.016 : 0.028, trill: o.sp === 'wren' ? 0 : 26, dest: place(S, o, true) }); },
  // Put up in a fright: the same bird, quick and high, and its wings.
  alarm(S, t, o) {
    if (hush(S, o)) return;
    const dest = place(S, o, true), k = int(12, 13);
    if (o.sp === 'crow') GORGE.caw(S, t, o);
    else if (o.sp === 'owl') GORGE.hoot(S, t, o);
    else if (o.sp === 'magpie') GORGE.rattle(S, t, o);
    else whistle(S, t, [[0, 0.04, k + 1, k - 1], [0.07, 0.04, k + 1, k - 1], [0.14, 0.05, k + 1, k - 2]], { gain: 0.045 * loud(o), dest });
    GORGE.wings(S, t + 0.04, o);
  },
  wings(S, t, o) { if (hush(S, o)) return; const dest = place(S, o, true), n = o.big ? 5 : 8, gap = o.big ? 0.13 : 0.062; for (let i = 0; i < n; i++) S.hit(t + i * gap, { type: 'lowpass', freq: o.big ? 420 : 760, q: 0.7, gain: 0.24 * loud(o) * (1 - i / (n + 1)), attack: 0.012, decay: gap * 0.6, dest }); },
  caw(S, t, o) {
    if (hush(S, o)) return;
    const dest = place(S, o, true);
    for (const d of o.tap ? [0, 0.22, 0.42] : Math.random() < 0.5 ? [0] : [0, 0.3]) {
      S.hit(t + d, { freq: 900, q: 2.2, gain: 0.2 * loud(o), attack: 0.015, decay: 0.15, dest });
      S.tone(t + d, { freq: 520, to: 430, type: 'triangle', gain: 0.045 * loud(o), attack: 0.015, decay: 0.15, dest });
    }
  },
  // An owl in the dark: two low, soft notes, the first of them the home note of the tune.
  hoot(S, t, o) {
    if (hush(S, o)) return;
    const dest = place(S, o, true), f = hz(S, 0) * (hz(S, 0) > 500 ? 0.5 : 1), v = loud(o) * (o.tap ? 1.3 : 1);
    S.tone(t, { freq: f, to: f * 0.96, type: 'sine', gain: 0.034 * v, attack: 0.05, decay: 0.3, dest });
    S.tone(t + 0.5, { freq: f * 0.94, to: f * 0.87, type: 'sine', gain: 0.032 * v, attack: 0.06, decay: 0.48, dest });
    S.hit(t + 0.5, { type: 'lowpass', freq: 600, q: 0.7, gain: 0.012 * v, attack: 0.05, decay: 0.3, dest });
  },
  // A magpie: a short dry chatter.
  rattle(S, t, o) { if (hush(S, o)) return; const dest = place(S, o, true); for (let i = 0; i < (o.tap ? 8 : 5); i++) S.hit(t + i * 0.07, { freq: 1700 + Math.random() * 300, q: 1.6, gain: 0.2 * loud(o), attack: 0.003, decay: 0.04, dest }); },
  // A woodpecker on a stilt: a quick roll of soft knocks on wood, slowing at the end.
  drum(S, t, o) { if (hush(S, o)) return; const dest = place(S, o, true), k = int(10, 14); for (let i = 0, d = 0; i < k; i++, d += 0.042 + i * 0.0016) strike(S, t + d, 620, STICK, { gain: 0.07 * (0.6 + 0.4 * Math.sin((i / k) * Math.PI)), knock: 0.9, at: 2, len: 0.02, dest }); },
  // Chicks begging: a thin, high peep.
  cheep(S, t, o) { if (hush(S, o)) return; const f = 3300 + Math.random() * 500; for (const d of o.tap ? [0, 0.11] : [0]) S.tone(t + d, { freq: f, to: f * 1.12, type: 'sine', gain: 0.017 * loud(o) * (o.tap ? 1.4 : 1), attack: 0.008, decay: 0.05, dest: place(S, o, true) }); },
  // A duck: a nasal, wooden "kwak", or (o.n) a whole laugh of them running down.
  quack(S, t, o) {
    if (hush(S, o)) return;
    const c = S.ctx, dest = place(S, o, true), n = o.n || 1;
    for (let i = 0, d = 0; i < n; i++, d += 0.17 + i * 0.012) {
      const v = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), s = t + d, p = (400 + Math.random() * 25) * Math.pow(0.95, i), l = 0.13 - i * 0.008;
      v.type = 'sawtooth'; v.frequency.setValueAtTime(p * 0.9, s); v.frequency.linearRampToValueAtTime(p, s + 0.02); v.frequency.exponentialRampToValueAtTime(p * 0.72, s + l);
      f.type = 'bandpass'; f.Q.value = 3; f.frequency.setValueAtTime(760, s); f.frequency.linearRampToValueAtTime(1180, s + 0.035); f.frequency.linearRampToValueAtTime(820, s + l);
      const a = 0.42 * loud(o) * Math.pow(0.8, i);
      g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(a, s + 0.012); g.gain.exponentialRampToValueAtTime(a * 0.01, s + l + 0.02);
      v.connect(f).connect(g).connect(dest); v.start(s); v.stop(s + l + 0.03);
    }
  },
  // A frog in the reeds: a low "rrib-it".
  frog(S, t, o) {
    if (hush(S, o)) return;
    const c = S.ctx, dest = place(S, o, true), p = rand(165, 190);
    for (const [d, len, up] of [[0, 0.08, 1], [0.11, 0.05, 1.18]]) {
      const v = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), s = t + d;
      v.type = 'sawtooth'; v.frequency.value = p * up;
      f.type = 'bandpass'; f.frequency.setValueAtTime(420, s); f.frequency.linearRampToValueAtTime(620 * up, s + len); f.Q.value = 4;
      g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(0.34 * loud(o), s + 0.01); g.gain.exponentialRampToValueAtTime(0.0008, s + len);
      v.connect(f).connect(g).connect(dest); v.start(s); v.stop(s + len + 0.02);
    }
  },
  // A heron put out: one harsh, low call.
  croak(S, t, o) {
    if (hush(S, o)) return;
    const dest = place(S, o, true);
    S.hit(t, { freq: 620, q: 1.6, gain: 0.34 * loud(o), attack: 0.012, decay: 0.2, dest });
    S.tone(t, { freq: 150, to: 112, type: 'sawtooth', gain: 0.045 * loud(o), attack: 0.012, decay: 0.2, dest });
  },
  // A deer stamping: a short soft blow, and the hoof coming down.
  snort(S, t, o) {
    if (hush(S, o)) return;
    const dest = place(S, o, true);
    S.hit(t, { type: 'lowpass', freq: 900, q: 0.7, gain: 0.09 * loud(o), attack: 0.01, decay: 0.14, dest });
    S.tone(t + 0.16, { freq: 104, to: 66, type: 'sine', gain: 0.1 * loud(o), decay: 0.09, dest });
  },
  // A rabbit's warning: a soft low thump on the ground, or (tapped) two.
  thump(S, t, o) { if (hush(S, o)) return; const dest = place(S, o, true); for (const d of o.tap ? [0, 0.13] : [0]) { S.tone(t + d, { freq: 98, to: 58, type: 'sine', gain: 0.1 * loud(o), decay: 0.09, dest }); S.hit(t + d, { type: 'lowpass', freq: 300, q: 0.7, gain: 0.05 * loud(o), decay: 0.06, dest }); } },
  // A fox: one short, surprised yelp.
  yip(S, t, o) {
    if (hush(S, o)) return;
    const dest = place(S, o, true);
    S.tone(t, { freq: 560, to: 900, type: 'triangle', gain: 0.06 * loud(o), attack: 0.012, decay: 0.05, dest });
    S.tone(t + 0.055, { freq: 900, to: 480, type: 'triangle', gain: 0.07 * loud(o), attack: 0.006, decay: 0.1, dest });
    S.hit(t + 0.02, { freq: 1500, q: 2, gain: 0.02, attack: 0.01, decay: 0.08, dest });
  },
  // A squirrel scolding: a quick run of dry little clicks, like a stick along a fence.
  chatter(S, t, o) {
    if (hush(S, o)) return;
    const dest = place(S, o, true), k = int(6, 10), f = rand(1250, 1450);
    for (let i = 0; i < k; i++) strike(S, t + i * 0.055 + Math.random() * 0.008, f * (1 + 0.12 * Math.sin(i)), STICK, { gain: 0.11 * loud(o) * (1 - i / (k + 5)), knock: 0.8, at: 2.4, len: 0.01, dest });
  },
  // A marmot's alarm: one falling whistle, and (tapped) a second.
  whistle(S, t, o) { if (!hush(S, o)) whistle(S, t, o.tap ? [[0, 0.15, 10, 9], [0.24, 0.12, 10, 8]] : [[0, 0.17, 10, 9]], { gain: 0.045 * loud(o), dest: place(S, o, true) }); },
  // A dragonfly's wings, put up off a reed; a butterfly, hardly a sound at all.
  whirr(S, t, o) { if (hush(S, o)) return; const dest = place(S, o, true); for (let i = 0; i < 12; i++) S.hit(t + i * 0.026, { freq: 1000 + 40 * i, q: 3, gain: 0.3 * loud(o) * Math.sin(((i + 1) / 13) * Math.PI), attack: 0.004, decay: 0.012, dest }); },
  flit(S, t, o) { S.pluck(t, step(8), { gain: 0.13, bright: 0.25, pan: o.pan, key: S.key }); S.pluck(t + 0.09, step(10), { gain: 0.09, bright: 0.25, pan: o.pan, key: S.key }); },
};
