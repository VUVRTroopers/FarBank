import test from 'node:test';
import assert from 'node:assert/strict';
import { createPuzzler, GRADES, lineIn, measure, puzzleKey } from '../js/puzzles.js';
import { readPuzzle, Setter } from '../js/setter.js';
import { Solve } from '../js/solve.js';
import { HexGame, WOOD, STONE } from '../js/hex.js';
import { loadCoachJudge } from '../js/judge.js';

const judge = await loadCoachJudge(), P = createPuzzler({ judge });
const position = q => { const g = new HexGame({ n: q.n, swap: false }); for (const c of q.moves) assert.ok(g.play(c), `${c} can be played`); return g; };

test('the line between right and wrong falls in the widest gap, if there is a clear one', () => {
  assert.equal(lineIn([0.8, 0.75, 0.4, 0.3], 0.1, 3), (0.75 + 0.4) / 2);
  assert.equal(lineIn([0.8, 0.5, 0.45], 0.1, 3), 0.65);
  assert.equal(lineIn([0.8, 0.77, 0.74, 0.71, 0.68], 0.2, 3), 0, 'no clear line');
  assert.equal(lineIn([0.8, 0.78, 0.76, 0.2], 0.2, 2), 0, 'too many would count');
  assert.equal(lineIn([0.8], 0.1, 3), 0.4, 'one move alone');
  assert.equal(lineIn([], 0.1, 3), 0);
});

test('a move is the strongest, strong or weak', () => {
  const look = { value: 0.8, line: 0.6 };
  assert.deepEqual([0.8, 0.79, 0.7, 0.6, 0.59].map(w => measure(w, look)), ['best', 'best', 'strong', 'strong', 'weak']);
});

test('puzzles come at every kind of grade, open and with an answer', async () => {
  for (const grade of [1, 2, 3, 5, 7, 9, 10]) {
    const G = GRADES[grade], q = await P.make({ n: 7, grade }), g = position(q);
    assert.equal(q.n, 7); assert.equal(q.grade, grade);
    assert.equal(g.over, false); assert.equal(g.toMove, q.toMove);
    assert.equal(q.toEnd, !G.full);
    assert.equal(g.cells[q.look.best], 0, 'the answer is an open cell');
    const right = q.look.moves.filter(m => measure(m.w, q.look) !== 'weak');
    assert.ok(right.some(m => m.move === q.look.best) && right.length >= 1);
    const range = G.to || G.deep;
    if (range) assert.ok(q.find >= range[0] && q.find <= range[1], `${q.find} moves at grade ${grade}`);
    else assert.ok(q.find >= G.find[0] && q.find <= G.find[1]);
    assert.ok(q.look.moves.length > right.length || G.to, 'and there are wrong ones');
  }
});

test('one played to the end is won by the strongest moves, in as many as it says', async () => {
  for (const grade of [1, 2]) {
    const q = await P.make({ n: 7, grade }), g = position(q);
    let k = 0;
    for (; k < q.find && !g.over; k++) {
      const look = await P.look(7, g.cells, q.toMove, grade), m = look.moves.find(x => x.move === look.best);
      assert.ok(g.play(look.best));
      if (!g.over) assert.ok(g.play(m.reply), 'there is an answer');
    }
    assert.ok(g.over && g.winner === q.toMove, `won in ${k} of ${q.find}`);
  }
});

test('whatever counts on the way to a sure win gets closer to it', async () => {
  for (const grade of [1, 2]) {
    const q = await P.make({ n: 7, grade }), g = position(q);
    let left = q.look.left, moves = 0;
    while (!g.over && moves < 20) {
      const look = await P.look(7, g.cells, q.toMove, grade), right = look.moves.filter(m => measure(m.w, look) !== 'weak'), m = right[right.length - 1];
      assert.ok(look.left > 0 && look.left <= left, `${look.left} to go, from ${left}`);
      left = look.left; moves++;
      g.play(m.move);
      if (!g.over) g.play(m.reply);
    }
    assert.equal(g.winner, q.toMove);
    // always the slowest that counts (silver, at best a move behind the shortest), and still it gets there
    assert.ok(moves <= 2 * q.find + 2, `${moves} moves where ${q.find} would do`);
  }
});

test('a move that wins later is told from one that throws the win away', async () => {
  const q = await P.make({ n: 7, grade: 1 }), S = new Solve(q, { look: (...a) => P.look(...a), attempt: (...a) => P.attempt(...a) });
  const g = position(q), m = q.look.moves.find(x => x.move === q.look.best);
  for (const x of q.look.moves) { const v = await S.judge(Int8Array.from(g.cells), x.move); assert.ok(!v.still || v.verdict === 'weak'); }
  assert.equal((await S.judge(Int8Array.from(g.cells), m.move)).still, false);
});

// Play it as the player would who always finds the strongest move, against the answers it gives.
async function through(q, choose = ok => ok[0]) {
  const S = new Solve(q, { look: (...a) => P.look(...a), attempt: (...a) => P.attempt(...a) }), g = position(q);
  for (let k = 0; k < 30; k++) {
    const cells = Int8Array.from(g.cells), look = await S.ponder(cells), m = choose(look.moves.filter(x => measure(x.w, look) !== 'weak'));
    const left = S.left, v = await S.judge(cells, m.move);
    assert.notEqual(v.verdict, 'weak');
    assert.ok(g.play(m.move)); S.found(v.verdict);
    const home = S.home(g.cells);
    if (home) { for (const c of home) assert.ok(g.over || g.play(c), 'the way home can be played'); return { g, S, left }; }
    assert.ok(g.play(v.reply), 'there is an answer');
  }
  assert.fail('never home');
}

test('a win seen from further back is there, in as many moves as it says, and then builds itself', async () => {
  for (const [n, grade] of [[7, 3], [9, 4], [7, 6]]) {
    const q = await P.make({ n, grade }), { g, S } = await through(q);
    assert.ok(g.over && g.winner === q.toMove, 'won');
    assert.ok(S.marks.length <= q.find && S.marks.length >= q.find - 1, `${S.marks.length} moves where it says ${q.find}`);
    assert.ok(S.clean && S.left === 0);
  }
});

test('from V on one move wins, and the others that catch the eye do not', async () => {
  for (const grade of [5, 8]) {
    const q = await P.make({ n: 7, grade }), right = q.look.moves.filter(m => measure(m.w, q.look) !== 'weak'), wrong = q.look.moves.filter(m => !right.includes(m));
    assert.equal(right.length, 1);
    assert.ok(wrong.length >= 2 && wrong.every(m => m.w < 0.65), wrong.map(m => m.w.toFixed(2)).join(' '));
  }
});

test('those made before the grades changed are not used', () => {
  const q = made(), cells = new Int8Array(49); cells[0] = WOOD; cells[48] = STONE;
  const kept = d => ({ getItem: () => JSON.stringify(d), setItem() {} }), hand = [{ ...q, key: puzzleKey(7, cells) }];
  assert.equal(new Setter(kept({ known: [], hand })).has(7, 9), false);
  assert.equal(new Setter(kept({ grading: 2, known: [], hand })).has(7, 9), true);
});

test('one already known is not set again', async () => {
  const q = await P.make({ n: 7, grade: 1 }), next = await P.make({ n: 7, grade: 1, known: [q.key] });
  assert.notEqual(next.key, q.key);
  assert.equal(q.key, puzzleKey(7, position(q).cells));
});

test('a puzzle kept for later is read back whole, or not at all', async () => {
  const q = JSON.parse(JSON.stringify(await P.make({ n: 7, grade: 6 })));
  assert.deepEqual(readPuzzle(q), q);
  assert.equal(readPuzzle({ ...q, toMove: 3 - q.toMove }).toMove, q.toMove, 'whose turn it is follows from the pieces');
  const spoilt = [null, {}, { ...q, n: 8 }, { ...q, grade: 11 }, { ...q, moves: [...q.moves, q.moves[0]] }, { ...q, find: 0 },
    { ...q, look: { ...q.look, best: q.moves[0] } }, { ...q, look: { ...q.look, line: 'x' } }, { ...q, look: { ...q.look, moves: [] } }];
  spoilt.forEach((s, i) => assert.equal(readPuzzle(s), null, `spoilt ${i}`));
});

// a puzzle to order: on an empty 7×7 with one piece each, 24 is the answer, 25 as good as, 10 is not
const made = () => ({
  n: 7, grade: 9, moves: [0, 48], toMove: WOOD, toEnd: false, find: 2,
  look: { value: 0.7, line: 0.6, best: 24, left: 0, moves: [{ move: 24, w: 0.7, reply: 30 }, { move: 25, w: 0.62, reply: 31 }, { move: 10, w: 0.3, reply: 24 }, { move: 12, w: 0.2, reply: 33 }] },
});
const setter = { looked: 0, tried: 0, look() { this.looked++; return Promise.resolve(made().look); }, attempt(n, cells, p, move) { this.tried++; return Promise.resolve({ move, w: 0.1, reply: 40 }); } };

test('a move is measured, and its answer kept back where it would tell', async () => {
  const S = new Solve(made(), setter), cells = S.start();
  assert.equal(cells[0], WOOD); assert.equal(cells[48], STONE);
  assert.deepEqual(await S.judge(cells, 24), { verdict: 'best', reply: 30, best: 24, tells: false, still: false });
  assert.equal((await S.judge(cells, 25)).verdict, 'strong');
  assert.deepEqual(await S.judge(cells, 10), { verdict: 'weak', reply: 24, best: 24, tells: true, still: false });
  assert.deepEqual(await S.judge(cells, 12), { verdict: 'weak', reply: 33, best: 24, tells: false, still: false });
  assert.deepEqual(await S.judge(cells, 20), { verdict: 'weak', reply: 40, best: 24, tells: false, still: false });
  await S.judge(cells, 20);
  assert.equal(setter.tried, 1, 'one tried before is remembered');
});

test('the marks tell how each move was found', async () => {
  const S = new Solve(made(), setter), cells = S.start();
  assert.equal(S.found('strong'), 'strong'); assert.equal(S.clean, true); assert.equal(S.done, false);
  S.missed(); assert.equal(S.found('best'), 'late');
  assert.equal(S.done, true); assert.equal(S.clean, false);
  const T = new Solve(made(), setter);
  const spots = await T.nudge(cells);
  assert.ok(spots.includes(24) && spots.length === 4 && !spots.includes(25), 'a few to look at, and no second right one');
  assert.equal(T.trouble, 'nudged');
  T.trouble = 'shown'; T.missed(); assert.equal(T.found('best'), 'shown');
});

test('a clean solve leads on to the next stage, and the Summit is the end of the trail', () => {
  const at = (grade, ...marks) => { const S = new Solve({ ...made(), grade }, setter); S.marks.push(...marks); return S.harder; };
  for (let k = 1; k < GRADES.length - 1; k++) assert.equal(at(k, 'best').name, GRADES[k + 1].name);
  assert.equal(at(GRADES.length - 1, 'best', 'strong'), null);
  assert.equal(at(GRADES.length - 1, 'weak'), null);
  assert.equal(at(1, 'best', 'weak'), null);
});

test('the menu names the ten stages of the trail as the game does', async () => {
  const { readFileSync } = await import('node:fs'), html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const names = GRADES.slice(1).map(g => g.name);
  assert.equal(names.length, 10); assert.equal(new Set(names).size, 10);
  names.forEach((name, k) => assert.ok(html.includes(`${name}, ${k + 1} of 10`), name));
});
