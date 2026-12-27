// Plays the score (score.js) under the game, on the game's own strings and on bars of timber and stone tuned to
// go with them. It is written out a bar at a time, about a second ahead of the clock, so it can follow the game
// from bar to bar: `mood` says how near the end the game is, and the music leans towards that a little with
// each bar, never all at once.
//
// It never simply stops. When the last piece goes down it turns, on its next beat, to the chord that wants to
// go home, and the run up the winning chain and the tune after it take it there, in the same key. For a new
// game it fades out under the clearing of the board, and comes back in the new game's key after its opening
// tune. When something else is played over it, it makes room for a moment.

import { pluckString } from './strings.js';
import { arrange, chordsOf, lift, nextPart, paceOf, BAR, BARS, BREATH, CHORDS } from './score.js';

const HOME = 2;                // the tunes' home note, in steps from A4 (audio.js)
const LEVEL = 0.62;            // how loud the music is, under everything else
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

  tick() {
    clearTimeout(this.timer);
    const c = this.ctx;
    if (!c) return;
    const now = c.currentTime, away = typeof document !== 'undefined' && document.hidden;
    if (this.on && !away) {
      if (!this.show && this.back < now + AHEAD / 2) this.begin(Math.max(this.back, now + 0.12));
      if (this.show && this.show.next < now + 0.03) this.show.next = now + 0.1;      // the page was held up: pick it up from here
      while (this.show && this.show.next < now + AHEAD) this.writeBar();
      if (this.warm.length) this.warm.shift()();
    }
    this.sent = this.sent.filter(s => s.t > now);
    this.timer = setTimeout(() => this.tick(), TICK);
  }

  begin(t) {
    const c = this.ctx, out = c.createGain(), tone = c.createBiquadFilter(), into = {};
    tone.type = 'lowpass'; tone.Q.value = 0.3; tone.frequency.value = 2600;
    tone.connect(out); out.connect(this.room); out.connect(this.far);
    for (const [by, v] of Object.entries(VOICES)) {
      into[by] = c.createGain(); into[by].gain.value = v.gain;
      if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = v.pan; into[by].connect(p).connect(tone); } else into[by].connect(tone);
    }
    this.heat = Math.min(this.heat, 0.25, this.goal());      // whatever went before, it opens quietly
    this.show = { key: this.S.key, out, tone, into, next: t, part: null, then: { ...BREATH, bars: 1 }, bar: 0, grid: [], held: {} };
  }

  goal() { let h = 0; try { h = Number(this.mood()) || 0; } catch { /* it stays quiet */ } return Math.min(1, Math.max(0, h)); }

  writeBar() {
    const s = this.show;
    if (!s.part || s.bar >= (s.part.bars || BARS)) {
      s.part = s.then || nextPart(this.past, this.heat);
      s.then = null; s.bar = 0;
      this.past = [...this.past, s.part.name].slice(-12);
    }
    const goal = this.goal();
    this.heat += Math.min(WARMER, Math.max(-CALMER, goal - this.heat));
    const beat = 60 / paceOf(this.heat), t0 = s.next, heat = this.heat;
    // the last bar leans into whatever comes after it, so that is settled now
    if (s.bar === (s.part.bars || BARS) - 1) s.then = nextPart(this.past, heat);
    const notes = arrange(s.part, s.bar, heat, s.then ? chordsOf(s.then)[0] : 'I');
    s.tone.frequency.setTargetAtTime(2600 + 3400 * heat, t0, 1);
    const hush = this.ticking > t0;                          // a clock's last seconds are knocked out on the same timber
    for (const { at, n, by, v } of notes) {
      if (hush && (by === 'knock' || by === 'clack')) continue;
      // a slight lilt, and a hand's unevenness
      const t = t0 + (at + (at % 1 === 0.5 ? 0.045 : 0)) * beat + Math.random() * 0.012, touch = v * (0.9 + Math.random() * 0.2);
      if (by === 'brush') n.forEach((m, i) => this.note(s, t + i * 0.02, m, by, touch));
      else this.note(s, t, n, by, touch);
    }
    s.grid = [...s.grid, { t: t0, beat }].slice(-3);
    s.next = t0 + BAR * beat; s.bar++;
  }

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
    return all;
  }

  // Stops for `gap` seconds. 'soft' fades out over a moment. 'turn' plays the chord that leads home on the next
  // beat and lets it ring until the run up the winning chain begins (see home); `land` is when that should be.
  rest(gap, how = 'soft', { fade = 0.35, land = 0.95 } = {}) {
    const c = this.ctx, s = this.show;
    if (!c) return;
    const now = c.currentTime;
    this.back = Math.max(this.back, now + gap);
    if (!s) return;
    this.show = null;
    for (const x of this.sent) if (x.t > now + 0.03) { try { x.src.stop(now); x.src.disconnect(); } catch { /* it has been and gone */ } }
    this.sent = [];
    let gone = now + 0.02;
    if (how === 'turn') {
      const g = s.grid.filter(x => x.t <= now + 0.1).pop() || { t: now, beat: 0.5 }, half = g.beat / 2;
      const on = g.t + Math.ceil((now + 0.09 - g.t) / half) * half, t = on > now + land - 0.3 ? now + 0.06 : on, v = 0.75 + 0.35 * this.heat;
      this.note(s, t, CHORDS.V.bass[0], 'bass', v);
      [...CHORDS.V.in.slice(0, 3), 5].forEach((n, i) => this.note(s, t + i * 0.035, n, 'pick', v * 1.1));
      if (lift(this.heat, 0.4) > 0.3) this.note(s, t, 7, 'stone', v * 0.6);
      this.sent = [];
      gone = t + 3; fade = 0.3;
      this.tail = s.out;
      if (!this.S.enabled) {                                 // with no winning tune to follow, it goes home by itself
        const end = t + 3 * half;
        this.note(s, end, CHORDS.I.bass[0], 'bass', v);
        CHORDS.I.in.forEach((n, i) => this.note(s, end + i * 0.045, n, 'pick', v));
        this.note(s, end + 0.2, 12, 'lead', v * 0.6);
        gone = end + 2;
      }
    }
    s.out.gain.setTargetAtTime(0, gone, fade);
    setTimeout(() => s.out.disconnect(), (gone - now + fade * 8) * 1000);
  }

  // The run up the winning chain has begun: the chord before it has been answered, and gives way.
  home(t) {
    if (!this.tail) return;
    this.tail.gain.cancelScheduledValues(t); this.tail.gain.setTargetAtTime(0, t + 0.12, 0.3);
    this.tail = null;
  }

  // Not before this moment (a tune is playing on its own).
  after(t) { this.back = Math.max(this.back, t); }

  // Makes room for something played over it for `long` seconds.
  room4(t, long) {
    if (!this.room) return;
    const g = this.room.gain;
    g.cancelScheduledValues(t); g.setTargetAtTime(0.4, t, 0.07); g.setTargetAtTime(1, t + long, 0.5);
  }
}
