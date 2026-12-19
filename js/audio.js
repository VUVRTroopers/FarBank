// Every sound in FarBank is synthesised with Web Audio: knocks and thuds for the pieces, plucked
// strings for the music, and a river, wind, birds and a crackling fire for ambience.

const A4 = 440;
const noteHz = semis => A4 * Math.pow(2, semis / 12);
// Major pentatonic on D, a folk-ish scale for the plucked tunes.
const PENTA = [-7, -5, -3, 0, 2, 5, 7, 9, 12, 14, 17, 19, 21, 24];

export class Sound {
  constructor() {
    this.ctx = null;
    this.volume = 0.8;
    this.ambienceOn = true;
    this.enabled = true;
    this.buffers = new Map();
    this.lastPlay = new Map();
    this.night = 0;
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
    this.brown = this.makeNoise(4, true);
    this.startAmbience();
  }

  setVolume(v) { this.volume = v; if (this.master) this.master.gain.setTargetAtTime(this.enabled ? v : 0, this.ctx.currentTime, 0.05); }
  setEnabled(on) { this.enabled = on; this.setVolume(this.volume); }
  setAmbience(on) { this.ambienceOn = on; if (this.amb) this.amb.gain.setTargetAtTime(on ? 0.5 : 0, this.ctx.currentTime, 0.3); }
  setNight(k) { this.night = k; }   // crickets come out after dusk (see startAmbience)

  makeNoise(seconds, brown = false) {
    const c = this.ctx, len = Math.floor(c.sampleRate * seconds);
    const buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
    }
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
    const key = `${Math.round(hz * 10)}:${bright}`;
    if (this.buffers.has(key)) return this.buffers.get(key);
    const c = this.ctx, sr = c.sampleRate, len = Math.floor(sr * 1.6);
    const buf = c.createBuffer(1, len, sr), d = buf.getChannelData(0);
    const period = Math.max(2, Math.round(sr / hz));
    const ring = new Float32Array(period);
    // excite with noise, softened a little for darker tones
    let lp = 0;
    for (let i = 0; i < period; i++) { lp += (Math.random() * 2 - 1 - lp) * (0.35 + bright * 0.6); ring[i] = lp; }
    const damp = 0.9965;
    const blend = 0.5 * (1 - bright * 0.6);     // less averaging → brighter, longer ring
    let idx = 0;
    for (let i = 0; i < len; i++) {
      const a = ring[idx], b = ring[(idx + 1) % period];
      d[i] = a * Math.min(1, i / 30);
      ring[idx] = damp * (a * (1 - blend) + b * blend);
      idx = (idx + 1) % period;
    }
    this.buffers.set(key, buf);
    return buf;
  }

  pluck(t, semis, { gain = 0.35, bright = 0.55, pan = 0 } = {}) {
    const c = this.ctx, src = c.createBufferSource();
    src.buffer = this.pluckBuffer(noteHz(semis), bright);
    const g = c.createGain(); g.gain.value = gain;
    let node = src.connect(g);
    if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; node = node.connect(p); }
    node.connect(this.sfx);
    src.start(t);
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
        [0, 4, 7, 12].forEach((s, i) => this.pluck(t + 0.05 + i * 0.07, s + 2, { gain: 0.22, bright: 0.7 }));
        break;
      case 'hover':
        this.tone(t, { freq: 1400 + Math.random() * 100, type: 'sine', gain: 0.025, decay: 0.03 });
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
      case 'chime': {   // one step of the victory run, climbing the scale
        const k = Math.min(PENTA.length - 1, opts.step || 0);
        this.pluck(t, PENTA[k] + (opts.low ? -12 : 0), { gain: 0.28, bright: 0.65, pan: (opts.pan || 0) * 0.6 });
        break;
      }
      case 'fanfare': {   // a little frontier flourish
        const tune = opts.winner === 2 ? [[0, 0], [7, 0.16], [12, 0.32], [9, 0.48], [12, 0.6], [16, 0.75], [19, 0.95]]
          : [[0, 0], [4, 0.14], [7, 0.28], [12, 0.42], [11, 0.56], [12, 0.66], [16, 0.82], [19, 1.0]];
        for (const [s, d] of tune) { this.pluck(t + d, s + 2, { gain: 0.3, bright: 0.7, pan: -0.2 }); this.pluck(t + d + 0.01, s - 10, { gain: 0.14, bright: 0.4, pan: 0.2 }); }
        [[-10, -3, 2], [-5, 2, 7]].forEach((ch, k) => ch.forEach((s, i) => this.pluck(t + 1.25 + k * 0.3 + i * 0.025, s + 2, { gain: 0.16, bright: 0.6 })));
        break;
      }
      case 'lose':
        [[7, 0], [5, 0.25], [2, 0.5], [0, 0.85]].forEach(([s, d]) => this.pluck(t + d, s - 3, { gain: 0.22, bright: 0.4 }));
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
      case 'whistle':   // a marmot's alarm: one short falling whistle
        if (this.ambienceOn) this.tone(t, { freq: 2100, to: 1750, type: 'sine', gain: 0.05, attack: 0.01, decay: 0.16, dest: this.amb });
        break;
      case 'start':
        [[0, 0], [7, 0.1], [12, 0.2]].forEach(([s, d]) => this.pluck(t + d, s + 2, { gain: 0.2, bright: 0.6 }));
        break;
      default: break;
    }
  }

  startAmbience() {
    const c = this.ctx;
    // The river: brown noise through a low band, gently swelling.
    const river = c.createBufferSource(); river.buffer = this.brown; river.loop = true;
    const rf = c.createBiquadFilter(); rf.type = 'lowpass'; rf.frequency.value = 650;
    const rg = c.createGain(); rg.gain.value = 0.32;
    const lfo = c.createOscillator(), lg = c.createGain();
    lfo.frequency.value = 0.07; lg.gain.value = 0.08; lfo.connect(lg).connect(rg.gain);
    river.connect(rf).connect(rg).connect(this.amb);
    river.start(); lfo.start();
    // Falls: brighter hiss.
    const falls = c.createBufferSource(); falls.buffer = this.noise; falls.loop = true;
    const ff = c.createBiquadFilter(); ff.type = 'bandpass'; ff.frequency.value = 1800; ff.Q.value = 0.5;
    const fg = c.createGain(); fg.gain.value = 0.035;
    falls.connect(ff).connect(fg).connect(this.amb);
    falls.start();
    // Occasional birds by day, crickets after dusk, and the fire's crackle. Nothing here holds a
    // steady pitch: every sound is a short event, so no tone can hang over the game.
    const tick = () => {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      if (this.ambienceOn && this.enabled) {
        if (Math.random() < 0.35 * (1 - this.night)) this.bird(now + Math.random() * 2);
        if (this.night > 0.3) for (let i = 0; i < 3; i++) if (Math.random() < 0.25 + 0.35 * this.night) this.cricket(now + Math.random() * 2, this.night);
        for (let i = 0; i < 4; i++) if (Math.random() < 0.45) this.hit(now + Math.random() * 2, { freq: 1400 + Math.random() * 1800, q: 1.5, gain: 0.025 + Math.random() * 0.025, decay: 0.012, dest: this.amb });
      }
      this.ambTimer = setTimeout(tick, 2000);
    };
    tick();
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
