import test from 'node:test';
import assert from 'node:assert/strict';
import { write, read, pick } from '../js/stock.js';
import { STOCK } from '../js/stock-set.js';
import { readPuzzle, Setter } from '../js/setter.js';
import { GRADES, puzzleKey, measure } from '../js/puzzles.js';
import { createFinisher } from '../js/finish.js';
import { createReader } from '../js/ahead.js';
import { keeps } from '../js/drills.js';
import { HexGame, winningPath, WOOD, STONE } from '../js/hex.js';

const boardOf = q => { const c = new Int8Array(q.n * q.n); q.moves.forEach((x, i) => { c[x] = i % 2 ? STONE : WOOD; }); return c; };
const rights = q => q.look.moves.filter(m => measure(m.w, q.look) !== 'weak');
const all = Object.entries(STOCK).flatMap(([n, by]) => Object.entries(by).flatMap(([grade, kinds]) => kinds.flatMap((texts, drill) => texts.split(' ').filter(Boolean).map(text => ({ n: Number(n), grade: Number(grade), drill: !!drill, text })))));
const some = Object.values(Object.groupBy(all, e => `${e.n}:${e.grade}:${e.drill}`)).flatMap(list => [0, 1].map(() => list[Math.floor(Math.random() * list.length)]));

test('every stage of the two big boards has a stock to last, for either side', () => {
  for (const n of [11, 13]) for (let grade = 1; grade < GRADES.length; grade++) {
    const own = all.filter(e => e.n === n && e.grade === grade), plain = own.filter(e => !e.drill);
    assert.ok(plain.length >= 24, `${n}x${n} ${GRADES[grade].name}: ${plain.length}`);
    for (const p of [WOOD, STONE]) assert.ok(own.filter(e => read(n, grade, e.text).toMove === p).length >= own.length / 5, `${n}x${n} ${GRADES[grade].name}, for either side`);
  }
});

test('each one reads back whole both ways round, and no two are the same', () => {
  const keys = new Set();
  for (const { n, grade, drill, text } of all) for (const turned of [false, true]) {
    const q = read(n, grade, text, { drill, turned }), cells = boardOf(q), G = GRADES[grade], g = new HexGame({ n, swap: false });
    assert.deepEqual(readPuzzle(q), q);
    for (const c of q.moves) assert.ok(g.play(c));
    assert.equal(g.toMove, q.toMove);
    assert.ok(!winningPath(cells, n, WOOD) && !winningPath(cells, n, STONE));
    assert.equal(q.look.best, q.look.moves[0].move);
    assert.ok(rights(q).some(m => m.move === q.look.best));
    assert.ok(rights(q).length <= G.fits + (G.full ? 1 : 0), `${rights(q).length} moves do`);
    if (G.to) assert.ok(q.toEnd && q.find >= G.to[0] && q.find <= G.to[1]);
    else if (G.deep) assert.ok(q.toEnd && (drill || (q.find >= G.deep[0] && q.find <= G.deep[1])), `${G.name} is ${q.find} deep`);
    else assert.ok(!q.toEnd && q.find >= G.find[0] && q.find <= G.find[1]);
    assert.ok(q.moves.length <= n * n * 0.45, 'not too crowded to take in');
    keys.add(q.key);
    assert.equal(q.key, puzzleKey(n, cells));
    if (!turned) assert.equal(write(q), text);
  }
  assert.equal(keys.size, all.length * 2);
});

// (all of them are gone over, much harder, by tools/positions/compose.mjs verify, which takes a good while)
test('the move it asks for wins, and where only one does the others it knows of do not', () => {
  for (const { n, grade, drill, text } of some) {
    const G = GRADES[grade], q = read(n, grade, text, { drill, turned: Math.random() < 0.5 }), cells = boardOf(q), p = q.toMove, F = createFinisher(n), R = createReader(n);
    if (G.to) { const home = F.finish(cells, p); assert.ok(home && home.sure.includes(q.look.best) && home.left + 1 === q.find); }
    if (!G.deep) continue;
    const wins = (i, depth) => (drill ? keeps(R, cells, p, i, depth) : R.after(cells, p, i, depth, 20000));
    assert.ok(wins(q.look.best, q.find - 1), `${G.name}: ${text}`);
    if (G.fits === 1) for (const m of q.look.moves.slice(1)) assert.ok(!wins(m.move, q.find - 1), `${G.name}: ${m.move} of ${text}`);
  }
});

const few = grade => { const texts = all.filter(e => e.n === 13 && e.grade === grade && !e.drill).slice(0, 3).map(e => e.text); return { 13: { [grade]: [texts.join(' ')] } }; };

test('each comes up once, and once more turned round, and then there are no more', async () => {
  const stock = few(4), known = [], first = new Set();
  for (let k = 0; k < 6; k++) {
    const q = await pick(13, 4, known, stock);
    assert.ok(q && !known.includes(q.key));
    known.push(q.key);
    if (k < 3) first.add([q, { ...q, moves: q.moves.map(c => 168 - c) }].map(x => puzzleKey(13, boardOf(x))).sort().join());
  }
  assert.equal(first.size, 3, 'all of them, before any comes again turned round');
  assert.equal(await pick(13, 4, known, stock), null);
  assert.equal(await pick(7, 4, [], stock), null);
  assert.equal(await pick(13, 5, [], stock), null);
});

test('the setter takes from the stock at once, and has more made when it is used up', async () => {
  const kept = {}, store = { getItem: k => kept[k] ?? null, setItem(k, v) { kept[k] = v; } }, S = new Setter(store, few(6)), seen = new Set();
  let asked = 0;
  S.ask = async (what, { n, grade, known }) => { asked++; assert.equal(what, 'make'); assert.equal(known.length, 6); return { n, grade, key: 'fresh' }; };
  for (let k = 0; k < 6; k++) seen.add((await S.take(13, 6)).key);
  assert.equal(seen.size, 6); assert.equal(asked, 0);
  assert.equal((await S.take(13, 6)).key, 'fresh'); assert.equal(asked, 1);
  const again = new Setter(store, few(6));
  again.ask = () => Promise.resolve({ key: 'fresh' });
  assert.equal((await again.take(13, 6)).key, 'fresh', 'and it is remembered on the next visit');
});

test('without a stock to be had they are made as ever', async () => {
  const S = new Setter({ getItem: () => null, setItem() {} }, { 13: { 4: ['zz broken'] } });
  S.ask = async () => ({ key: 'fresh' });
  assert.equal((await S.take(13, 4)).key, 'fresh');
});
