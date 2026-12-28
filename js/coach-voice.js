// The coach's voice: an old man's mumble, made the way a voice is. Cords in the throat open and close, never
// twice quite alike; breath leaks through them; and a throat and mouth, always on the way from one shape to
// the next, give it its vowels. Nothing in it stands still or switches on and off, or it would sound like a
// machine. It is worked out a sample at a time, a sentence at once, and no two sentences come out the same.
//
// It still belongs to the game: each word he leans on lands on a note of the game's key, so he is never out of
// tune with the music, and his mood sets how high he pitches it and which way it goes.

const LEVEL = 0.32;                      // how loud he is
const AGE = 1;                           // how rough and breathy: 0, a young man; 1, him; 2, on his last legs

const RATE = 16000;                      // samples a second: there is nothing high in his voice
const TICK = 40;                         // how many samples between one shape of the mouth and the next

// Where the mouth rings for each vowel, in hertz, and for the shapes that lips, tongue and throat close it to.
const VOWELS = { a: [700, 1220, 2500], e: [530, 1680, 2480], i: [360, 2020, 2650], o: [520, 930, 2380], u: [390, 960, 2300] };
const NEUTRAL = [510, 1380, 2420];
const SHUT = { lips: [270, 820, 2150], tongue: [290, 1640, 2550], throat: [280, 1780, 2250], '': [430, 1350, 2400] };
const WIDTHS = [95, 125, 190, 280, 340], HIGH = [3300, 4100];       // how damped each ring is, and the two that hardly move

// What each consonant does: how long it takes, how much voice is left in it, how much breath, how much hiss and
// where, and whether it bursts open.
const SOUNDS = {
  b: [0.05, 0.18, 0.02, 0, 0, 0.25], d: [0.045, 0.2, 0.02, 0, 0, 0.3], g: [0.05, 0.2, 0.03, 0, 0, 0.3], j: [0.06, 0.2, 0.05, 0.1, 2600, 0.2],
  p: [0.06, 0, 0.1, 0, 0, 0.6], t: [0.055, 0, 0.12, 0, 0, 0.75], k: [0.065, 0, 0.12, 0, 0, 0.7],
  m: [0.07, 0.55, 0, 0, 0, 0], n: [0.06, 0.55, 0, 0, 0, 0], l: [0.055, 0.6, 0.01, 0, 0, 0], r: [0.06, 0.6, 0.02, 0, 0, 0], w: [0.06, 0.55, 0.02, 0, 0, 0],
  s: [0.075, 0, 0.05, 0.5, 3500, 0], z: [0.065, 0.3, 0.03, 0.25, 3400, 0], f: [0.07, 0, 0.12, 0.25, 1900, 0], v: [0.055, 0.35, 0.04, 0.08, 1700, 0], h: [0.06, 0.08, 0.3, 0, 0, 0],
};
const AS = { c: 'k', q: 'k', x: 's', y: 'l' };
const BURST = { lips: 750, tongue: 3000, throat: 1700, '': 1500 };

// Five notes of the scale, over and over: his way up and down.
const STEPS = [0, 2, 4, 7, 9], step = k => STEPS[((k % 5) + 5) % 5] + 12 * Math.floor(k / 5);
// Each mood: where on it he starts, how low and high he goes, and where he comes to rest.
const MOODS = {
  plain: { start: 1, low: -1, high: 3, rest: 0, loud: 1 },
  think: { start: 0, low: -1, high: 2, rest: 1, loud: 0.85 },
  nod: { start: 2, low: 0, high: 4, rest: 1, loud: 1 },
  glad: { start: 3, low: 1, high: 5, rest: 3, loud: 1.05 },
  proud: { start: 3, low: 2, high: 6, rest: 4, loud: 1.1 },
  oops: { start: 1, low: -2, high: 3, rest: -1, loud: 0.95 },
  wince: { start: 2, low: -3, high: 3, rest: -3, loud: 0.95 },
};

// The notes he says them on, in steps of the scale: up where he leans on a word, down after, and home, or up, at
// the end of a phrase.
export function lilt(syllables, mood, rnd = Math.random) {
  const m = MOODS[mood] || MOODS.plain;
  let k = m.start;
  return syllables.map(s => {
    if (s.end === 'down') k = m.rest;
    else if (s.end === 'up') k = m.high;
    else k += s.stress ? 1 + Math.floor(rnd() * 2) : -1 + Math.floor(rnd() * 2);
    k = Math.max(m.low, Math.min(m.high, k));
    const now = k;
    if (s.end === 'down') k = m.start - 1;
    return now;
  });
}

// One opening and shutting of the cords, as the push it gives the air: open, then shut quicker than they opened.
const OPEN = 0.6, FINE = 1024;
const PUSH = Float32Array.from({ length: FINE + 1 }, (_, i) => {
  const at = i / FINE;
  return at < 0.42 ? 0.33 * Math.sin(Math.PI * at / 0.42) : at < OPEN ? -0.98 * Math.sin(Math.PI / 2 * (at - 0.42) / (OPEN - 0.42)) : 0;
});

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v)), mix = (a, b, k) => a + (b - a) * k;
const bellOf = rnd => (rnd() + rnd() + rnd() - 1.5) / 1.5;            // from -1 to 1: mostly small, now and then not

// A ring of the mouth, at `f` hertz and `w` wide: what goes in, how it carries on, and its last two samples.
const newRing = () => new Float64Array(5);
function tune(r, f, w) { const e = Math.exp(-Math.PI * w / RATE); r[2] = -e * e; r[1] = 2 * e * Math.cos(2 * Math.PI * f / RATE); r[0] = 1 - r[1] - r[2]; }
function through(r, x) { const y = r[0] * x + r[1] * r[3] + r[2] * r[4]; r[4] = r[3]; r[3] = y; return y; }

// His throat and mouth, in whatever shape they are put, sounding a few samples at a time.
class Throat {
  constructor(rnd) {
    this.rnd = rnd;
    this.f0 = 100; this.voiced = 0; this.air = 0; this.hiss = 0; this.creak = 0;                 // set from outside: the pitch, and how much of each
    this.rings = Array.from({ length: 5 }, newRing); this.spit = newRing();
    tune(this.rings[3], HIGH[0], WIDTHS[3]); tune(this.rings[4], HIGH[1], WIDTHS[4]);
    this.phase = 0; this.turn = 0; this.every = 1; this.strength = 1; this.tilt = 0; this.shutter = 0; this.gravel = 0; this.dull = 0;
  }

  sing(out, from, to) {
    const { rnd, voiced, air, hiss, creak, spit } = this, [r0, r1, r2, r3, r4] = this.rings, rate = this.f0 / RATE;
    const soft = 1 - Math.exp(-2 * Math.PI * (1500 + 3000 * clamp(voiced, 0, 1.1)) / RATE);       // quieter is duller
    let { phase, turn, every, strength, tilt, shutter, gravel, dull } = this;
    for (let n = from; n < to; n++) {
      // the cords, each time a little early or late, stronger or weaker
      phase += rate / every;
      if (phase >= 1) {
        phase -= 1; turn ^= 1;
        const rough = creak * 0.5 + 0.03 * AGE;
        every = 1 + (0.011 * AGE + 0.05 * creak) * bellOf(rnd) + (turn ? rough * 0.35 : -rough * 0.12) + creak * 0.25;
        strength = 1 + 0.09 * AGE * bellOf(rnd) - (turn ? rough * 0.7 : 0);
      }
      const spot = phase * FINE, near = spot | 0, flow = PUSH[near] + (PUSH[near + 1] - PUSH[near]) * (spot - near), white = rnd() * 2 - 1;
      shutter += ((phase < OPEN ? 1 : 0.3) - shutter) * 0.16;                                     // breath comes in puffs
      gravel += (white - gravel) * 0.014;
      tilt += (flow * strength * voiced * (1 + gravel * 1.2 * AGE) - tilt) * soft;
      let x = through(r4, through(r3, through(r2, through(r1, through(r0, tilt + white * shutter * air * 0.9)))));
      if (hiss > 0.002) { const was = spit[3]; x += (through(spit, white) - was) * hiss * 0.24; }
      dull += (x - dull) * 0.88;                                                                // and it all comes through a beard
      out[n] = dull;
    }
    Object.assign(this, { phase, turn, every, strength, tilt, shutter, gravel, dull });
  }
}

const LEAD = 0.09;                       // seconds before the first vowel, for what comes ahead of it

// The sentence as samples, on a low note of `hz`.
export function utter(syllables, mood, hz, rnd = Math.random) {
  const bell = () => bellOf(rnd);
  const lower = hz > 113 ? 1 : 0;                                       // no old man squeaks, whatever the key
  const notes = lilt(syllables, mood, rnd).map(k => step(k - lower));
  // Each syllable: when its vowel comes, a little off the beat as speech is, and what is said before it.
  const said = syllables.map((s, i) => {
    const c = SOUNDS[AS[s.on] || s.on] || null, lean = s.stress || s.end ? 1 : 0.6 + 0.12 * bell();
    const v = VOWELS[s.vowel] || VOWELS.e, slack = s.stress ? 0.1 : 0.42, off = 1 + 0.045 * bell();
    return {
      t: LEAD + s.at / 1000 + (i ? 0.012 * bell() : 0), c, lean, end: s.end, from: s.from, place: SHUT[s.from] || SHUT[''],
      shape: v.map((f, j) => mix(f, NEUTRAL[j], slack) * off * (1 + 0.02 * bell())), note: notes[i],
      nasal: s.on === 'm' || s.on === 'n',
    };
  });
  said.forEach((s, i) => {
    const next = said[i + 1], room = next ? next.t - (next.c ? next.c[0] : 0.02) - s.t : Infinity;
    s.long = Math.min(room, s.end === 'down' || s.end === 'up' ? 0.27 : s.end || !next ? 0.23 : 0.2);   // then a breath, if there is room
    s.pause = room > s.long + 0.03;
  });
  const last = said[said.length - 1], total = last.t + last.long + 0.22;
  const N = Math.ceil(total * RATE), out = new Float32Array(N);

  // where everything is heading, and where it has got to: nothing in a throat moves at once
  const now = { note: said[0].note - 1.5, voice: 0, air: 0, hiss: 0, creak: 0, f: said[0].place.slice() }, half = { ...now, f: now.f.slice() };
  const ease = (key, to, k) => { half[key] += (to - half[key]) * k; now[key] += (half[key] - now[key]) * k; };
  const PITCH = 1 - Math.exp(-TICK / RATE / 0.026), LOUD = 1 - Math.exp(-TICK / RATE / 0.009), MOUTH = 1 - Math.exp(-TICK / RATE / 0.014);

  const throat = new Throat(rnd);
  let i = 0, drift = 0, wander = 0, shake = rnd() * 6, pace = 5, burst = 0;
  for (let n = 0; n < N; n += TICK) {
    const t = n / RATE;
    while (i + 1 < said.length && t >= said[i + 1].t - (said[i + 1].c ? said[i + 1].c[0] : 0.02)) i++;
    const s = said[i], c = s.c, ahead = t < s.t;
    let to = s.shape, voice, breath, noise = 0, note = s.note, creak = 0;
    if (ahead) {
      // the consonant: the mouth closes, or nearly
      const on = c && t >= s.t - c[0];
      to = s.place; voice = on ? c[1] * s.lean : i ? 0.5 : 0; breath = on ? c[2] : 0.02;
      if (on && c[3]) { noise = c[3]; tune(throat.spit, c[4] * (1 + 0.05 * bell()), 1400); }
      if (on && c[1] < 0.4) note -= 1;                              // the pitch dips as it is held back
      burst = on ? c[5] : 0;
    } else {
      const k = (t - s.t) / s.long;
      if (burst) { half.hiss = now.hiss = burst * (0.45 + 0.2 * rnd()); tune(throat.spit, BURST[s.from] * (1 + 0.08 * bell()), 900); burst = 0; }
      voice = k < 1 ? s.lean * (1 - 0.34 * k) : s.pause ? 0 : 0.45;
      breath = k < 1 ? 0.05 + 0.03 * k : s.pause ? 0.05 * Math.max(0, 2 - k) : 0.05;
      // a vowel is on its way somewhere too
      if (k > 0.55) { const next = said[i + 1], aim = next && !s.pause ? next.place : NEUTRAL, w = 0.3 * clamp((k - 0.55) / 0.45, 0, 1); to = s.shape.map((f, j) => mix(f, aim[j], w)); }
      // up to the note and off it again, never along it; down at the end of what he has to say
      note += s.end === 'down' ? mix(1.6, -3.4, clamp(k, 0, 1.1)) : s.end === 'up' ? mix(-2.6, 1.6, clamp(k, 0, 1)) : s.end ? mix(-0.6, 1.2, clamp(k, 0, 1)) : s.lean > 0.9 ? 0.9 - 2.2 * Math.abs(k - 0.35) : -0.5 - 0.7 * k;
      if (s.end === 'down' && k > 0.55) creak = clamp((k - 0.55) / 0.4, 0, 1) * AGE;
    }
    ease('note', note, PITCH); ease('voice', voice, LOUD); ease('air', breath * (0.7 + 0.6 * AGE), LOUD); ease('hiss', noise, LOUD); ease('creak', creak, LOUD);
    for (let j = 0; j < 3; j++) { half.f[j] += (to[j] - half.f[j]) * MOUTH; now.f[j] += (half.f[j] - now.f[j]) * MOUTH; }
    // an old voice wanders, and shakes a little, but not to any beat
    wander += -wander * 0.012 + 0.05 * bell(); drift += (wander - drift) * 0.2;
    pace += (5.2 - pace) * 0.01 + 0.12 * bell(); shake += 2 * Math.PI * pace * TICK / RATE;
    const quaver = Math.sin(shake);
    const voiced = now.voice * (1 + 0.07 * AGE * quaver);
    throat.f0 = hz * 2 ** ((now.note + drift * 0.9 + quaver * 0.2 * AGE) / 12);
    throat.voiced = voiced; throat.air = now.air; throat.hiss = now.hiss; throat.creak = now.creak;
    for (let j = 0; j < 3; j++) tune(throat.rings[j], now.f[j], WIDTHS[j] * (s.nasal && ahead ? 2.2 : 1) * (1 + 0.35 * (1 - clamp(voiced, 0, 1))));
    throat.sing(out, n, Math.min(N, n + TICK));
  }
  // as loud whatever he says
  const even = 0.065 / (Math.sqrt(out.reduce((sum, v) => sum + v * v, 0) / N) || 1);
  for (let n = 0; n < N; n++) out[n] *= even * Math.min(1, (N - n) / 400);
  return out;
}

// Say the syllables (telling.js), `after` milliseconds from now. Hands back what hushes him.
export function mumble(sound, syllables, mood, after = 0) {
  const c = sound.ctx, m = MOODS[mood] || MOODS.plain;
  if (!c || !syllables.length) return () => {};
  // his own low note: the game's home note, near the B below the bass clef's middle line
  const home = 2 + sound.key, low = home - 12 * Math.round((home + 23) / 12), hz = 440 * 2 ** (low / 12);
  const samples = utter(syllables, mood, hz), buffer = c.createBuffer(1, samples.length, RATE);
  buffer.copyToChannel(samples, 0);
  const src = c.createBufferSource(), out = c.createGain();
  src.buffer = buffer; out.gain.value = LEVEL * m.loud;
  src.connect(out).connect(sound.sfx);
  src.start(Math.max(c.currentTime, c.currentTime + after / 1000 + 0.01 - LEAD));
  src.onended = () => out.disconnect();
  return () => {
    const now = c.currentTime;
    out.gain.cancelScheduledValues(now); out.gain.setTargetAtTime(0, now, 0.03);
    try { src.stop(now + 0.2); } catch { /* he had finished */ }
  };
}
