// Every sound in FarBank is synthesised with Web Audio: knocks and thuds for the pieces, plucked
// strings for the music, and for ambience a river and two waterfalls, birds, crickets and a
// crackling fire.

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
    this.startAmbience();
  }

  setVolume(v) { this.volume = v; if (this.master) this.master.gain.setTargetAtTime(this.enabled ? v : 0, this.ctx.currentTime, 0.05); }
  setEnabled(on) { this.enabled = on; this.setVolume(this.volume); }
  setAmbience(on) { this.ambienceOn = on; if (this.amb) this.amb.gain.setTargetAtTime(on ? 0.5 : 0, this.ctx.currentTime, 0.3); }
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
    this.water = this.makeWater();
    // Birds by day, crickets after dusk, the fire's crackle and the water's bubbles are all short
    // events scheduled a couple of seconds ahead. Nothing here holds a steady pitch, so no tone can
    // hang over the game.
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
  // The river and the two falls are layers of noise that each move on their own: a deep roar that
  // surges every few seconds, a churning middle that flutters the way broken water does, and a
  // faint spray that comes and goes. Every layer plays its own stretch of the noise at its own
  // speed, so the mix never repeats in a way the ear can catch. Bubbles rising through the
  // plunge pools, the odd glug in the river and water lapping at the columns are scheduled as
  // events, so no two seconds sound alike.
  makeWater() {
    const c = this.ctx, SR = c.sampleRate;
    const out = c.createGain(); out.gain.value = 1.55; out.connect(this.amb);
    // seven seconds of noise, shared by every layer (each plays its own stretch of it)
    const noise = c.createBuffer(1, Math.floor(SR * 7.1), SR), nd = noise.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const panned = (node, pan) => {
      if (!c.createStereoPanner) { node.connect(out); return; }
      const p = c.createStereoPanner(); p.pan.value = pan; node.connect(p).connect(out);
    };
    const filters = (src, list) => list.reduce((n, [type, freq, q = 0.7]) => {
      const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; n.connect(f); return f;
    }, src);
    const wobbling = (param, amount, rate, spiky = false) => {
      const m = this.wobble(rate, spiky), mg = c.createGain();
      mg.gain.value = amount;
      m.connect(mg);
      if (param) mg.connect(param);
      m.start(0, Math.random() * 2);
      return mg;
    };
    // one slow drift in speed, shared by every layer: each layer's noise comes round at its own
    // moment, and never at quite the same speed twice
    const drift = wobbling(null, 0.04, 0.15);
    // One layer: its own run of the noise, filtered to a band, its loudness pushed about by a
    // smooth random wobble (`rate` changes a second, `depth` as a share of `level`).
    const layer = (dest, { speed, offset, bands, level, rate, depth, spiky = false }) => {
      const src = c.createBufferSource(); src.buffer = noise; src.loop = true; src.playbackRate.value = speed;
      drift.connect(src.playbackRate);
      const g = c.createGain(); g.gain.value = level;
      filters(src, bands).connect(g).connect(dest);
      wobbling(g.gain, level * depth, rate, spiky);
      src.start(0, offset);
      return g;
    };
    // A gurgle: a narrow ring in the noise whose pitch wanders and which keeps catching and
    // letting go, like water working through rocks.
    const gurgle = (dest, { speed, offset, hz, level, rate }) => {
      const src = c.createBufferSource(); src.buffer = noise; src.loop = true; src.playbackRate.value = speed;
      drift.connect(src.playbackRate);
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = 5;
      wobbling(f.frequency, hz * 0.3, rate * 0.7);
      const g = c.createGain(); g.gain.value = level;
      src.connect(f).connect(g).connect(dest);
      wobbling(g.gain, level * 0.95, rate, true);
      src.start(0, offset);
    };
    // the falls' deep roar comes from both at once (no ear can place a rumble that low)
    const roar = c.createGain(); roar.gain.value = 1; panned(roar, 0);
    layer(roar, { speed: 1.03, offset: 0.4, bands: [['lowpass', 400, 0.6]], level: 0.37, rate: 0.6, depth: 0.3 });
    const falls = (pan, near) => {
      const g = c.createGain(); g.gain.value = 1;
      panned(g, pan);
      layer(g, { speed: near ? 0.97 : 1.06, offset: near ? 2.1 : 5.2, bands: [['bandpass', near ? 820 : 700, 1.1]], level: near ? 0.045 : 0.032, rate: 11, depth: 0.65 });
      [[600, 0.86, 6.3], [1150, 1.14, 3.9]].forEach(([hz, speed, offset], i) =>
        gurgle(g, { speed: near ? speed : 2 - speed, offset: near ? offset : 7 - offset, hz: near ? hz : hz * 0.85, level: (near ? 0.13 : 0.09) / (1 + i * 0.4), rate: 9 + i * 4 }));
      layer(g, { speed: near ? 1.11 : 0.89, offset: near ? 4.6 : 1.2, bands: [['bandpass', 2500, 1.3]], level: near ? 0.011 : 0.0065, rate: 26, depth: 0.9, spiky: true });
      return g;
    };
    const lower = falls(0.65, true), upper = falls(-0.65, false);
    // the river: a low rush along the gorge, slower and softer than the falls
    const river = c.createGain(); river.gain.value = 1; panned(river, 0);
    layer(river, { speed: 0.82, offset: 6.0, bands: [['lowpass', 300, 0.6]], level: 0.32, rate: 0.25, depth: 0.25 });
    layer(river, { speed: 0.9, offset: 2.7, bands: [['bandpass', 520, 1.2]], level: 0.03, rate: 5, depth: 0.6 });
    // a few fixed places across the scene for the bubbles to come from, instead of a panner each
    const spots = [-0.65, -0.2, 0.2, 0.65].map(pan => {
      const g = c.createGain(); panned(g, pan); return { pan, g };
    });
    return { out, falls: [roar, lower, upper], spots };
  }

  // A smooth random wobble between -1 and 1, changing about `rate` times a second, looping after
  // about 20 seconds. `spiky` makes it mostly low with sudden short rises, like drops landing.
  wobble(rate, spiky) {
    const c = this.ctx, SR = c.sampleRate, slow = 10, secs = 19 + Math.random() * 4;
    const len = Math.floor(SR * secs / slow), pts = Math.max(4, Math.round(secs * rate));
    const v = Array.from({ length: pts }, () => spiky ? (Math.random() < 0.3 ? Math.random() : -0.7 - 0.3 * Math.random()) : Math.random() * 2 - 1);
    const buf = c.createBuffer(1, len, SR), d = buf.getChannelData(0), per = len / pts;
    for (let i = 0; i < len; i++) {
      const x = i / per, a = Math.floor(x), f = x - a;
      const e = spiky ? Math.min(1, f * 4) : (1 - Math.cos(Math.PI * f)) / 2;   // spiky: quick rise, then hold
      d[i] = v[a % pts] + (v[(a + 1) % pts] - v[a % pts]) * e;
    }
    const src = c.createBufferSource(); src.buffer = buf; src.loop = true; src.playbackRate.value = 1 / slow;
    return src;
  }

  // The falls roar up for a few seconds (the victory's mist burst).
  surge() {
    if (!this.water) return;
    const t = this.ctx.currentTime;
    for (const g of this.water.falls) {
      g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t);
      g.gain.linearRampToValueAtTime(1.7, t + 0.5);
      g.gain.setTargetAtTime(1, t + 0.9, 1.6);
    }
  }

  waterEvents(t0, span) {
    const R = Math.random, at = () => t0 + R() * span;
    // Bubbles in the plunge pools come in little clusters.
    [[0.65, 1], [-0.65, 0.6]].forEach(([pan, near]) => {
      const clusters = Math.round(span * (4 + R() * 3));
      for (let k = 0; k < clusters; k++) {
        const list = Array.from({ length: 2 + Math.floor(R() * 5) }, () => {
          const hz = 600 * Math.pow(3.5, R());           // 600 Hz to 2.1 kHz
          return { at: R() * 0.15, hz, gain: (0.003 + 0.006 * R()) * near, dur: 0.012 + 0.022 * (600 / hz) + R() * 0.008, rise: 1.4 + R() };
        });
        this.bubbles(at(), pan + (R() - 0.5) * 0.4, list);
      }
    });
    // The river: the odd deeper glug, and water lapping at the columns.
    for (let i = 0; i < span; i++) if (R() < 0.8) this.bubbles(at(), (R() - 0.5) * 1.2, [{ at: 0, hz: 240 + R() * 300, gain: 0.008 + 0.008 * R(), dur: 0.05 + R() * 0.05, rise: 1.3 + 0.5 * R() }]);
    if (R() < 0.35 * span) this.slosh(at());
  }

  // A little cluster of bubbles, drawn into one short sound. Each bubble is a soft sine that rises
  // in pitch as it dies away, the sound of a bubble closing; `at` is its start within the cluster.
  bubbles(t, pan, list) {
    const c = this.ctx, SR = c.sampleRate;
    const end = Math.max(...list.map(b => b.at + b.dur)) + 0.005;
    const buf = c.createBuffer(1, Math.ceil(end * SR), SR), d = buf.getChannelData(0);
    for (const { at, hz, gain, dur, rise } of list) {
      const i0 = Math.floor(at * SR), n = Math.floor(dur * SR), atk = Math.floor(0.004 * SR);
      const grow = Math.pow(rise, 1 / n), fall = Math.pow(0.0001 / gain, 1 / (n - atk));
      let w = 2 * Math.PI * hz / SR, ph = 0, a = gain;
      for (let i = 0; i < n; i++) {
        d[i0 + i] += (i < atk ? gain * i / atk : (a *= fall)) * Math.sin(ph);
        ph += w; w *= grow;
      }
    }
    const src = c.createBufferSource(); src.buffer = buf;
    const spots = this.water ? this.water.spots : null;
    src.connect(spots ? spots.reduce((a, b) => Math.abs(b.pan - pan) < Math.abs(a.pan - pan) ? b : a).g : this.amb);
    src.start(t);
  }

  // Water lapping against the columns: a soft low swell that sinks as it falls back.
  slosh(t) {
    const c = this.ctx, src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    const len = 0.45 + Math.random() * 0.5;
    src.buffer = this.noise; src.playbackRate.value = 0.7 + Math.random() * 0.3;
    f.type = 'lowpass'; f.Q.value = 2;
    f.frequency.setValueAtTime(520 + Math.random() * 200, t);
    f.frequency.exponentialRampToValueAtTime(200, t + len);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.05 + Math.random() * 0.03, t + len * 0.3);
    g.gain.exponentialRampToValueAtTime(0.0005, t + len);
    const spots = this.water ? this.water.spots : null;
    const out = spots ? spots[1 + Math.floor(Math.random() * 2)].g : this.amb;
    src.connect(f).connect(g).connect(out);
    src.start(t, Math.random() * 1.5); src.stop(t + len + 0.05);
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
