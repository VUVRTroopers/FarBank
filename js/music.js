// Plays the score (score.js) under the game, on the game's own strings and on bars of timber and stone tuned to
// go with them. It is written out a bar at a time, about a second ahead of the clock, so it can follow the game
// from bar to bar: `mood` says how near the end the game is, and the music leans towards that a little with
// each bar, never all at once.
//
// It doesn't stop for the game's own tunes either: they are part of it (see cue). When a new game is on its way
// it moves on its next half beat to the chord that leads into the new key and waits there; the opening tune comes in
// on the beat and the music goes on under it. When the last piece goes down it does the same in the key it is in,
// with its beat drawn in or out a little so that the closing tune, at the top of the run up the winning chain,
// falls right on it; and the last note of that tune is the first of the music as it settles down again.

import { pluckString } from './strings.js';
import { ending } from './tunes.js';
import { arrange, chordsOf, nextPart, paceOf, BAR, BARS, BREATH, CHORDS, TURN, WAIT } from './score.js';

const HOME = 2;                // the tunes' home note, in steps from A4 (audio.js)
const LEVEL = 0.3;             // how loud the music is: a background to the river and the creatures, not the other way round
const AHEAD = 1.1, TICK = 160; // seconds written ahead, and how often that is seen to, in ms
const WARMER = 0.075, CALMER = 0.2;      // the most the heat may change in one bar, up and down
// Each voice: its level next to the melody's, where it sits from left to right, and how bright its strings are.
const VOICES = {
  lead: { gain: 0.2, pan: -0.08, bright: 0.45 }, under: { gain: 0.2, pan: 0.12, bright: 0.35 },
  bass: { gain: 0.17, pan: 0, bright: 0.35 }, pick: { gain: 0.115, pan: 0.2, bright: 0.35 }, brush: { gain: 0.05, pan: 0.32, bright: 0.45 },
  wood: { gain: 0.075, pan: -0.45 }, stone: { gain: 0.055, pan: 0.45 },
  knock: { gain: 0.3, pan: -0.38 }, clack: { gain: 0.3, pan: 0.38 },
};
// Tuned bars: the parts of their ring as [times the note, loudness, seconds to fade], and the length kept.
const BARS_OF = {
  wood: { rings: [[1, 1, 0.2], [3.93, 0.22, 0.055], [9.2, 0.07, 0.018]], knock: 0.12, long: 1.1 },
  log: { rings: [[1, 1, 0.26], [2.02, 0.16, 0.1], [3.93, 0.17, 0.05], [9.2, 0.04, 0.014]], knock: 0.16, long: 1.5 },     // hollow: the coach talks on it
  stone: { rings: [[1, 1, 0.42], [2.76, 0.2, 0.12], [5.4, 0.06, 0.035]], knock: 0.05, long: 1.9 },
};

export class Music {
  constructor(sound) {
    this.S = sound;
    this.on = true;
    this.mood = () => 0;       // how near its end the game is, 0 to 1 (0 with no game on): set by the game
    this.heat = 0;             // and how warm the music is playing
    this.show = null;          // what is being played: its key, its part and bar, and what it is played through
    this.back = 0;             // when to start again, once it has stopped
    this.keyed = false;        // whether the coming game's key has been chosen already
    this.bars = new Map();     // its strings and its tuned bars, made once each
    this.past = [];            // the parts played so far, over all games
    this.sent = [];            // notes on their way that can still be called back
  }

  get ctx() { return this.S.ctx; }

  // Once there is sound to be had: the way out, with an echo off the gorge walls, and the first bar shortly.
  open() {
    const c = this.ctx;
    this.out = c.createGain(); this.out.gain.value = this.on ? LEVEL : 0; this.out.connect(this.S.master);
    this.room = c.createGain(); this.room.connect(this.out);
    this.far = c.createGain(); this.far.gain.value = 0.2;
    const wall = (time, pan) => {
      const d = c.createDelay(1), f = c.createBiquadFilter();
      d.delayTime.value = time; f.type = 'lowpass'; f.frequency.value = 1500; f.Q.value = 0.4;
      d.connect(f);
      if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; f.connect(p).connect(this.out); } else f.connect(this.out);
      return { d, f };
    };
    const near = wall(0.36, 0.6), across = wall(0.38, -0.6), on = c.createGain(), again = c.createGain();
    on.gain.value = 0.45; again.gain.value = 0.3;
    this.send = c.createGain(); this.send.gain.value = 1; this.send.connect(this.far);      // the game's tunes ring in the same gorge
    this.far.connect(near.d); near.f.connect(on).connect(across.d); across.f.connect(again).connect(near.d);
    this.back = c.currentTime + 2.4;
    this.warm = this.strings();
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => this.look());
    this.tick();
  }

  setOn(on) {
    if (on === this.on) return;
    this.on = on;
    if (!this.ctx) return;
    this.out.gain.setTargetAtTime(on ? LEVEL : 0, this.ctx.currentTime, on ? 0.2 : 0.35);
    if (on) this.back = Math.min(this.back, this.ctx.currentTime + 0.6); else this.rest(0.6);
  }

  // Nobody listens to a page put away: it goes quiet with it, and picks up once it is back.
  look() {
    if (document.hidden) this.rest(1); else this.back = Math.max(this.back, this.ctx.currentTime + 0.8);
  }

  away() { return typeof document !== 'undefined' && document.hidden; }

  tick() {
    clearTimeout(this.timer);
    const c = this.ctx;
    if (!c) return;
    const now = c.currentTime;
    if (this.on && !this.away()) {
      // whatever went before, it opens quietly
      if (!this.show && this.back < now + AHEAD / 2) { this.heat = Math.min(this.heat, 0.25, this.goal()); this.begin(Math.max(this.back, now + 0.12)); }
      if (this.show && this.show.next < now + 0.03) this.show.next = now + 0.1;      // the page was held up: pick it up from here
      while (this.show && this.show.next < now + AHEAD) this.writeBar();
      if (this.warm.length) this.warm.shift()();
    }
    this.sent = this.sent.filter(s => s.t > now);
    this.timer = setTimeout(() => this.tick(), TICK);
  }

  // A stretch of music, from `t` on, played through a way out of its own so that the next can take over from it.
  //   part, bars   what it opens with, and how much of it; `then` a part and bar to go on with after that
  //   from         when its first bar begins, if that is later than `t`
  //   beat         its beat, where that is set by something other than how warm the game is
  begin(t, { part = { ...BREATH, bars: 1 }, then = null, from = t, beat = 0, wait = false } = {}) {
    const c = this.ctx, out = c.createGain(), tone = c.createBiquadFilter(), into = {};
    tone.type = 'lowpass'; tone.Q.value = 0.3; tone.frequency.value = 2600 + 3400 * this.heat;
    tone.connect(out); out.connect(this.room); out.connect(this.far);
    for (const [by, v] of Object.entries(VOICES)) {
      into[by] = c.createGain(); into[by].gain.value = v.gain;
      if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = v.pan; into[by].connect(p).connect(tone); } else into[by].connect(tone);
    }
    this.show = { key: this.S.key, out, tone, into, since: t, next: from, part: null, then: part, after: then, bar: 0, beat, wait, grid: [], held: {} };
    return this.show;
  }

  // Hands over at `t`: what is ringing dies away under what comes next, and what hasn't been played yet isn't.
  turn(t, how, fade = 0.28) {
    this.leave(t, fade);
    return this.begin(t, how);
  }

  leave(t, fade) {
    const c = this.ctx, s = this.show, now = c.currentTime;
    this.show = null;
    if (!s) return;
    for (const x of this.sent) if (x.t > t - 0.02) { try { x.src.stop(now); x.src.disconnect(); } catch { /* it has been and gone */ } }
    this.sent = [];
    s.out.gain.setTargetAtTime(0, t, fade);
    setTimeout(() => s.out.disconnect(), (t - now + fade * 9) * 1000);
  }

  // The first moment from `t` on that falls on the beat (or on the half, or whatever `part` of it).
  onBeat(t, part = 1) {
    const s = this.show, g = s.grid.filter(x => x.t <= t).pop() || s.grid[0] || { t: s.next, beat: this.beat() }, step = g.beat * part;
    return g.t + Math.ceil((t - g.t) / step - 1e-6) * step;
  }
  beat() { return (this.show && this.show.beat) || 60 / paceOf(this.heat); }

  // The chord that leads home, brushed softly, for whoever is waiting on it.
  brush(t, name, v) {
    const s = this.show;
    CHORDS[name].in.forEach((n, i) => this.note(s, t + i * 0.045, n, 'pick', v));
  }

  // A new game is on its way: into its key, and wait there for its opening tune.
  ready() {
    if (!this.show || this.keyed) return;
    const t = this.onBeat(this.ctx.currentTime + 0.05, 0.5);
    this.S.newKey(true); this.keyed = true;
    this.heat = Math.min(this.heat, 0.3);
    this.turn(t, { part: WAIT, wait: true }, 0.35);
    this.brush(t, 'V', 0.6);
    this.tick();
  }

  // The game is won, and its closing tune comes in `secs` seconds: the chord that leads home from the next half
  // beat on, with a whole number of half beats left until then.
  lead(secs) {
    if (!this.show || this.show.wait) return;
    const now = this.ctx.currentTime, end = now + secs, half = this.beat() / 2;
    let t = this.onBeat(now + 0.05, 0.5);
    if (end - t < 0.6 * half) t = Math.max(now + 0.04, end - half);
    this.turn(t, { part: TURN, wait: true, beat: 2 * (end - t) / Math.max(1, Math.round((end - t) / half)) }, 0.22);
    this.brush(t, 'V7', 0.75 + 0.3 * this.heat);
    this.tick();
  }

  // One of the game's tunes wants to come in at `t`. Says when it should, and how much to stretch it so that it
  // sits on the beat; and the music goes on from there. `tune` is left out where the sounds are off, and then
  // the music plays its own way through the moment. Null: there is no music, so play it as it comes.
  cue(kind, t, tune = null) {
    if (!this.on || !this.out || this.away()) return null;
    const s = this.show, end = tune ? ending(tune) : { last: 0, home: true };
    if (kind === 'swap') {
      if (!s) return null;
      const next = this.onBeat(t, 0.5), at = next - t < 0.2 ? next : t, k = s.grid.findLastIndex(x => x.t <= at), bar = k < 0 ? BARS : s.grid[k].bar + 1;
      const now = this.beat();
      this.turn(at, { part: { ...BREATH, bars: 1 }, then: k >= 0 && s.grid[k].part.lead && bar < BARS ? { part: s.grid[k].part, bar } : null });
      this.tick();
      return { at, stretch: this.fit(end.last * tune.beat, now) };
    }
    if (kind === 'start') {
      this.keyed = false;
      // it waits for at least a beat of the chord before it; the music's first bar begins with it
      if (s && !s.wait) { this.turn(this.onBeat(t + 0.04, 0.5), { part: WAIT, wait: true }, 0.35); this.brush(this.show.since, 'V', 0.6); }
      const at = s ? this.onBeat(Math.max(t, this.show.since + 0.9 * this.beat())) : t;
      this.heat = Math.min(this.heat, 0.2);
      this.turn(at, {});
      this.tick();
      return { at, stretch: tune ? this.fit(end.last * tune.beat, this.beat()) : 1 };
    }
    // the end of a game, or of a training
    let at = t;
    if (s) {
      if (!s.wait) {                            // nothing led up to it, so that comes first
        const from = this.onBeat(t + 0.04, 0.5);
        this.turn(from, { part: TURN, wait: true, beat: this.beat() }, 0.22);
        this.brush(from, 'V7', 0.75 + 0.3 * this.heat);
        at = from + this.beat() / 2;
      } else { at = this.onBeat(t, 0.5); if (at - t > 0.25) at = t; }
    }
    this.heat = Math.min(this.heat, kind === 'lose' ? 0.4 : 0.55);
    const beat = 60 / paceOf(this.heat), stretch = tune ? this.fit(end.last * tune.beat, beat) : 1;
    const land = at + (tune ? end.last * tune.beat * stretch + (end.home ? 0 : beat) : 0);
    const next = this.turn(at, { part: { ...BREATH, bars: 2 }, from: land });
    if (land > at) this.note(next, at, CHORDS.I.bass[0], 'bass', 0.9);
    if (!tune) { CHORDS.I.in.forEach((n, i) => this.note(next, at + i * 0.045, n, 'pick', 0.9)); this.note(next, at + 0.2, 12, 'lead', 0.6); }
    this.tick();
    return { at, stretch };
  }

  // How much to stretch something `secs` long so that it ends on a quarter of a beat, or on a half if it is long.
  fit(secs, beat) {
    if (!secs) return 1;
    const step = secs > 1.4 * beat ? beat / 2 : beat / 4, to = Math.max(1, Math.round(secs / step)) * step;
    return Math.min(1.18, Math.max(0.85, to / secs));
  }

  goal() { let h = 0; try { h = Number(this.mood()) || 0; } catch { /* it stays quiet */ } return Math.min(1, Math.max(0, h)); }

  writeBar() {
    const s = this.show;
    if (!s.part || s.bar >= this.length(s.part)) {
      s.bar = 0;
      if (s.part && s.after) { s.part = s.after.part; s.bar = s.after.bar; s.after = null; }        // back to where it was
      else {
        if (s.part && s.wait) { s.wait = false; s.beat = 0; }      // nobody came: it goes on without them
        s.part = s.then || nextPart(this.past, this.heat);
        if (!s.wait) this.past = [...this.past, s.part.name].slice(-12);
      }
      s.then = null;
    }
    if (!s.wait) this.heat += Math.min(WARMER, Math.max(-CALMER, this.goal() - this.heat));
    const beat = s.beat || 60 / paceOf(this.heat), t0 = s.next, heat = this.heat;
    // the last bar leans into whatever comes after it, so that is settled now
    if (s.bar === this.length(s.part) - 1 && !s.after && !s.wait) s.then = nextPart(this.past, heat);
    const notes = arrange(s.part, s.bar, heat, s.after ? chordsOf(s.after.part)[s.after.bar] : s.then ? chordsOf(s.then)[0] : 'I');
    s.tone.frequency.setTargetAtTime(2600 + 3400 * heat, t0, 1);
    const hush = this.ticking > t0;                          // a clock's last seconds are knocked out on the same timber
    for (const { at, n, by, v } of notes) {
      if (hush && (by === 'knock' || by === 'clack')) continue;
      // a slight lilt, and a hand's unevenness
      const t = t0 + (at + (at % 1 === 0.5 ? 0.045 : 0)) * beat + Math.random() * 0.012, touch = v * (0.9 + Math.random() * 0.2);
      if (by === 'brush') n.forEach((m, i) => this.note(s, t + i * 0.02, m, by, touch));
      else this.note(s, t, n, by, touch);
    }
    s.grid = [...s.grid, { t: t0, beat, part: s.part, bar: s.bar }].slice(-4);
    s.next = t0 + BAR * beat; s.bar++;
  }

  length(part) { return part.bars || (part.lead ? BARS : chordsOf(part).length); }

  note(s, t, n, by, v) {
    const c = this.ctx, S = this.S, to = s.into[by];
    if (by === 'knock' || by === 'clack') {
      const wood = by === 'knock', parts = wood
        ? [S.tone(t, { freq: 250, to: 165, type: 'triangle', gain: 0.2 * v, decay: 0.08, dest: to }), S.hit(t, { freq: 1300, q: 2.5, gain: 0.13 * v, decay: 0.035, dest: to })]
        : [S.tone(t, { freq: 150, to: 92, gain: 0.24 * v, decay: 0.12, dest: to }), S.hit(t, { freq: 1700, q: 3.5, gain: 0.1 * v, decay: 0.03, dest: to })];
      for (const src of parts) this.sent.push({ t, src });
      return;
    }
    const src = c.createBufferSource(), g = c.createGain(), up = s.key / 12;
    if (BARS_OF[by]) { src.buffer = this.tuned(by, n); src.playbackRate.value = 2 ** up; }
    else { const at = 2 * Math.floor(n / 2), string = this.string(at, VOICES[by].bright); src.buffer = string.buf; src.playbackRate.value = string.tune * 2 ** (up + (n - at) / 12); }
    g.gain.value = v;
    src.connect(g).connect(to);
    // the melody and the bass are each one line: a note gives way when the next one is played
    if (by === 'lead' || by === 'bass') {
      const was = s.held[by];
      if (was) was.gain.setTargetAtTime(0, t, by === 'bass' ? 0.12 : 0.22);
      s.held[by] = g;
    }
    src.start(t);
    this.sent.push({ t, src });
  }

  // The music's strings ring on longer than the tunes', so a slow melody holds together. One for every other step
  // does: the note next to it is the same string pressed a step up. Half as many samples do as well, dark as
  // they are.
  string(n, bright) {
    const key = `${n}:${bright}`, kept = this.bars.get(key);
    if (kept) return kept;
    const c = this.ctx, SR = Math.round(c.sampleRate / 2), hz = 440 * 2 ** ((n + HOME) / 12), ring = Math.min(5.5, Math.max(3.4, 5.5 - (hz - 90) / 400));
    const { samples, tune } = pluckString(hz, bright, SR, { long: ring * 0.72, ring, soft: 1 }), buf = c.createBuffer(1, samples.length, SR);
    buf.getChannelData(0).set(samples);
    const string = { buf, tune };
    this.bars.set(key, string);
    return string;
  }

  // A bar of timber or stone, struck with a soft mallet.
  tuned(of, n) {
    const key = `${of}${n}`, kept = this.bars.get(key);
    if (kept) return kept;
    const c = this.ctx, SR = c.sampleRate, hz = 440 * 2 ** ((n + HOME) / 12), { rings, knock, long } = BARS_OF[of], len = Math.floor(SR * long);
    const buf = c.createBuffer(1, len, SR), d = buf.getChannelData(0), out = SR * 0.2;
    // low bars ring longer than high ones; and each part of the ring is drawn only as long as it is heard
    const slow = Math.min(1.5, Math.max(0.7, (440 / hz) ** 0.4));
    for (const [times, loud, fade] of rings) {
      if (hz * times > SR * 0.4) continue;
      const w = 2 * Math.PI * hz * times / SR, k = Math.exp(-1 / (fade * slow * SR)), m = Math.min(len, Math.ceil(fade * slow * SR * 7));
      let a = loud;
      for (let i = 0; i < m; i++) { d[i] += a * Math.sin(w * i); a *= k; }
    }
    let soft = 0;
    for (let i = 0; i < SR * 0.012; i++) { soft += 0.25 * (Math.random() * 2 - 1 - soft); d[i] += knock * soft * Math.exp(-i / (SR * 0.003)); }
    for (let i = 0; i < len; i++) d[i] *= Math.min(1, i / (SR * 0.0025), (len - i) / out);
    this.bars.set(key, buf);
    return buf;
  }

  // Everything the score is played on, to be made ready one at a time before it is wanted.
  strings() {
    const all = [];
    for (let n = -24; n <= 6; n += 2) all.push(() => this.string(n, 0.35));
    for (let n = -6; n <= 16; n += 2) all.push(() => this.string(n, 0.45));
    for (const name of Object.keys(CHORDS)) for (const n of CHORDS[name].in) all.push(() => this.tuned('wood', n), () => this.tuned('stone', n));
    all.push(() => this.tuned('log', -12));
    return all;
  }

  // Stops, for `gap` seconds at least: it is switched off, or the page has been put away.
  rest(gap, fade = 0.35) {
    if (!this.ctx) return;
    this.back = Math.max(this.back, this.ctx.currentTime + gap);
    this.keyed = false;
    this.leave(this.ctx.currentTime + 0.02, fade);
  }

  // Makes room for something played over it for `long` seconds, going down to `to` of its level.
  room4(t, long, to = 0.4) {
    if (!this.room) return;
    const g = this.room.gain;
    g.cancelScheduledValues(t); g.setTargetAtTime(to, t, 0.07); g.setTargetAtTime(1, t + long, 0.5);
  }
}
