// The coach's voice: an old man's mumble made of what the rest of the game is made of. Each syllable is one of
// the game's own low strings, plucked, with a breath of squeezebox under it, heard through a mouth: three
// filters where a throat and tongue would put them for that vowel, sliding there from the consonant before it,
// as on a jaw harp. A hard consonant is a light knock of wood. The notes are from the game's key, so he is never
// out of tune with the music, and his mood sets how high he pitches it and which way it goes.

// Where the mouth rings for each vowel, in hertz, and where it starts from after lips, tongue or throat.
const VOWELS = { a: [690, 1180, 2450], e: [520, 1640, 2400], i: [360, 1950, 2550], o: [500, 900, 2300], u: [370, 860, 2200] };
const FROM = { lips: [260, 760, 2150], tongue: [300, 1620, 2500], throat: [300, 1850, 2350], '': [420, 1200, 2400] };
const RING = [[1, 6], [0.72, 8], [0.16, 9]];       // how much of each is heard, and how narrow it is

// Five notes of the scale, over and over: his way up and down.
const STEPS = [0, 2, 4, 7, 9], step = k => STEPS[((k % 5) + 5) % 5] + 12 * Math.floor(k / 5);
// Each mood: where on it he starts, how low and high he goes, and where he comes to rest.
const MOODS = {
  plain: { start: 2, low: 0, high: 4, rest: 0, loud: 1 },
  think: { start: 1, low: 0, high: 3, rest: 2, loud: 0.85 },
  nod: { start: 3, low: 1, high: 5, rest: 2, loud: 1 },
  glad: { start: 4, low: 2, high: 7, rest: 5, loud: 1.05 },
  proud: { start: 5, low: 3, high: 8, rest: 5, loud: 1.1 },
  oops: { start: 2, low: -2, high: 3, rest: -1, loud: 0.95 },
  wince: { start: 3, low: -3, high: 3, rest: -3, loud: 0.95 },
};
const LEVEL = 0.32;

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

// Say the syllables (telling.js), `after` milliseconds from now. Hands back what hushes him.
export function mumble(sound, syllables, mood, after = 0) {
  const c = sound.ctx, m = MOODS[mood] || MOODS.plain, notes = lilt(syllables, mood);
  if (!c || !syllables.length) return () => {};
  const t0 = c.currentTime + after / 1000 + 0.01, end = t0 + syllables[syllables.length - 1].at / 1000 + 0.5;
  // his own low note: the game's home note, near the B below the bass clef's middle line
  const home = 2 + sound.key, low = home - 12 * Math.round((home + 23) / 12), hz = 440 * 2 ** (low / 12);
  const out = c.createGain(), mouth = c.createGain(), beard = c.createBiquadFilter(), chest = c.createBiquadFilter(), body = c.createGain();
  out.gain.value = LEVEL * m.loud;
  chest.type = 'lowpass'; chest.frequency.value = 420; body.gain.value = 0.5;      // what comes through the coat
  beard.type = 'lowpass'; beard.frequency.value = 2300; beard.Q.value = 0.4;         // and nothing sharp gets through that
  mouth.connect(chest).connect(body).connect(out);
  const rings = RING.map(([gain, q]) => {
    const f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'bandpass'; f.Q.value = q; f.frequency.value = 600; g.gain.value = gain;
    mouth.connect(f).connect(g).connect(out);
    return f.frequency;
  });
  out.connect(beard).connect(sound.sfx);
  // the breath under the strings, held on from note to note and only let through as he speaks
  const breath = c.createOscillator(), gate = c.createGain(), quaver = c.createOscillator(), depth = c.createGain();
  breath.type = 'sawtooth'; gate.gain.value = 0;
  quaver.frequency.value = 5.3; depth.gain.value = 16;                       // an old voice shakes a little, in cents
  quaver.connect(depth).connect(breath.detune);
  breath.connect(gate).connect(mouth);
  const string = sound.pluckBuffer(hz, 0.8), playing = [breath, quaver];
  syllables.forEach((s, i) => {
    const t = t0 + s.at / 1000, dur = Math.max(0.07, s.for / 1000 * 0.82), up = 2 ** (step(notes[i]) / 12), lean = s.stress || s.end ? 1 : 0.78;
    const src = c.createBufferSource(), g = c.createGain();
    src.buffer = string.buf; src.playbackRate.value = string.tune * up;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(1.25 * lean, t + 0.012);
    g.gain.setTargetAtTime(0, t + dur * 0.72, 0.028);
    src.connect(g).connect(mouth);
    src.start(t); src.stop(t + dur + 0.2);
    playing.push(src);
    breath.frequency.setValueAtTime(hz * up * (s.end === 'up' ? 0.94 : 1), t);
    breath.frequency.linearRampToValueAtTime(hz * up * (s.end === 'down' ? 0.94 : s.end === 'up' ? 1.06 : 0.985), t + dur);
    gate.gain.setValueAtTime(0, t);
    gate.gain.linearRampToValueAtTime(0.16 * lean, t + 0.022);
    gate.gain.setTargetAtTime(0, t + dur * 0.7, 0.026);
    const from = FROM[s.from] || FROM[''], to = VOWELS[s.vowel] || VOWELS.e;
    rings.forEach((f, j) => { f.setValueAtTime(from[j], t); f.exponentialRampToValueAtTime(to[j], t + Math.min(0.055, dur * 0.5)); });
    if (s.hard) sound.hit(t, { freq: 1150, q: 2.5, gain: 0.05 * lean, decay: 0.022, dest: out });
  });
  breath.start(t0); quaver.start(t0);
  breath.stop(end); quaver.stop(end);
  breath.onended = () => { out.disconnect(); beard.disconnect(); };
  return () => {
    const now = c.currentTime;
    if (now >= end) return;
    out.gain.cancelScheduledValues(now); out.gain.setTargetAtTime(0, now, 0.02);
    for (const n of playing) { try { n.stop(now + 0.12); } catch { /* it has already stopped */ } }
  };
}
