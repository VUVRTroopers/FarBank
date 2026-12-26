import test from 'node:test';
import assert from 'node:assert/strict';
import { ReedPlan, Shallows, REACH } from '../js/reedplan.js';

// A made-up river 16 long: cliff along z = 0, water beyond it; tall reeds may not stand where x > 12.
function river({ view = () => true } = {}) {
  const S = new Shallows({ nx: 115, nz: 36, X0: 0, Z0: -0.5, step: 0.14 });
  for (let k = 0; k < S.shore.length; k++) {
    const x = S.x(k), z = S.z(k);
    if (z <= 0) continue;
    S.shore[k] = z; S.open[k] = x > 12 ? 1 : 2; S.view[k] = view(x, z) ? 1 : 0;
  }
  return S;
}
const SEEDS = Array.from({ length: 60 }, (_, i) => i * 7919 + 1);
const plans = opts => SEEDS.map(seed => { const p = new ReedPlan(river(opts), seed); p.grow(p.room()); return p; });

test('a few beds, apart from each other, never a fringe', () => {
  for (const p of plans()) {
    assert.ok(p.beds.length >= 2 && p.beds.length <= 6, `${p.beds.length} beds`);
    for (const a of p.beds) for (const b of p.beds) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 0.7);
    const shoots = p.beds.reduce((n, b) => n + b.shoots.length, 0);
    assert.ok(shoots <= 100, `${shoots} shoots`);
  }
});

test('every shoot stands in the shallows, clear of the others, and short where it must be', () => {
  for (const p of plans()) for (const b of p.beds) for (const [i, s] of b.shoots.entries()) {
    const d = p.water.depth(s.x, s.z);
    assert.ok(d > 0 && d < REACH + 0.15, `depth ${d}`);
    if (s.x > 12.2) assert.ok(s.tall <= 0.58);
    for (const q of b.shoots.slice(0, i)) assert.ok(Math.hypot(q.x - s.x, q.z - s.z) >= 0.115);
  }
});

test('half of each bed is up at the start and the rest by the time the board is half full', () => {
  for (const p of plans()) for (const b of p.beds) {
    const up = b.shoots.filter(s => s.birth === 0).length;
    assert.ok(up >= 1 && up >= b.shoots.length * 0.4 && up <= Math.ceil(b.shoots.length * 0.6) + 1);
    assert.ok(b.shoots.every(s => s.birth <= 1));
  }
});

test('lily pads float clear of the reeds and of each other', () => {
  let pads = 0;
  for (const p of plans()) for (const b of p.beds) for (const [i, a] of b.pads.entries()) {
    pads++;
    assert.ok(p.water.shore[p.water.at(a.x, a.z)] >= 0.16);
    for (const s of b.shoots) assert.ok(Math.hypot(s.x - a.x, s.z - a.z) >= a.r + 0.05);
    for (const q of b.pads.slice(0, i)) assert.ok(Math.hypot(q.x - a.x, q.z - a.z) >= (q.r + a.r) * 0.9);
  }
  assert.ok(pads > SEEDS.length * 3);
});

test('no two games alike, and the same seed grows the same beds', () => {
  const key = seed => { const p = new ReedPlan(river(), seed); p.grow(5); return JSON.stringify(p.beds.map(b => [b.x, b.z, b.shoots.length])); };
  assert.equal(new Set(SEEDS.map(key)).size, SEEDS.length);
  assert.equal(key(42), key(42));
});

test('beds start only where they can be seen, and a turned view adds more without moving the old', () => {
  for (const seed of SEEDS) {
    const w = river({ view: x => x < 6 }), p = new ReedPlan(w, seed);
    p.grow(3);
    assert.ok(p.beds.length && p.beds.every(b => b.shoots[0].x < 6.1));
    const was = JSON.stringify(p.beds), n = p.beds.length;
    for (let k = 0; k < w.view.length; k++) w.view[k] = w.shore[k] > 0 && w.x(k) > 8 ? 1 : 0;
    p.grow(3);
    assert.equal(JSON.stringify(p.beds.slice(0, n)), was);
    assert.ok(p.beds.length > n && p.beds.slice(n).every(b => b.shoots[0].x > 7.9));
  }
});
