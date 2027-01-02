import test from 'node:test';
import assert from 'node:assert/strict';
import { LADDERS } from '../js/ladder-set.js';
import { drillsFor, setUp, way as wayHome, WAYS } from '../js/drills.js';
import { createPuzzler, GRADES, puzzleKey, measure } from '../js/puzzles.js';
import { createReader } from '../js/ahead.js';
import { readPuzzle } from '../js/setter.js';
import { Solve } from '../js/solve.js';
import { explain } from '../js/reasons.js';
import { loadCoachJudge } from '../js/judge.js';
import { HexGame, winningPath, WOOD, STONE } from '../js/hex.js';

const all = Object.entries(LADDERS).flatMap(([n, by]) => Object.keys(by).flatMap(grade => drillsFor(Number(n), Number(grade)).map(text => ({ n: Number(n), grade: Number(grade), text }))));
const some = Object.values(Object.groupBy(all, d => `${d.n}:${d.grade}`)).map(list => list[Math.floor(Math.random() * list.length)]);     // one of each size and stage

test('there are ladders for every size of board, and each is written whole', () => {
  for (const n of [7, 9, 11, 13]) assert.ok(all.filter(d => d.n === n).length >= 12, `${n}: ${all.filter(d => d.n === n).length}`);
  const keys = new Set();
  for (const { n, grade, text } of all) {
    assert.ok(GRADES[grade].deep, `stage ${grade}`);
    assert.match(text, /^([0-9a-z]{4})+[0-9a-z]{2}$/);            // a deck and a tower in turn, and one tower more
    for (let way = 0; way < WAYS; way++) {
      const { cells, moves, toMove } = setUp(n, text, way), g = new HexGame({ n, swap: false });
      for (const c of moves) assert.ok(g.play(c), `${text} can be built`);
      assert.deepEqual([...g.cells], [...cells]);
      assert.equal(g.toMove, toMove);
      assert.equal(toMove, way < 2 ? WOOD : STONE);
      assert.equal(winningPath(cells, n, WOOD) || winningPath(cells, n, STONE), null);
      keys.add(puzzleKey(n, cells));
    }
  }
  assert.equal(keys.size, all.length * WAYS, 'no two are the same');
});

// (whether it is the only one is gone into by tools/ladders/collect.mjs verify, which takes a good while)
test('the move that wins is a ladder, and the same whichever way it is turned', () => {
  for (const { n, text } of some) {
    const R = createReader(n), won = [];
    for (let way = 0; way < WAYS; way++) {
      const { cells, toMove: p } = setUp(n, text, way), w = wayHome(R, cells, p);
      assert.ok(w, `${text} on ${n}, way ${way}`);
      assert.equal(explain(cells, n, p, w.move).kind, 'ladder');
      const t = way >= 2 ? (w.move % n) * n + Math.floor(w.move / n) : w.move;
      won.push(way % 2 ? n * n - 1 - t : t);
    }
    assert.equal(new Set(won).size, 1, 'the same move each time');
  }
});

test('no other move wins', () => {
  const { n, text } = all.filter(d => d.n === 7)[Math.floor(Math.random() * all.filter(d => d.n === 7).length)], R = createReader(n), { cells } = setUp(n, text);
  assert.equal([...cells.keys()].filter(i => !cells[i] && (R.after(cells, WOOD, i, 6, 500) || R.tied.after(cells, WOOD, i, 6, 1500))).length, 1, text);
});

test('they come up in Training, are kept for later, and play through to the end', async () => {
  const P = createPuzzler({ judge: await loadCoachJudge() }), real = Math.random, n = 9, grade = [5, 6, 7, 8].find(k => drillsFor(9, k).length);
  let q;
  Math.random = () => real() * 0.2;            // now is the time for one
  try { q = await P.make({ n, grade }); } finally { Math.random = real; }
  assert.ok(q.drill && q.toEnd && q.find > 1);
  assert.equal(q.look.moves.filter(m => measure(m.w, q.look) !== 'weak').length, 1);
  assert.deepEqual(readPuzzle(JSON.parse(JSON.stringify(q))), q);
  const S = new Solve(q, { look: async (...a) => P.look(...a), attempt: async (...a) => P.attempt(...a) }), g = new HexGame({ n, swap: false });
  for (const c of q.moves) g.play(c);
  for (let k = 0; k < 12 && !g.over; k++) {
    const { best } = await S.at(g.cells), v = await S.judge(g.cells, best);
    assert.equal(v.verdict, 'best');
    g.play(best); S.found(v.verdict);
    const rest = S.home(g.cells);
    if (rest) { rest.forEach(c => assert.ok(g.play(c))); break; }
    if (!g.over) assert.ok(g.play(v.reply), 'an answer that can be built');
  }
  assert.equal(g.winner, q.toMove);
  assert.ok(S.clean);
});

test('no ladder comes back, turned about or not, while there are others', async () => {
  const P = createPuzzler(), real = Math.random, n = 7, grade = [5, 6, 7, 8].find(k => drillsFor(7, k).length > 3), known = [], met = new Set();
  const which = key => drillsFor(n, grade).find(text => Array.from({ length: WAYS }, (_, way) => puzzleKey(n, setUp(n, text, way).cells)).includes(key));
  for (let k = 0; k < 4; k++) {
    let q;
    Math.random = () => real() * 0.2;
    try { q = await P.make({ n, grade, known }); } finally { Math.random = real; }
    assert.ok(q.drill && !known.includes(q.key));
    known.push(q.key); met.add(which(q.key));
  }
  assert.equal(met.size, 4);
});

test('whichever way it is turned, a ladder is never over sooner than its stage asks', async () => {
  const P = createPuzzler({ judge: await loadCoachJudge() });
  let made = 0;
  for (const text of drillsFor(7, 7)) for (let way = 0; way < WAYS; way++) {
    const q = await P.drilled(7, 7, setUp(7, text, way));
    if (q) { made++; assert.ok(q.find >= GRADES[7].deep[0], `${text} turned ${way}: ${q.find}`); }
  }
  assert.ok(made >= 30);
});
