import test from 'node:test';
import assert from 'node:assert/strict';
import { Hurry, urgency } from '../js/hurry.js';

const run = (h, p, from, to, step = 16) => { const out = []; for (let ms = from; ms > to; ms -= step) { const w = h.tell(p, ms); if (w) out.push(`${w.kind}${w.s}`); } return out; };

test('a clock warns once at a minute, once at thirty seconds, and each second of the last ten', () => {
  assert.deepEqual(run(new Hurry(), 1, 65000, -500), ['minute60', 'half30', ...[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map(s => `second${s}`)]);
});

test('each player is warned on their own clock, and a turn ending does not bring a warning back', () => {
  const h = new Hurry();
  assert.deepEqual(run(h, 1, 61000, 50000), ['minute60']);
  assert.deepEqual(run(h, 2, 61000, 50000), ['minute60']);
  assert.deepEqual(run(h, 1, 50000, 40000), []);
});

test('a game picked up late does not repeat old warnings, and a jump gives only the latest', () => {
  const h = new Hurry();
  assert.deepEqual(run(h, 1, 45000, 40000), []);
  h.tell(2, 70000);
  assert.equal(h.tell(2, 20000).kind, 'half');
  h.reset();
  assert.equal(h.tell(2, 20000), null);
});

test('urgency goes by the seconds on show', () => {
  assert.deepEqual([60001, 60000, 30001, 30000, 10001, 10000, 0].map(urgency), [0, 1, 1, 2, 2, 3, 3]);
});
