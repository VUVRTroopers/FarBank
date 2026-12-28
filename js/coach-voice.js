// What the coach's talk sounds like. He has no voice as such: he talks on a hollowed log, the same timber the
// music is played on, struck with a soft mallet and pressed so that its notes bend, with one of the game's own
// strings ringing under the words he leans on. What he says sets the rhythm, and his mood the tune: up when he
// is pleased, down and sagging when it was a slip, left hanging when he is thinking. The notes are the game's
// key's, so he is always in tune with the music.

const LEVEL = 0.32;                      // how loud he is
const LOG = 0.155, STRING = 0.1;         // and how much of that is wood, and how much the string

// Five notes of the scale, over and over: his way up and down, in semitones from the game's home note.
const STEPS = [0, 2, 4, 7, 9], step = k => STEPS[((k % 5) + 5) % 5] + 12 * Math.floor(k / 5);
// Each mood's tune, in steps of the scale: the way a phrase goes, about where he pauses, and where he comes to
// rest. That last note bends its way there from `bend` semitones off: from below if he is pleased or wondering,
// from above if not. `more` is a last small note on top, for when he really means it.
const MOODS = {
  plain: { way: [1, 3, 2], half: 2, rest: 0, bend: 0.8, loud: 1 },
  think: { way: [1, 2, 1], half: 2, rest: 3, bend: -2, loud: 0.85 },
  nod: { way: [2, 4, 3], half: 3, rest: 2, bend: 1.2, loud: 1 },
  glad: { way: [2, 4, 5], half: 4, rest: 5, bend: -2, more: 7, loud: 1 },
  proud: { way: [2, 5, 6], half: 5, rest: 7, bend: -2, more: 8, loud: 1.05 },
  oops: { way: [2, 1, 0], half: 0, rest: -1, bend: 2.6, loud: 0.95 },
  wince: { way: [3, 1, -1], half: -1, rest: -2, bend: 3.4, loud: 0.95 },
};
const APART = 0.15;                      // seconds: words he doesn't lean on are passed over if they come closer than this

const mix = (a, b, k) => a + (b - a) * k;

// The tune for some syllables (telling.js): for each note when it comes, in seconds, its step of the scale, how
// hard it is struck, how far off it starts, and how long until the next. `end` closes a phrase, `last` the lot.
export function phrase(syllables, mood, rnd = Math.random) {
  const m = MOODS[mood] || MOODS.plain, said = [], notes = [];
  for (const s of syllables) if (!said.length || s.end || s.stress || (s.at - said[said.length - 1].at) / 1000 >= APART) said.push(s);
  let from = 0, was = null;
  said.forEach((s, i) => {
    const last = i === said.length - 1;
    if (!s.end && !last) return;
    const run = said.slice(from, i + 1), legs = m.way.length - 1;
    from = i + 1;
    run.forEach((r, j) => {
      const end = j === run.length - 1;
      if (end) { notes.push({ t: r.at / 1000, k: last ? m.rest : m.half + (rnd() < 0.3 ? 1 : 0), lean: 1, bend: last ? m.bend : r.end === 'up' ? -1.6 : 0.5, end, last }); was = null; return; }
      // along the mood's way, higher where he leans on a word and lower between, and never the same note twice running
      const along = j / (run.length - 1) * legs, leg = Math.min(legs - 1, Math.floor(along));
      let k = Math.round(mix(m.way[leg], m.way[leg + 1], along - leg) + (r.stress ? 0.8 : -0.7) + rnd() - 0.5);
      if (k === was) k += r.stress ? 1 : -1;
      was = k;
      notes.push({ t: r.at / 1000 + (j ? (rnd() - 0.5) * 0.016 : 0), k, lean: r.stress ? 0.9 : 0.55 + 0.1 * rnd(), bend: r.stress ? -0.7 : 0.25, end, last: false });
    });
  });
  const z = notes[notes.length - 1];
  if (z && m.more) notes.push({ t: z.t + 0.13, k: m.more, lean: 0.62, bend: 0, end: false, last: true });
  notes.forEach((n, i) => { n.for = i + 1 < notes.length ? notes[i + 1].t - n.t : 1; });
  return notes;
}

// Say the syllables, `after` milliseconds from now. Hands back what hushes him.
export function talk(sound, syllables, mood, after = 0) {
  const c = sound.ctx, notes = phrase(syllables, mood);
  if (!c || !notes.length) return () => {};
  const t0 = c.currentTime + after / 1000 + 0.01, out = c.createGain(), playing = [];
  out.gain.value = LEVEL * (MOODS[mood] || MOODS.plain).loud;
  out.connect(sound.sfx);
  if (sound.music.send) out.connect(sound.music.send);                   // he is heard across the gorge, as the tunes are
  // Both are made for the game's home note, an octave down, and played faster or slower from there.
  const log = sound.music.tuned('log', -12), string = sound.pluckBuffer(440 * 2 ** (-10 / 12), 0.3);
  const strike = (buffer, tune, n, t, gain) => {
    const src = c.createBufferSource(), g = c.createGain(), speed = tune * 2 ** ((sound.key + step(n.k)) / 12);
    src.buffer = buffer;
    src.playbackRate.setValueAtTime(speed * 2 ** (n.bend / 12), t);
    src.playbackRate.setTargetAtTime(speed, t + (n.end ? 0.03 : 0), n.end ? 0.06 : 0.023);
    g.gain.setValueAtTime(gain * n.lean, t);
    src.connect(g).connect(out);
    src.start(t);
    playing.push(src);
    return g.gain;
  };
  for (const n of notes) {
    const t = t0 + n.t;
    strike(log, 1, n, t, LOG);
    if (n.lean < 0.8 && !n.last) continue;
    const held = strike(string.buf, string.tune, n, t + 0.004, n.end || n.last ? STRING : STRING * 0.6);
    if (!n.last) held.setTargetAtTime(0, t + n.for * 0.9, 0.06);         // the last one rings on
  }
  playing[playing.length - 1].onended = () => out.disconnect();
  return () => {
    const now = c.currentTime;
    out.gain.setTargetAtTime(0, now, 0.03);
    for (const src of playing) { try { src.stop(now + 0.2); } catch { /* it has already stopped */ } }
  };
}
