// Every sound in FarBank is synthesised with Web Audio: knocks and thuds for the pieces, plucked
// strings for the music, and for ambience a soft running stream, birds, crickets and a crackling fire.
// The tunes themselves are in tunes.js.

import { KEYS, RUNS, runNote, read, beats, pickTune, loadHeard, saveHeard, assemblyPace } from './tunes.js';

const A4 = 440;
const noteHz = semis => A4 * Math.pow(2, semis / 12);
// Major pentatonic on D, a folk-ish scale for the lanterns' glints.
const PENTA = [-7, -5, -3, 0, 2, 5, 7, 9, 12, 14, 17, 19, 21, 24];
// The tunes' home note, in steps from A4, before a game's own key is added.
const HOME = 2;
// How each kind of tune is played: the level and brightness of its strings.
const PLAYED = {
  start: { lead: 0.2, bright: 0.6, low: 0.13, strum: 0.13, pad: 0 },
  swap: { lead: 0.2, bright: 0.7, low: 0.15, strum: 0.13, pad: 0 },
  wood: { lead: 0.3, bright: 0.7, low: 0.2, strum: 0.16, pad: 0.03 },
  stone: { lead: 0.3, bright: 0.7, low: 0.22, strum: 0.16, pad: 0.03 },
  lose: { lead: 0.22, bright: 0.4, low: 0.15, strum: 0.12, pad: 0.02 },
};
const FEW = 72;    // how many strings are kept ready at once

// How loud the stream sits under the other sounds.
const STREAM_LEVEL = 0.5;

// A smooth random swing between -1 and 1 that turns `per` times a second, read at ever-later times.
function swing(per) {
  let a = Math.random() * 2 - 1, b = Math.random() * 2 - 1, seg = 0;
  return t => {
    const x = t * per;
    while (x >= seg + 1) { seg++; a = b; b = Math.random() * 2 - 1; }
    return a + (b - a) * (1 - Math.cos(Math.PI * (x - seg))) / 2;
  };
}

// The stream's three voices: a low body, the main hush of moving water and a little brightness on
// top. Each is noise through a gentle band-pass, breathing slowly in level (`slow` times a second,
// by `depth`) and, for the upper two, with a faint quick shimmer that keeps it sounding like water
// rather than wind.
const VOICES = [
  { hz: 230, q: 0.7, gain: 1.0, slow: 0.13, depth: 0.3, quick: 0, shimmer: 0 },
  { hz: 520, q: 0.8, gain: 0.9, slow: 0.21, depth: 0.35, quick: 13, shimmer: 0.08 },
  { hz: 1200, q: 0.9, gain: 0.25, slow: 0.29, depth: 0.45, quick: 17, shimmer: 0.14 },
];

// A running stream heard from up on the cliffs: a soft hush of water that slowly swells and settles,
// with no hiss on top, no rumble underneath and nothing in it that stands out. It is drawn a stretch at
// a time as it is needed, so it never comes round the same way twice, and each side has its own water
// with a little in common, so it sits wide and quietly around the scene.
class Stream {
  constructor(SR) {
    this.SR = SR;
    this.t = 0;                                  // seconds drawn so far
    this.L = new Float32Array(0); this.R = new Float32Array(0);
    this.flow = swing(0.06);                     // the whole stream rising and falling
    this.k = 1 - Math.exp(-2 * Math.PI * 1800 / SR);   // softens whatever is left above the top voice
    this.top = [0, 0];
    this.voices = VOICES.map(v => {
      const w = 2 * Math.PI * v.hz / SR, al = Math.sin(w) / (2 * v.q), a0 = 1 + al;
      return {
        ...v, b0: al / a0, a1: -2 * Math.cos(w) / a0, a2: (1 - al) / a0,
        st: [0, 0, 0, 0, 0, 0, 0, 0],            // x1 x2 y1 y2 for each side
        breathe: [swing(v.slow), swing(v.slow)], flick: v.quick ? [swing(v.quick), swing(v.quick)] : null,
      };
    });
  }

  // The next n samples of stream as [left, right]: views that hold until the next call.
  draw(n) {
    if (this.L.length < n) { this.L = new Float32Array(n); this.R = new Float32Array(n); }
    const { L, R, SR, voices, k, top } = this, t0 = this.t, Rn = Math.random, B = 32;
    L.fill(0, 0, n); R.fill(0, 0, n);
    const gl = new Float64Array(voices.length), gr = new Float64Array(voices.length);
    for (let i = 0; i < n; i += B) {
      // the levels move slowly, so working them out every 32 samples is plenty
      const t = t0 + i / SR, flow = 0.09 * (1 + 0.18 * this.flow(t));
      voices.forEach((v, j) => {
        gl[j] = flow * v.gain * (1 + v.depth * v.breathe[0](t)) * (v.flick ? 1 + v.shimmer * v.flick[0](t) : 1);
        gr[j] = flow * v.gain * (1 + v.depth * v.breathe[1](t)) * (v.flick ? 1 + v.shimmer * v.flick[1](t) : 1);
      });
      const end = Math.min(n, i + B);
      for (let m = i; m < end; m++) {
        // each side's own water, with a little shared between them
        const c = Rn() * 2 - 1, xl = (Rn() * 2 - 1) * 0.8 + c * 0.6, xr = (Rn() * 2 - 1) * 0.8 + c * 0.6;
        let l = 0, r = 0;
        for (let j = 0; j < voices.length; j++) {
          const v = voices[j], s = v.st;
          const yl = v.b0 * (xl - s[1]) - v.a1 * s[2] - v.a2 * s[3];
          s[1] = s[0]; s[0] = xl; s[3] = s[2]; s[2] = yl;
          const yr = v.b0 * (xr - s[5]) - v.a1 * s[6] - v.a2 * s[7];
          s[5] = s[4]; s[4] = xr; s[7] = s[6]; s[6] = yr;
          l += yl * gl[j]; r += yr * gr[j];
        }
        top[0] += k * (l - top[0]); top[1] += k * (r - top[1]);
        L[m] = top[0]; R[m] = top[1];
      }
    }
    this.t = t0 + n / SR;
    return [L.subarray(0, n), R.subarray(0, n)];
  }
}

export class Sound {
  constructor() {
    this.ctx = null;
    this.volume = 0.8;
    this.ambienceOn = true;
    this.enabled = true;
    this.buffers = new Map();
    this.lastPlay = new Map();
    this.night = 0;
    this.heard = loadHeard();
    this.newKey();
  }

  // Each game has its own key and its own way of running up the winning chain.
  newKey() {
    const others = KEYS.filter(k => k !== this.key);
    this.key = others[Math.floor(Math.random() * others.length)];
    this.run = Math.floor(Math.random() * RUNS.length);
  }

  // Must be called from a user gesture (browsers keep audio muted until then).
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { this.ctx = new AC(); } catch { this.ctx = null; return; }
    const c = this.ctx;
    this.master = c.createGain();
    this.master.gain.value = this.enabled ? this.volume : 0;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    this.master.connect(comp).connect(c.destination);
    this.sfx = c.createGain(); this.sfx.gain.value = 0.9; this.sfx.connect(this.master);
    this.amb = c.createGain(); this.amb.gain.value = this.ambienceOn ? 0.5 : 0; this.amb.connect(this.master);
    this.noise = this.makeNoise(2);
    this.startAmbience();
  }

  setVolume(v) { this.volume = v; if (this.master) this.master.gain.setTargetAtTime(this.enabled ? v : 0, this.ctx.currentTime, 0.05); }
  setEnabled(on) { this.enabled = on; this.setVolume(this.volume); this.wake(); }
  setAmbience(on) { this.ambienceOn = on; if (this.amb) this.amb.gain.setTargetAtTime(on ? 0.5 : 0, this.ctx.currentTime, 0.3); this.wake(); }
  // Picks the stream straight back up when sound or ambience is turned on again.
  wake() { if (this.ctx && this.ambienceOn && this.enabled) this.feedWater(this.ctx.currentTime); }
  setNight(k) { this.night = k; }   // crickets come out after dusk (see startAmbience)

  makeNoise(seconds) {
    const c = this.ctx, len = Math.floor(c.sampleRate * seconds);
    const buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  // A burst of filtered noise.
  hit(t, { type = 'bandpass', freq = 1000, q = 1, gain = 0.5, attack = 0.002, decay = 0.08, dest = this.sfx } = {}) {
    const c = this.ctx, src = c.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0008, t + attack + decay);
    src.connect(f).connect(g).connect(dest);
    src.start(t, Math.random() * 1.5);
    src.stop(t + attack + decay + 0.05);
  }

  // A pitched blip with a fast decay (the body of knocks and thuds).
  tone(t, { freq = 200, to = null, type = 'sine', gain = 0.4, attack = 0.003, decay = 0.15, dest = this.sfx } = {}) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + attack + decay);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0008, t + attack + decay);
    o.connect(g).connect(dest);
    o.start(t); o.stop(t + attack + decay + 0.05);
  }

  // Karplus–Strong plucked string, cached per pitch.
  pluckBuffer(hz, bright = 0.5) {
    const key = `${Math.round(hz * 10)}:${bright}`, kept = this.buffers.get(key);
    if (kept) { this.buffers.delete(key); this.buffers.set(key, kept); return kept; }   // the newest used go last
    const c = this.ctx, sr = c.sampleRate, len = Math.floor(sr * (hz < 260 ? 2.2 : 1.6)), out = Math.floor(sr * 0.5);
    const buf = c.createBuffer(1, len, sr), d = buf.getChannelData(0);
    const blend = 0.5 * (1 - bright * 0.6);     // less averaging → brighter, longer ring
    // the ring holds a whole number of samples, so the string sounds a shade off: `tune` puts it right
    const period = Math.max(2, Math.round(sr / hz + blend));
    const ring = new Float32Array(period);
    // excite with noise, softened a little for darker tones
    let lp = 0;
    const soft = 0.35 + bright * 0.6;
    for (let i = 0; i < period; i++) { lp += (Math.random() * 2 - 1 - lp) * soft; ring[i] = lp; }
    // the same strength for every string, however the noise fell
    const mean = ring.reduce((sum, v) => sum + v, 0) / period, rms = Math.sqrt(ring.reduce((sum, v) => sum + (v - mean) ** 2, 0) / period);
    const even = Math.sqrt(soft / (2 - soft) / 3) / (rms || 1);
    for (let i = 0; i < period; i++) ring[i] = (ring[i] - mean) * even;
    const damp = 0.9965;
    let idx = 0;
    for (let i = 0; i < len; i++) {
      const a = ring[idx], b = ring[(idx + 1) % period];
      d[i] = a * Math.min(1, i / 30, (len - i) / out);      // it dies away to nothing, never cut short
      ring[idx] = damp * (a * (1 - blend) + b * blend);
      idx = (idx + 1) % period;
    }
    const string = { buf, tune: hz * (period - blend) / sr };
    this.buffers.set(key, string);
    if (this.buffers.size > FEW) this.buffers.delete(this.buffers.keys().next().value);
    return string;
  }

  // One plucked note; `key` moves it by that many steps without needing a string of its own.
  pluck(t, semis, { gain = 0.35, bright = 0.55, pan = 0, key = 0 } = {}) {
    const c = this.ctx, src = c.createBufferSource(), string = this.pluckBuffer(noteHz(semis), bright);
    src.buffer = string.buf;
    src.playbackRate.value = string.tune * Math.pow(2, key / 12);
    const g = c.createGain(); g.gain.value = gain;
    let node = src.connect(g);
    if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; node = node.connect(p); }
    node.connect(this.sfx);
    src.start(t);
  }

  // A chord held softly for `dur` seconds, as on a small squeezebox.
  reed(t, notes, dur, gain) {
    const c = this.ctx, f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'lowpass'; f.frequency.value = 1000; f.Q.value = 0.5;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + Math.min(0.14, dur * 0.5));
    g.gain.setValueAtTime(gain, t + dur);
    g.gain.setTargetAtTime(0, t + dur, 0.12);
    f.connect(g).connect(this.sfx);
    for (const n of notes) for (const cents of [-4, 4]) {
      const o = c.createOscillator();
      o.type = 'triangle'; o.frequency.value = noteHz(n); o.detune.value = cents;
      o.connect(f); o.start(t); o.stop(t + dur + 0.9);
    }
  }

  // Play a tune from the songbook (tunes.js) in this game's key. No two playings are quite alike: the
  // pace shifts a little and each note lands a hair early, late, softer or louder, as from a hand.
  tune(kind, t, tn = null) {
    if (!tn) {
      tn = pickTune(kind, this.heard[kind]);
      this.heard[kind] = [...this.heard[kind], tn.name].slice(-12);
      saveHeard(this.heard);
    }
    const as = PLAYED[kind], vol = tn.level || 1, key = this.key, beat = tn.beat * (0.96 + Math.random() * 0.08);
    const when = at => at * beat + (at ? Math.random() * 0.012 : 0), touch = () => vol * (0.92 + Math.random() * 0.16);
    const lead = read(tn.lead), low = read(tn.low), span = part => Math.max(1, part.length - 1);
    const side = k => (tn.cross ? -0.6 + 1.2 * k : -0.2);
    const notes = [], note = (after, n, how) => notes.push([after, n + HOME, { key, ...how }]);
    lead.forEach((e, i) => {
      const s = when(e.at), pan = side(i / span(lead));
      for (const n of e.notes) {
        note(s, n, { gain: as.lead * touch(), bright: as.bright, pan });
        if (tn.double) note(s + 0.01, n - 12, { gain: as.lead * 0.47 * touch(), bright: 0.4, pan: -pan });
      }
    });
    low.forEach((e, i) => {
      for (const n of e.notes) note(when(e.at), n, { gain: as.low * touch(), bright: 0.4, pan: tn.cross ? -side(i / span(low)) : 0.25 });
    });
    for (const e of read(tn.strum)) {
      const s = when(e.at), up = Math.random() < 0.25;     // brushed down the strings, now and then up them
      e.notes.forEach((n, i) => note(s + (up ? e.notes.length - 1 - i : i) * 0.025, n, { gain: as.strum * touch(), bright: 0.6 }));
    }
    if (tn.echo && lead.length) {                          // the gorge answers
      const e = lead[lead.length - 1];
      [[0.36, 0.3, 0.6], [0.74, 0.13, -0.6]].forEach(([d, k, pan]) => note(e.at * beat + d, e.notes[0], { gain: as.lead * k * vol, bright: 0.4, pan }));
    }
    // Every string is made before the first note is timed: made on the way, they could hold up the
    // opening notes on a slow device.
    for (const [, n, how] of notes) this.pluckBuffer(noteHz(n), how.bright);
    t = Math.max(t, this.ctx.currentTime + 0.01);
    for (const [after, n, how] of notes) this.pluck(t + after, n, how);
    const held = read(tn.pad);
    held.forEach((e, i) => this.reed(t + e.at * beat, e.notes.map(n => n + HOME + key), held[i + 1] ? (held[i + 1].at - e.at) * beat : 0.55, as.pad * vol));
    for (const at of beats(tn.wood)) this.tap(t + when(at), 'wood', vol);
    for (const at of beats(tn.stone)) this.tap(t + when(at), 'stone', vol);
  }

  // One light knock of an assembly: timber from the left, stone from the right, its pitch set by `up`.
  tapAt(t, wood, up, vol) {
    let out = this.sfx;
    if (this.ctx.createStereoPanner) { out = this.ctx.createStereoPanner(); out.pan.value = wood ? -0.3 : 0.3; out.connect(this.sfx); }
    this.tone(t, wood ? { freq: 225 * up, to: 150 * up, type: 'triangle', gain: 0.13 * vol, decay: 0.07, dest: out } : { freq: 142 * up, to: 90 * up, gain: 0.16 * vol, decay: 0.1, dest: out });
    this.hit(t, { freq: (wood ? 1250 : 1700) * up, q: 3, gain: 0.09 * vol, decay: 0.035, dest: out });
  }

  // A soft knock in time with a tune: a mallet on timber (from the Woodsman's side) or on stone.
  tap(t, on, vol = 1) {
    let out = this.sfx;
    if (this.ctx.createStereoPanner) { out = this.ctx.createStereoPanner(); out.pan.value = on === 'wood' ? -0.35 : 0.35; out.connect(this.sfx); }
    if (on === 'wood') {
      this.tone(t, { freq: 250, to: 165, type: 'triangle', gain: 0.2 * vol, decay: 0.08, dest: out });
      this.hit(t, { freq: 1300, q: 2.5, gain: 0.16 * vol, decay: 0.04, dest: out });
    } else {
      this.tone(t, { freq: 150, to: 92, gain: 0.24 * vol, decay: 0.13, dest: out });
      this.hit(t, { freq: 1750, q: 3.5, gain: 0.14 * vol, decay: 0.04, dest: out });
    }
  }

  play(name, opts = {}) {
    if (!this.ctx || !this.enabled) return;
    const c = this.ctx, t = c.currentTime + (opts.delay || 0);
    // Don't stack identical sounds in the same instant.
    const lp = this.lastPlay.get(name) || 0;
    if (c.currentTime - lp < 0.025 && !opts.force) return;
    this.lastPlay.set(name, c.currentTime);
    switch (name) {
      case 'plank': {   // a plank dropping onto timber: woody knock
        const k = opts.index || 0, pitch = 1 + k * 0.06 + Math.random() * 0.05;
        this.tone(t, { freq: 230 * pitch, to: 140 * pitch, type: 'triangle', gain: 0.32, decay: 0.09 });
        this.hit(t, { freq: 1500 * pitch, q: 2.5, gain: 0.35, decay: 0.045 });
        this.hit(t, { freq: 420, q: 1.2, gain: 0.2, decay: 0.07 });
        break;
      }
      case 'stone-heavy':
        this.tone(t, { freq: 110, to: 52, gain: 0.55, decay: 0.28 });
        this.hit(t, { type: 'lowpass', freq: 520, q: 0.7, gain: 0.45, decay: 0.22 });
        this.hit(t, { freq: 2600, q: 3, gain: 0.18, decay: 0.03 });
        break;
      case 'stone':
        this.tone(t, { freq: 190, to: 120, gain: 0.32, decay: 0.12 });
        this.hit(t, { freq: 1900, q: 4, gain: 0.3, decay: 0.05 });
        break;
      case 'stone-light':
        this.tone(t, { freq: 320, to: 240, gain: 0.2, decay: 0.08 });
        this.hit(t, { freq: 3200, q: 5, gain: 0.25, decay: 0.04 });
        break;
      case 'creak': {
        const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
        o.type = 'sawtooth'; o.frequency.value = 95 + Math.random() * 30;
        lfo.frequency.value = 23; lg.gain.value = 14; lfo.connect(lg).connect(o.frequency);
        f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 6;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.07, t + 0.04); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        o.connect(f).connect(g).connect(this.sfx);
        o.start(t); lfo.start(t); o.stop(t + 0.25); lfo.stop(t + 0.25);
        break;
      }
      case 'grind':
        this.hit(t, { type: 'lowpass', freq: 300, q: 0.8, gain: 0.25, attack: 0.05, decay: 0.3 });
        this.hit(t + 0.05, { freq: 900, q: 1.5, gain: 0.06, attack: 0.04, decay: 0.2 });
        break;
      case 'infill-wood':   // boards laid across a fused platform: three quick soft knocks
        for (let k = 0; k < 3; k++) {
          const p = 1.1 + k * 0.08 + Math.random() * 0.04;
          this.tone(t + k * 0.055, { freq: 260 * p, to: 170 * p, type: 'triangle', gain: 0.12, decay: 0.06 });
          this.hit(t + k * 0.055, { freq: 1700 * p, q: 3, gain: 0.12, decay: 0.03 });
        }
        break;
      case 'infill-stone':  // a rampart settling: a low grind and a dull knock
        this.hit(t, { type: 'lowpass', freq: 380, q: 0.8, gain: 0.2, attack: 0.04, decay: 0.22 });
        this.tone(t + 0.12, { freq: 130, to: 80, gain: 0.22, decay: 0.16 });
        break;
      case 'ignite': {      // lanterns catching along a chain: soft rising glints
        const count = Math.max(1, Math.min(6, opts.count || 1));
        for (let k = 0; k < count; k++) {
          const s = t + k * 0.07;
          this.hit(s, { type: 'highpass', freq: 2500, q: 0.6, gain: 0.05, attack: 0.005, decay: 0.06 });
          this.tone(s + 0.01, { freq: 1200 * Math.pow(2, (PENTA[Math.min(PENTA.length - 1, 4 + k)]) / 12), type: 'sine', gain: 0.035, decay: 0.18 });
        }
        break;
      }
      case 'crane-up': {    // a little crane going up: a ratchet of soft wooden clicks, then a creak
        for (let k = 0; k < 4; k++) this.hit(t + k * 0.06, { freq: 1400 + k * 120, q: 4, gain: 0.07, decay: 0.025 });
        this.tone(t + 0.26, { freq: 180, to: 150, type: 'triangle', gain: 0.06, decay: 0.12 });
        break;
      }
      case 'hoist-up': {    // shear legs raised: a rope creak and a chink of iron
        this.hit(t, { freq: 700, q: 3, gain: 0.05, attack: 0.03, decay: 0.12 });
        this.tone(t + 0.22, { freq: 1900, to: 1800, type: 'sine', gain: 0.035, decay: 0.15 });
        this.hit(t + 0.22, { freq: 3800, q: 6, gain: 0.05, decay: 0.03 });
        break;
      }
      case 'lift':
        this.hit(t, { freq: 700, q: 0.8, gain: 0.12, attack: 0.08, decay: 0.2 });
        this.tone(t, { freq: 300, to: 520, type: 'triangle', gain: 0.06, attack: 0.02, decay: 0.2 });
        break;
      case 'swap':
        this.hit(t, { type: 'highpass', freq: 1200, q: 0.7, gain: 0.15, attack: 0.15, decay: 0.35 });
        this.tune('swap', t + 0.05);
        break;
      case 'clear': {   // the old game swept off the board: a soft brush, and a few pieces tumbling
        const span = opts.span || 0.4, k = Math.min(7, opts.count || 4);
        this.hit(t, { freq: 850 + Math.random() * 250, q: 0.6, gain: 0.13, attack: span * 0.5, decay: 0.3 });
        for (let i = 0; i < k; i++) this.tap(t + 0.03 + (i + Math.random() * 0.7) / k * span, Math.random() < 0.5 ? 'wood' : 'stone', 0.3 + Math.random() * 0.25);
        break;
      }
      case 'assemble': {   // a whole game going up at speed: a patter of knocks, gathering pace and climbing
        const span = opts.span || 1, all = opts.pieces || [], k = Math.min(18, all.length);
        for (let i = 0; i < k; i++) {
          const wood = all[Math.floor(i / k * all.length)][1] === 1, up = 1 + 0.45 * i / k + Math.random() * 0.06, v = 0.75 + 0.25 * i / k;
          this.tapAt(t + 0.1 + span * assemblyPace(i / k), wood, up, v);
        }
        this.tone(t + span + 0.42, { freq: 104, to: 60, gain: 0.2, decay: 0.22 });      // and it all settles
        this.hit(t + span + 0.42, { type: 'lowpass', freq: 480, q: 0.7, gain: 0.13, decay: 0.18 });
        break;
      }
      case 'hover':
        this.tone(t, { freq: 1400 + Math.random() * 100, type: 'sine', gain: 0.025, decay: 0.03 });
        break;
      case 'peg':     // a peg slotted home on one of the menu's rails, a little higher the further along
        this.tone(t, { freq: 430 * 1.122 ** (opts.k || 0), to: 330 * 1.122 ** (opts.k || 0), type: 'triangle', gain: 0.1, decay: 0.05 });
        this.hit(t, { freq: 1700, q: 2.5, gain: 0.05, decay: 0.02 });
        break;
      case 'let-down':  // the menu let down on its ropes: they run out, then catch it with a soft knock
        this.hit(t, { freq: 620, q: 0.7, gain: 0.05, attack: 0.22, decay: 0.1 });
        this.tone(t + 0.34, { freq: 150, to: 84, gain: 0.085, decay: 0.15 });
        this.hit(t + 0.34, { freq: 480, q: 1.2, gain: 0.06, decay: 0.07 });
        this.hit(t + 0.43, { freq: 760, q: 5, gain: 0.05, attack: 0.03, decay: 0.09 });
        break;
      case 'haul-up':   // and hauled up again: a few soft clicks of the pulley, quickening
        [0, 0.09, 0.165, 0.23, 0.285].forEach((at, k) => this.hit(t + 0.04 + at, { freq: 1150 + k * 110, q: 4, gain: 0.085, decay: 0.025 }));
        this.hit(t + 0.05, { freq: 560, q: 0.7, gain: 0.07, attack: 0.2, decay: 0.14 });
        break;
      case 'click':
        this.tone(t, { freq: 620, to: 420, type: 'triangle', gain: 0.12, decay: 0.05 });
        this.hit(t, { freq: 2400, q: 3, gain: 0.06, decay: 0.02 });
        break;
      case 'deny':
        this.tone(t, { freq: 180, to: 140, type: 'square', gain: 0.05, decay: 0.12 });
        break;
      case 'turn':   // your move: two soft woodblock taps
        this.tone(t, { freq: 760, to: 700, type: 'triangle', gain: 0.1, decay: 0.06 });
        this.tone(t + 0.11, { freq: 1010, to: 950, type: 'triangle', gain: 0.08, decay: 0.06 });
        break;
      case 'hint':
        [7, 12, 16].forEach((s, i) => this.pluck(t + i * 0.06, s, { gain: 0.16, bright: 0.8 }));
        break;
      case 'tick':
        this.tone(t, { freq: 1800, type: 'square', gain: 0.03, decay: 0.02 });
        break;
      case 'chime': {   // one step of the run up the winning chain; lower and softer when it isn't yours
        const n = runNote(this.run, opts.k || 0, opts.len || 1) + HOME;
        this.pluck(t, n - (opts.low ? 12 : 0), { gain: opts.low ? 0.22 : 0.28, bright: opts.low ? 0.4 : 0.65, pan: (opts.pan || 0) * 0.6, key: this.key });
        break;
      }
      case 'fanfare':     // a little frontier flourish for the bridge or the wall
        this.tune(opts.winner === 2 ? 'stone' : 'wood', t);
        break;
      case 'crest': {   // a crest sparkling onto your card: a quick, soft twinkle over a low note
        const pan = opts.pan || 0;
        if (opts.soft) {   // a win noted behind the crest: just two quiet notes
          [[7, 0], [12, 0.09]].forEach(([s, d]) => this.pluck(t + d, s + HOME, { gain: 0.09, bright: 0.45, pan, key: this.key }));
          break;
        }
        [[-5, 0], [4, 0.07], [7, 0.14], [12, 0.22]].forEach(([s, d], i) => this.pluck(t + d, s + HOME, { gain: 0.15 - i * 0.02, bright: 0.55, pan, key: this.key }));
        this.pluck(t + 0.02, HOME - 12, { gain: 0.11, bright: 0.35, pan: pan * 0.5, key: this.key });
        break;
      }
      case 'lose':
        this.tune('lose', t);
        break;
      // Visitors to the board, on the ambience channel (quiet, short, off with the ambience)
      case 'chirp':     // a bird landing: a few soft notes
        if (this.ambienceOn) this.bird(t);
        break;
      case 'caw':       // a crow landing: one soft, husky call
        if (!this.ambienceOn) break;
        this.hit(t, { freq: 900, q: 2.2, gain: 0.11, attack: 0.015, decay: 0.16, dest: this.amb });
        this.tone(t, { freq: 520, to: 430, type: 'triangle', gain: 0.045, attack: 0.015, decay: 0.15, dest: this.amb });
        break;
      case 'chatter': { // a squirrel scolding: a quick run of dry little clicks
        if (!this.ambienceOn) break;
        const k = 6 + Math.floor(Math.random() * 4);
        for (let i = 0; i < k; i++) this.hit(t + i * 0.055 + Math.random() * 0.01, { freq: 3200 + Math.random() * 900, q: 3, gain: 0.035, attack: 0.002, decay: 0.03, dest: this.amb });
        break;
      }
      case 'drum': {    // a woodpecker on a stilt: a quick roll of soft knocks on wood, slowing at the end
        if (!this.ambienceOn) break;
        const k = 10 + Math.floor(Math.random() * 5);
        for (let i = 0, d = 0; i < k; i++, d += 0.042 + i * 0.0016) this.hit(t + d, { freq: 1250 + Math.random() * 120, q: 4, gain: 0.05 * (1 - i / (k + 4)), attack: 0.001, decay: 0.028, dest: this.amb });
        break;
      }
      case 'hoot':      // an owl in the dark: two low, soft notes
        if (!this.ambienceOn) break;
        this.tone(t, { freq: 392, to: 374, type: 'sine', gain: 0.032, attack: 0.05, decay: 0.3, dest: this.amb });
        this.tone(t + 0.5, { freq: 370, to: 340, type: 'sine', gain: 0.03, attack: 0.06, decay: 0.48, dest: this.amb });
        this.hit(t + 0.5, { type: 'lowpass', freq: 600, q: 0.7, gain: 0.012, attack: 0.05, decay: 0.3, dest: this.amb });
        break;
      case 'rattle': {  // a magpie: a short dry chatter
        if (!this.ambienceOn) break;
        for (let i = 0; i < 5; i++) this.hit(t + i * 0.075, { freq: 1700 + Math.random() * 300, q: 1.6, gain: 0.045, attack: 0.003, decay: 0.05, dest: this.amb });
        break;
      }
      case 'cheep':     // chicks begging: a thin, high peep
        if (this.ambienceOn) { const f = 3500 + Math.random() * 600; this.tone(t, { freq: f, to: f * 1.12, type: 'sine', gain: 0.016, attack: 0.004, decay: 0.05, dest: this.amb }); }
        break;
      case 'whistle':   // a marmot's alarm: one short falling whistle
        if (this.ambienceOn) this.tone(t, { freq: 2100, to: 1750, type: 'sine', gain: 0.05, attack: 0.01, decay: 0.16, dest: this.amb });
        break;
      // The scenery, when it is tapped or its creatures stir: soft, short and low, like the rest.
      case 'knock':     // three knocks on the cabin door
        for (let i = 0; i < 3; i++) {
          const d = i * 0.17 + Math.random() * 0.02;
          this.hit(t + d, { freq: 680 + Math.random() * 60, q: 3, gain: 0.2, attack: 0.001, decay: 0.05 });
          this.tone(t + d, { freq: 160, to: 118, type: 'triangle', gain: 0.12, decay: 0.07 });
        }
        break;
      case 'door-close': // the door drawn to: a soft thud and the latch dropping
        this.tone(t, { freq: 118, to: 78, type: 'triangle', gain: 0.16, decay: 0.12 });
        this.hit(t, { type: 'lowpass', freq: 480, q: 0.7, gain: 0.14, decay: 0.1 });
        this.hit(t + 0.06, { freq: 2600, q: 5, gain: 0.05, attack: 0.001, decay: 0.02 });
        break;
      case 'door-shut':  // shut a bit harder
        this.tone(t, { freq: 108, to: 58, type: 'triangle', gain: 0.26, decay: 0.16 });
        this.hit(t, { type: 'lowpass', freq: 600, q: 0.7, gain: 0.26, decay: 0.14 });
        this.hit(t + 0.01, { freq: 2200, q: 3, gain: 0.08, attack: 0.001, decay: 0.03 });
        break;
      case 'chop':       // the Woodsman showing off: a deep thunk into the block, and the log splitting
        this.tone(t, { freq: 150, to: 88, type: 'triangle', gain: 0.17, decay: 0.12 });
        this.hit(t, { freq: 820, q: 1.6, gain: 0.12, attack: 0.001, decay: 0.06 });
        this.hit(t + 0.035, { freq: 1900, q: 2.5, gain: 0.045, attack: 0.001, decay: 0.03 });
        break;
      case 'tink':       // the Mason's mallet on a block, lightly: a small dull click of stone
        this.tone(t, { freq: 420 + Math.random() * 40, to: 360, type: 'triangle', gain: 0.05, decay: 0.05 });
        this.hit(t, { freq: 2100 + Math.random() * 300, q: 4, gain: 0.05, attack: 0.001, decay: 0.025 });
        break;
      case 'clap':       // the keeper clapping, over on the far bank
        this.hit(t, { freq: 1300 + Math.random() * 200, q: 0.9, gain: 0.05, attack: 0.001, decay: 0.03 });
        break;
      case 'crackle': {  // the fire stirred: a soft whoomph and a scatter of crackles
        this.hit(t, { type: 'lowpass', freq: 380, q: 0.7, gain: 0.12, attack: 0.04, decay: 0.3 });
        const k = 8 + Math.floor(Math.random() * 5);
        for (let i = 0; i < k; i++) this.hit(t + 0.03 + Math.random() * 0.6, { freq: 2200 + Math.random() * 1800, q: 2, gain: 0.03 + Math.random() * 0.03, attack: 0.001, decay: 0.012 });
        break;
      }
      case 'plop':       // something small into the water: a little rising bubble
        this.tone(t, { freq: 380 + Math.random() * 80, to: 820, type: 'sine', gain: 0.055, attack: 0.004, decay: 0.06 });
        this.hit(t, { freq: 1100, q: 2, gain: 0.035, decay: 0.05 });
        break;
      case 'splash':     // a bigger splash: a wash of water and a few drops falling back
        this.hit(t, { type: 'lowpass', freq: 1700, q: 0.7, gain: 0.1, attack: 0.006, decay: 0.24 });
        this.hit(t, { freq: 3200, q: 1, gain: 0.035, attack: 0.01, decay: 0.14 });
        for (const d of [0.12, 0.2, 0.27]) this.tone(t + d + Math.random() * 0.03, { freq: 700 + Math.random() * 300, to: 1300, type: 'sine', gain: 0.018, decay: 0.04 });
        break;
      case 'rustle': {   // leaves or reeds shaken
        const k = 3 + Math.floor(Math.random() * 3);
        for (let i = 0; i < k; i++) this.hit(t + i * 0.07 + Math.random() * 0.04, { freq: 2600 + Math.random() * 1400, q: 0.8, gain: 0.03, attack: 0.02, decay: 0.12 });
        break;
      }
      case 'pebbles': {  // a few small stones rattling down a rock face
        const k = 4 + Math.floor(Math.random() * 3);
        for (let i = 0, d = 0; i < k; i++, d += 0.06 + Math.random() * 0.09) this.hit(t + d, { freq: 1500 + Math.random() * 1200, q: 3, gain: 0.05 * (1 - i / (k + 2)), attack: 0.001, decay: 0.025 });
        break;
      }
      case 'grass':      // a footfall in long grass, and something hopping away
        this.hit(t, { freq: 2000, q: 0.8, gain: 0.03, attack: 0.012, decay: 0.08 });
        this.hit(t + 0.11, { freq: 2600, q: 0.9, gain: 0.018, attack: 0.008, decay: 0.05 });
        break;
      case 'quack': {    // a duck: one nasal, wooden "kwak"
        if (!this.ambienceOn) break;
        const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
        o.type = 'sawtooth'; o.frequency.setValueAtTime(390 + Math.random() * 40, t); o.frequency.exponentialRampToValueAtTime(290, t + 0.13);
        f.type = 'bandpass'; f.frequency.value = 1050; f.Q.value = 3;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.14);
        o.connect(f).connect(g).connect(this.amb);
        o.start(t); o.stop(t + 0.16);
        break;
      }
      case 'croak':      // a heron put out: one harsh, low call
        if (!this.ambienceOn) break;
        this.hit(t, { freq: 620, q: 1.6, gain: 0.07, attack: 0.012, decay: 0.2, dest: this.amb });
        this.tone(t, { freq: 150, to: 118, type: 'sawtooth', gain: 0.014, attack: 0.012, decay: 0.2, dest: this.amb });
        break;
      case 'frog': {     // a frog among the reeds: a low "rrib-it"
        if (!this.ambienceOn) break;
        for (const [d, len] of [[0, 0.07], [0.1, 0.05]]) {
          const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
          o.type = 'sawtooth'; o.frequency.value = 170 + Math.random() * 20;
          f.type = 'bandpass'; f.frequency.value = 520; f.Q.value = 4;
          g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(0.05, t + d + 0.01); g.gain.exponentialRampToValueAtTime(0.0008, t + d + len);
          o.connect(f).connect(g).connect(this.amb);
          o.start(t + d); o.stop(t + d + len + 0.02);
        }
        break;
      }
      case 'snort':      // a deer stamping: a short soft blow
        if (this.ambienceOn) this.hit(t, { type: 'lowpass', freq: 900, q: 0.7, gain: 0.07, attack: 0.01, decay: 0.14, dest: this.amb });
        break;
      case 'thump':      // a rabbit's warning: a soft low thump on the ground
        if (!this.ambienceOn) break;
        this.tone(t, { freq: 92, to: 60, type: 'sine', gain: 0.07, decay: 0.08, dest: this.amb });
        this.hit(t, { type: 'lowpass', freq: 300, q: 0.7, gain: 0.04, decay: 0.06, dest: this.amb });
        break;
      case 'start':
        this.newKey();
        this.tune('start', t);
        break;
      default: break;
    }
  }

  startAmbience() {
    this.water = this.makeWater();
    // Birds by day, crickets after dusk and the fire's crackle are short events scheduled a couple of
    // seconds ahead, and the stream is drawn on ahead with them. Nothing here holds a steady pitch, so
    // no tone can hang over the game.
    const tick = () => {
      if (!this.ctx) return;
      this.ambience(this.ctx.currentTime, 2);
      this.ambTimer = setTimeout(tick, 2000);
    };
    tick();
  }

  // The events for one stretch of `span` seconds from time t0.
  ambience(t0, span) {
    if (!this.ambienceOn || !this.enabled) return;
    const at = () => t0 + Math.random() * span, k = span / 2;
    if (Math.random() < 0.35 * k * (1 - this.night)) this.bird(at());
    if (this.night > 0.3) for (let i = 0; i < 3 * k; i++) if (Math.random() < 0.25 + 0.35 * this.night) this.cricket(at(), this.night);
    for (let i = 0; i < 4 * k; i++) if (Math.random() < 0.45) this.hit(at(), { freq: 1400 + Math.random() * 1800, q: 1.5, gain: 0.025 + Math.random() * 0.025, decay: 0.012, dest: this.amb });
    this.waterEvents(t0, span);
  }

  // ---- Water ----
  // A stream running through the gorge, kept low under everything else (see Stream). It is drawn a
  // quarter of a second at a time, a few seconds ahead of the clock, in small slices a few frames
  // apart so the game never stutters for it (more at once if the game falls behind). Each stretch
  // overlaps the next by a few milliseconds and the two cross-fade, so if one ever came late the
  // stream would fade out and back in, never click.
  makeWater() {
    const c = this.ctx;
    const out = c.createGain(); out.gain.value = 0; out.connect(this.amb);
    out.gain.setTargetAtTime(STREAM_LEVEL, c.currentTime, 0.8);   // fades in over a couple of seconds
    return { out, level: STREAM_LEVEL, stream: new Stream(c.sampleRate), base: 0, frame: -1, carry: null, until: 0, timer: 0 };
  }

  // Keeps the stream drawn about three and a half seconds ahead of `now`.
  feedWater(now) {
    const w = this.water, c = this.ctx;
    if (!w) return;
    const SR = c.sampleRate, N = Math.round(SR / 4), X = 1024;   // a quarter second a stretch, overlapping by X samples
    const behind = t => w.frame < 0 || w.base + w.frame / SR < t + 0.02;
    const restart = t => { w.base = Math.ceil((t + 0.05) * SR) / SR; w.frame = 0; w.carry = null; };
    // the first stretch, or the clock got ahead of us: start afresh, fading in
    if (behind(now)) restart(now);
    w.until = Math.max(w.until, now + 3.5);
    if (w.timer) return;   // slices are already on their way
    const stretch = () => {
      const buf = c.createBuffer(2, N + X, SR), L = buf.getChannelData(0), R = buf.getChannelData(1);
      // the overlap the last stretch faded out on, then fresh stream
      const from = w.carry ? X : 0;
      if (w.carry) { L.set(w.carry[0]); R.set(w.carry[1]); }
      const [l, r] = w.stream.draw(N + X - from);
      L.set(l, from); R.set(r, from);
      w.carry = [L.slice(N), R.slice(N)];
      for (let i = 0; i < X; i++) {
        const u = (1 - Math.cos(Math.PI * (i + 0.5) / X)) / 2;   // the fade in and out add up to one
        L[i] *= u; R[i] *= u;
        L[N + i] *= 1 - u; R[N + i] *= 1 - u;
      }
      const src = c.createBufferSource(); src.buffer = buf; src.connect(w.out);
      src.start(w.base + w.frame / SR);
      w.frame += N;
    };
    const slice = () => {
      w.timer = 0;
      if (this.ctx !== c || this.water !== w || !this.ambienceOn || !this.enabled) return;
      if (behind(c.currentTime)) restart(c.currentTime);
      // one stretch a slice, or as many as it takes when the game has kept us waiting
      do stretch(); while (w.base + w.frame / SR < Math.min(w.until, c.currentTime + 1.5));
      if (w.base + w.frame / SR < w.until) w.timer = setTimeout(slice, 20);
    };
    slice();
  }

  // The stream swells a little for a few seconds (the victory's mist burst).
  surge() {
    const w = this.water;
    if (!w) return;
    const t = this.ctx.currentTime, g = w.out.gain;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(w.level * 1.4, t + 0.6);
    g.setTargetAtTime(w.level, t + 1, 1.6);
  }

  waterEvents(t0) {
    this.feedWater(t0);
  }

  // One cricket's chirp: a short trill of three to five soft pulses, somewhere off to one side.
  cricket(t, night) {
    const c = this.ctx, hz = 4100 + Math.random() * 600, pulses = 3 + Math.floor(Math.random() * 3);
    const gain = 0.004 + 0.007 * night;
    let out = this.amb;
    if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.random() * 1.6 - 0.8; p.connect(this.amb); out = p; }
    for (let i = 0; i < pulses; i++) {
      const s = t + i * 0.042, o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.value = hz;
      g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(gain, s + 0.006); g.gain.exponentialRampToValueAtTime(0.0002, s + 0.03);
      o.connect(g).connect(out);
      o.start(s); o.stop(s + 0.035);
    }
  }

  bird(t) {
    const c = this.ctx, base = 2200 + Math.random() * 1600, notes = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < notes; i++) {
      const o = c.createOscillator(), g = c.createGain(), s = t + i * (0.09 + Math.random() * 0.05);
      o.type = 'sine';
      o.frequency.setValueAtTime(base * (1 + Math.random() * 0.2), s);
      o.frequency.exponentialRampToValueAtTime(base * (0.7 + Math.random() * 0.6), s + 0.07);
      g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(0.03, s + 0.01); g.gain.exponentialRampToValueAtTime(0.0005, s + 0.08);
      o.connect(g).connect(this.amb);
      o.start(s); o.stop(s + 0.1);
    }
  }
}
