import test from 'node:test';
import assert from 'node:assert/strict';
import { Pace } from '../js/pace.js';

// A screen asking `hz` times a second from `from` on, for `s` seconds: how many pictures a second it got, and the longest wait.
function run(pace, hz, from, s, { brisk = false, jitter = 0, work = 0 } = {}) {
  let n = 0, last = from, longest = 0, t = from, k = 0;
  while (t < from + s * 1000) {
    const now = t + (jitter ? Math.sin(k * 12.9) * jitter : 0);
    if (pace.due(now, brisk)) { n++; longest = Math.max(longest, now - last); last = now; if (work > 1000 / hz) t += (Math.ceil(work * hz / 1000) - 1) * 1000 / hz; }
    t += 1000 / hz; k++;
  }
  return { rate: n / s, longest };
}
const near = (got, want, what) => assert.ok(Math.abs(got - want) <= want * 0.08 + 0.5, `${what}: ${got}, not ${want}`);
const warm = (hz, options) => { const p = new Pace(0); run(p, hz, 0, 1, options); return p; };

test('about sixty a second in play, and thirty when left alone, evenly', () => {
  for (const [hz, play, rest] of [[30, 30, 30], [60, 60, 30], [75, 75, 37.5], [90, 45, 30], [120, 60, 30], [144, 72, 28.8], [165, 55, 33], [240, 60, 30]]) {
    for (const jitter of [0, 1]) {
      const p = warm(hz, { jitter }); p.stir(1000);
      const a = run(p, hz, 1000, 5, { jitter }); near(a.rate, play, `${hz} in play`); assert.ok(a.longest < 1000 / play + 1000 / hz / 2 + 2, `${hz}: steady in play`);
      run(p, hz, 6000, 3, { jitter }); assert.equal(p.resting, true);
      const b = run(p, hz, 9000, 10, { jitter }); near(b.rate, rest, `${hz} at rest`); assert.ok(b.longest < 1000 / rest + 1000 / hz / 2 + 2, `${hz}: steady at rest`);
    }
  }
});

test('a touch is answered with the very next picture', () => {
  for (const hz of [60, 120]) {
    const p = warm(hz); run(p, hz, 1000, 20); assert.equal(p.resting, true);
    p.stir(21000); near(run(p, hz, 21000, 2).rate, 60, `${hz} woken`);
  }
});

test('zooming and sliding get all the screen can show', () => near(run(warm(120), 120, 1000, 3, { brisk: true }).rate, 120, 'brisk'));

test('a device that is slow already is not held back below twenty', () => {
  for (const work of [20, 30, 45]) { const p = warm(60, { work }); run(p, 60, 1000, 10, { work }); assert.ok(run(p, 60, 11000, 10, { work }).rate >= 20 - 0.5, `${work} ms a picture`); }
});

test('after a while away, or a clock put back, there is a picture at once', () => {
  const p = warm(60); assert.equal(p.due(90000), true); assert.equal(p.due(50), true);
});
