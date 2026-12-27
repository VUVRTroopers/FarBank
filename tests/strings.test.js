import test from 'node:test';
import assert from 'node:assert/strict';
import { pluckString } from '../js/strings.js';

// How strongly a pitch sounds in a stretch of samples.
const at = (d, sr, hz, from, len) => { let a = 0, b = 0; for (let i = 0; i < len; i++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / len), x = d[from + i] * w, p = 2 * Math.PI * hz * i / sr; a += x * Math.cos(p); b += x * Math.sin(p); } return Math.hypot(a, b); };

test('strings are in tune, for the tunes and for the music', () => {
  for (const [sr, opts] of [[48000, {}], [22050, { long: 3, ring: 4.5, soft: 1 }]]) {
    for (const semis of [-22, -10, 0, 7, 14, 18]) {
      const hz = 440 * 2 ** (semis / 12), { samples, tune } = pluckString(hz, 0.4, sr, opts);
      let best = 0, cents = 0;
      for (let c = -30; c <= 30; c += 1) { const v = at(samples, sr * tune, hz * 2 ** (c / 1200), Math.floor(sr * 0.05), Math.floor(sr * 0.8)); if (v > best) { best = v; cents = c; } }
      assert.ok(Math.abs(cents) <= 5, `${semis} at ${sr}: ${cents} cents out`);
    }
  }
});

test('a string starts and ends in silence, and rings as long as it is asked to', () => {
  const sr = 22050, { samples: d } = pluckString(220, 0.4, sr, { long: 4, ring: 5, soft: 0.5 });
  assert.equal(d.length, 4 * sr);
  assert.ok(Math.abs(d[0]) < 0.01 && Math.abs(d[d.length - 1]) < 1e-3);
  const early = at(d, sr, 220, Math.floor(sr * 0.2), sr / 2), late = at(d, sr, 220, Math.floor(sr * 2.7), sr / 2), fell = 20 * Math.log10(late / early);
  assert.ok(fell < -15 && fell > -45, `fell ${fell.toFixed(1)} dB in 2.5 s`);     // 60 dB in 5 s
});
