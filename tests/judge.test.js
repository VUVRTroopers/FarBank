import test from 'node:test';
import assert from 'node:assert/strict';
import { createSearcher, asksJudge } from '../js/ai.js';
import { loadJudge, loadCoachJudge, plainJudge, unpack } from '../js/judge.js';
import { channels, blocks, weights } from '../js/judge-weights.js';
import * as coachs from '../js/coach-weights.js';
import { WOOD, STONE, EMPTY } from '../js/hex.js';

const judge = await loadJudge(), twin = plainJudge(unpack(weights, channels, blocks), channels, blocks);
const at = (n, r, c) => r * n + c;
// a scatter of stones from a seed, so a failure can be repeated
function scatter(n, count, seed) {
  const cells = new Int8Array(n * n);
  let x = seed;
  for (let k = 0; k < count; k++) {
    let i;
    do { x = (x * 1103515245 + 12345) & 0x7fffffff; i = (x >> 8) % (n * n); } while (cells[i]);
    cells[i] = k % 2 ? STONE : WOOD;
  }
  return cells;
}

test('the judge loads, and its plain JavaScript twin gives the same answers', () => {
  assert.ok(judge, 'the judge loaded');
  assert.equal(judge.slow, false, 'WebAssembly runs here');
  for (const n of [7, 9, 11, 13, 8]) {
    const a = new Float32Array(n * n), b = new Float32Array(n * n), view = Uint8Array.from(scatter(n, n, 7 + n));
    const va = judge.run(n, view, a), vb = twin.run(n, view, b);
    assert.ok(Math.abs(va - vb) < 1e-3, `${n}: ${va} and ${vb}`);
    for (let i = 0; i < n * n; i++) assert.ok(Math.abs(a[i] - b[i]) < 1e-2, `${n}, cell ${i}: ${a[i]} and ${b[i]}`);
  }
});

test('the coach has a judge of its own, and its twin agrees with it', async () => {
  const own = await loadCoachJudge(), pair = plainJudge(unpack(coachs.weights, coachs.channels, coachs.blocks), coachs.channels, coachs.blocks);
  assert.notEqual(own, judge);
  assert.equal(await loadCoachJudge(), own, 'fetched once');
  let apart = 0;
  for (const n of [7, 9, 11, 13]) {
    const a = new Float32Array(n * n), b = new Float32Array(n * n), view = Uint8Array.from(scatter(n, 2 * n, 21 + n));
    const v = own.run(n, view, a);
    assert.ok(Math.abs(v - pair.run(n, view, b)) < 1e-3);
    for (let i = 0; i < n * n; i++) assert.ok(Math.abs(a[i] - b[i]) < 1e-2);
    apart += Math.abs(v - judge.run(n, view, b));
  }
  assert.ok(apart > 1e-3, 'it learned something different');
});

test('the judge can tell who stands better, from either side', () => {
  const n = 11, view = new Uint8Array(n * n), hunches = new Float32Array(n * n);
  // a line along the middle row, joining left to right, two cells short
  for (let c = 0; c < n - 2; c++) view[at(n, 5, c)] = 1;
  for (const [r, c] of [[2, 3], [8, 2], [3, 7], [7, 7], [9, 5], [1, 5], [8, 8]]) view[at(n, r, c)] = 2;
  assert.ok(judge.run(n, view, hunches) > 0.9, 'nearly across: winning');
  const lost = view.map(v => (v ? 3 - v : 0));
  const flipped = new Uint8Array(n * n);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) flipped[at(n, r, c)] = lost[at(n, c, r)];
  assert.ok(judge.run(n, flipped, hunches) < 0.35, 'the same seen from the other side: losing');
});

test('every level asks the judge, and so does the coach', () => {
  for (const n of [7, 9, 11, 13]) for (const level of [1, 5, 10, 'hint', 'coach']) assert.equal(asksJudge(level, n), true);
  assert.equal(asksJudge('nobody', 13), false);
  for (const n of [15, 19]) for (const level of [1, 10, 'hint', 'coach']) assert.equal(asksJudge(level, n), false, 'an opened record can be bigger than the judge has room for');
});

test('all ten levels play legal moves on every board, with the judge or without it', () => {
  for (const n of [7, 9, 11, 13]) {
    const s = createSearcher(n), cells = scatter(n, 8, 3 + n);
    for (let level = 1; level <= 9; level++) for (const j of [judge, null]) {
      const job = s.start({ cells, toMove: WOOD, level, judge: j }), t0 = performance.now();
      while (!job.done && performance.now() - t0 < 60) job.run(20);
      if (job.done) assert.equal(cells[job.result.move], EMPTY, `level ${level} on ${n}`);
    }
  }
});

test('only the first level may overlook that you are about to win, and none its own win', () => {
  const n = 7, s = createSearcher(n), line = new Int8Array(n * n);
  for (let c = 0; c < n - 1; c++) line[at(n, 3, c)] = WOOD;
  line[at(n, 4, 0)] = line[at(n, 2, 2)] = line[at(n, 2, n - 1)] = STONE;
  const plays = (toMove, level) => s.choose({ cells: line, toMove, level, judge }).move, gap = at(n, 3, n - 1);
  for (let level = 1; level <= 10; level++) assert.equal(plays(WOOD, level), gap, `level ${level} takes its win`);
  for (let level = 2; level <= 10; level++) for (let k = 0; k < 5; k++) assert.equal(plays(STONE, level), gap, `level ${level} blocks yours`);
});

for (const [name, j] of [['the judge', judge], ['its twin', twin]]) {
  test(`with ${name}, the search plays legal moves, takes wins and blocks them`, () => {
    for (const n of [11, 13]) {
      const s = createSearcher(n), cells = scatter(n, 10, 99 + n);
      for (const toMove of [WOOD, STONE]) {
        const job = s.start({ cells, toMove, level: 10, judge: j });
        const t0 = performance.now();
        while (!job.done && performance.now() - t0 < 200) job.run(50);
        assert.ok(job.done || job.iterations > 0);
        // a short look is enough for a study's shape
        const study = s.start({ cells, toMove, level: 'coach', study: true, judge: j });
        study.run(150);
        const r = study.stop().result;
        assert.equal(r.study, true);
        assert.equal(cells[r.best], EMPTY, 'its favourite is an empty cell');
        assert.ok(r.value >= 0 && r.value <= 1);
        assert.ok(r.moves.length > 0 && r.moves.every(m => cells[m.move] === EMPTY && m.w >= 0 && m.w <= 1 && m.n > 0));
      }
      const line = new Int8Array(n * n);
      for (let c = 0; c < n - 1; c++) line[at(n, 4, c)] = WOOD;
      line[at(n, 5, 0)] = line[at(n, 3, 2)] = STONE;
      line[at(n, 3, n - 1)] = STONE;
      assert.deepEqual([s.choose({ cells: line, toMove: WOOD, level: 10, judge: j }).move], [at(n, 4, n - 1)], 'wins');
      assert.equal(s.choose({ cells: line, toMove: STONE, level: 10, judge: j }).move, at(n, 4, n - 1), 'blocks');
    }
  });
}

test('without a judge, Master still plays on a big board', () => {
  const n = 11, s = createSearcher(n), cells = scatter(n, 8, 5), job = s.start({ cells, toMove: WOOD, level: 10 });
  while (!job.done) job.run(1e9);
  assert.equal(cells[job.result.move], EMPTY);
  assert.equal(job.result.judged, false);
});
