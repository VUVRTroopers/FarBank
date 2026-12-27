// A plucked string, worked out a sample at a time (Karplus–Strong): a burst of noise going round a ring, a
// little duller and quieter each time round. The tunes (audio.js) and the music (music.js) are played on these.
//
//   bright   from 0.2, dark and round, to 0.8, close to the bridge
//   long     how much of its ring is kept, in seconds
//   ring     seconds for its note to fade by 60 dB; left out, a high note fades sooner than a low one
//   soft     seconds over which it is damped at the end, so it is never cut short
//
// Returns the samples, and `tune`: the speed to play them at for the note to be true.
export function pluckString(hz, bright, sr, { long = hz < 260 ? 2.2 : 1.6, ring: fade = 0, soft: damped = 0.5 } = {}) {
  const len = Math.floor(sr * long), out = Math.floor(sr * damped), d = new Float32Array(len);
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
  // what the averaging takes from the note itself each time round is made up for where a ring is asked for
  const lost = Math.sqrt(1 - 2 * blend * (1 - blend) * (1 - Math.cos(2 * Math.PI * hz / sr)));
  const damp = fade ? Math.min(0.99995, 10 ** (-3 / (fade * hz)) / lost) : 0.9965;
  let idx = 0;
  for (let i = 0; i < len; i++) {
    const a = ring[idx], b = ring[(idx + 1) % period];
    d[i] = a * Math.min(1, i / 30, (len - i) / out);      // it dies away to nothing
    ring[idx] = damp * (a * (1 - blend) + b * blend);
    idx = (idx + 1) % period;
  }
  return { samples: d, tune: hz * (period - blend) / sr };
}
