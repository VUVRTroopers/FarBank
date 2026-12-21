// Every sound in FarBank is synthesised with Web Audio: knocks and thuds for the pieces, plucked
// strings for the music, and for ambience a running stream, birds, crickets and a crackling fire.

const A4 = 440;
const noteHz = semis => A4 * Math.pow(2, semis / 12);
// Major pentatonic on D, a folk-ish scale for the plucked tunes.
const PENTA = [-7, -5, -3, 0, 2, 5, 7, 9, 12, 14, 17, 19, 21, 24];

// How loud the stream sits under the other sounds.
const STREAM_LEVEL = 0.5;

// How fast a bubble of this pitch dies away (per second), and for how long it can be heard.
const damping = hz => 0.043 * hz + 0.0014 * Math.pow(hz, 1.5);
const ringTime = hz => Math.min(0.12, 4.6 / damping(hz));

// One bubble into L and R from sample i0: a sine that rings briefly and lifts about a tenth in
// pitch as it closes, placed at `pan` (-1 left to 1 right). A two-pole resonator does the ringing,
// so it costs a few sums a sample.
function ring(L, R, i0, hz, amp, pan, SR) {
  const dmp = damping(hz), n = Math.floor(ringTime(hz) * SR), r = Math.exp(-dmp / SR), r2 = r * r;
  let w = 2 * Math.PI * hz / SR, a1 = 2 * r * Math.cos(w), y1 = 0, y2 = 0, x = 1;
  const g = amp * Math.sin(w), side = (pan + 1) * Math.PI / 4, gl = g * Math.cos(side), gr = g * Math.sin(side);
  for (let j = 0, k = i0; j < n; j++, k++) {
    if (j && (j & 15) === 0) { w = 2 * Math.PI * hz * (1 + 0.1 * dmp * j / SR) / SR; a1 = 2 * r * Math.cos(w); }
    const y = a1 * y1 - r2 * y2 + x;
    x = 0; y2 = y1; y1 = y;
    L[k] += gl * y; R[k] += gr * y;
  }
}

// A smooth random swing between -1 and 1 that turns `per` times a second, read at ever-later times.
function swing(per) {
  let a = Math.random() * 2 - 1, b = Math.random() * 2 - 1, seg = 0;
  return t => {
    const x = t * per;
    while (x >= seg + 1) { seg++; a = b; b = Math.random() * 2 - 1; }
    return a + (b - a) * (1 - Math.cos(Math.PI * (x - seg))) / 2;
  };
}

// A running stream, drawn a stretch at a time as it is needed, so it never comes round the same way
// twice. It is made of countless small bubbles, each a sine that rings for a few milliseconds and
// lifts a touch in pitch as it closes (bigger bubbles are lower, louder and ring longer), over a
// soft dark wash. The bubbles come faster and slower, and higher and lower, as the water babbles,
// with little rushes where it breaks over a stone and the odd deeper glug, each from its own place
// across the gorge.
class Stream {
  constructor(SR) {
    this.SR = SR;
    this.TAIL = Math.ceil(0.13 * SR);         // room for the last bubbles to ring past the stretch
    this.L = new Float32Array(0); this.R = new Float32Array(0); this.used = 0;
    this.t = 0;                               // seconds drawn so far
    this.next = 0; this.glug = 1;             // when the next bubble and the next glug come
    this.rush = { at: -1, len: 0, next: 0.5 };
    this.busy = swing(3); this.pitch = swing(1.5); this.swell = swing(0.4);
    this.wash = [0, 0, 0, 0];                 // the wash's filters, two to a side
  }

  // The next n samples of stream as [left, right]: views that hold until the next call.
  draw(n) {
    const { SR, TAIL } = this, Rn = Math.random, need = n + TAIL;
    if (this.L.length < need) {
      const L = new Float32Array(need), R = new Float32Array(need);
      L.set(this.L.subarray(this.used, this.used + TAIL)); R.set(this.R.subarray(this.used, this.used + TAIL));
      this.L = L; this.R = R;
    } else {
      // what rang past the last stretch moves to the front
      this.L.copyWithin(0, this.used, this.used + TAIL); this.L.fill(0, TAIL);
      this.R.copyWithin(0, this.used, this.used + TAIL); this.R.fill(0, TAIL);
    }
    const { L, R } = this, t0 = this.t, end = t0 + n / SR;
    // the wash: noise softened twice, a little different on each side, swelling slowly
    const k = 1 - Math.exp(-2 * Math.PI * 600 / SR), w = this.wash;
    let lvl = 0;
    for (let i = 0; i < n; i++) {
      if ((i & 63) === 0) lvl = 0.006 * (1 + 0.35 * this.swell(t0 + i / SR));
      w[0] += k * (Rn() * 2 - 1 - w[0]); w[1] += k * (w[0] - w[1]);
      w[2] += k * (Rn() * 2 - 1 - w[2]); w[3] += k * (w[2] - w[3]);
      L[i] += w[1] * lvl; R[i] += w[3] * lvl;
    }
    // the bubbles
    const rush = this.rush;
    while (this.next < end) {
      const t = this.next;
      if (t >= rush.next) { rush.at = rush.next; rush.len = 0.12 + 0.3 * Rn(); rush.next = rush.at + rush.len - Math.log(1 - Rn()) * 1.6; }
      const u = t - rush.at < rush.len ? Math.sin(Math.PI * (t - rush.at) / rush.len) : 0;
      const hz = 1150 * Math.exp(0.4 * this.pitch(t) - 0.25 * u + (Rn() + Rn() + Rn() - 1.5) * 0.9);
      if (hz > 280 && hz < 4200) ring(L, R, Math.floor((t - t0) * SR), hz, 0.066 * Math.pow(1000 / hz, 0.4) * (0.15 + 0.85 * Rn() * Rn()), Rn() * 1.6 - 0.8, SR);
      this.next += -Math.log(1 - Rn()) / (180 * Math.exp(0.7 * this.busy(t)) * (1 + 2.5 * u));
    }
    // now and then a deeper glug
    while (this.glug < end) {
      ring(L, R, Math.floor((this.glug - t0) * SR), 210 + Rn() * 260, 0.006 + 0.008 * Rn(), (Rn() - 0.5) * 1.2, SR);
      this.glug += -Math.log(1 - Rn()) / 0.45;
    }
    this.t = end; this.used = n;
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
  // A stream running through the gorge, kept low under everything else (see Stream). It is drawn a
  // quarter of a second at a time, a few seconds ahead of the clock, in small slices a few frames
  // apart so the game never stutters for it (more at once if the game falls behind). Each stretch overlaps the next by a few milliseconds and
  // the two cross-fade, so if one ever came late the stream would fade out and back in, never click.
  // Water lapping at the columns is scheduled as events on top.
  makeWater() {
    const c = this.ctx;
    const out = c.createGain(); out.gain.value = 0; out.connect(this.amb);
    out.gain.setTargetAtTime(STREAM_LEVEL, c.currentTime, 0.8);   // fades in over a couple of seconds
    const panned = (node, pan) => {
      if (!c.createStereoPanner) { node.connect(out); return; }
      const p = c.createStereoPanner(); p.pan.value = pan; node.connect(p).connect(out);
    };
    // three places across the scene for the lapping to come from
    const spots = [-0.5, 0, 0.5].map(pan => { const g = c.createGain(); panned(g, pan); return { pan, g }; });
    return { out, spots, level: STREAM_LEVEL, stream: new Stream(c.sampleRate), base: 0, frame: -1, carry: null, until: 0, timer: 0 };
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

  waterEvents(t0, span) {
    this.feedWater(t0);
    // now and then water lapping at the columns
    if (Math.random() < 0.2 * span) this.slosh(t0 + Math.random() * span);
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
    g.gain.linearRampToValueAtTime(0.018 + Math.random() * 0.012, t + len * 0.3);
    g.gain.exponentialRampToValueAtTime(0.0005, t + len);
    const spots = this.water ? this.water.spots : null;
    const out = spots ? spots[Math.floor(Math.random() * 3)].g : this.amb;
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
