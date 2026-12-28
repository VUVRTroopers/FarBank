import test from 'node:test';
import assert from 'node:assert/strict';
import { laddersOn } from '../js/ladders.js';
import { explain, critique } from '../js/reasons.js';
import { cellName, neighbours, WOOD, STONE } from '../js/hex.js';

const at = (n, s) => (Number(s.slice(1)) - 1) * n + s.charCodeAt(0) - 97;
const board = (n, wood, stone) => {
  const cells = new Int8Array(n * n);
  for (const s of wood.split(' ')) cells[at(n, s)] = WOOD;
  for (const s of stone.split(' ')) cells[at(n, s)] = STONE;
  return cells;
};
const names = (n, list) => list.map(i => cellName(n, i)).join(' ');
// the same position with the sides changed over, or the board turned half round
const swapped = (n, cells) => cells.map((_, i) => { const v = cells[(i % n) * n + Math.floor(i / n)]; return v ? 3 - v : 0; });
const turned = cells => Int8Array.from(cells).reverse();

// The Woodsman to move. Running along the far bank from f2 comes to grief at f5; f4 first is the only way to win.
const n = 7, wood = 'd2 e2 f2 c4 b6', stone = 'g1 g2 f5 e6 f7';

test('a ladder is run to its end', () => {
  const [r, ...rest] = laddersOn(n).all(board(n, wood, stone), WOOD);
  assert.equal(rest.length, 0);
  assert.deepEqual([cellName(n, r.head), names(n, r.path), r.steps, r.home, cellName(n, r.end)], ['f2', 'f3 g3 f4 g4', 2, false, 'f5']);
  // with a piece of its own to run to, further along
  const [w] = laddersOn(9).all(board(9, 'h2 h6', 'i1 i2'), WOOD);
  assert.ok(w.home);
  assert.deepEqual([cellName(9, w.head), cellName(9, w.on), names(9, w.path)], ['h2', 'h6', 'h3 i3 g5']);      // g5 hangs on to both, two ways each
});

test('ladders look the same from every side', () => {
  const cells = board(n, wood, stone), L = laddersOn(n), [r] = L.all(cells, WOOD);
  const [t] = L.all(turned(cells), WOOD), [s] = L.all(swapped(n, cells), STONE);
  assert.deepEqual(t.path, r.path.map(i => n * n - 1 - i));
  assert.deepEqual(s.path, r.path.map(i => (i % n) * n + Math.floor(i / n)));
  assert.deepEqual([t.home, s.home], [false, false]);
});

test('no ladder where there is a way down, or nothing in the way', () => {
  const L = laddersOn(n);
  assert.equal(L.all(board(n, 'f3', 'a1'), WOOD).length, 0);
  assert.equal(L.all(board(n, 'f3', 'g3'), WOOD).length, 0);      // it can still drop on the other side
  assert.equal(L.all(board(n, 'e3', 'a1'), WOOD).length, 0);
});

// One leg of the way on a small board, solved outright: can p join `head` to that edge?
function solver(size, p, head, far) {
  const known = new Map(), home = cells => {
    const seen = new Set([head]), todo = [head];
    while (todo.length) {
      const i = todo.pop();
      if ((p === WOOD ? i % size : Math.floor(i / size)) === (far ? size - 1 : 0)) return true;
      for (const j of neighbours(size, i)) if (cells[j] === p && !seen.has(j)) { seen.add(j); todo.push(j); }
    }
    return false;
  };
  return function gets(cells, toMove) {
    if (home(cells)) return true;
    const key = cells.join('') + toMove;
    if (known.has(key)) return known.get(key);
    let good = toMove !== p, any = false;
    for (let i = 0; i < cells.length; i++) {
      if (cells[i]) continue;
      any = true;
      cells[i] = toMove;
      const g = gets(cells, 3 - toMove);
      cells[i] = 0;
      if (g === (toMove === p)) { good = g; break; }
    }
    known.set(key, any && good);
    return any && good;
  };
}

test('what it says of a ladder is so, on boards small enough to solve', () => {
  const size = 5, L = laddersOn(size);
  let seed = 11, found = 0, proved = 0, held = 0;
  const rand = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  for (let k = 0; k < 900 && found < 120; k++) {
    const cells = new Int8Array(size * size);
    for (let j = 0; j < 13;) { const i = Math.floor(rand() * size * size); if (!cells[i]) cells[i] = 1 + j++ % 2; }
    for (const p of [WOOD, STONE]) for (const r of L.all(cells, p)) {
      found++;
      const gets = solver(size, p, r.head, r.far);
      if (L.gets(cells, r)) { proved++; assert.ok(gets(cells, p), 'it gets home if it says so'); }
      if (L.held(cells, r)) { held++; assert.ok(gets(cells, 3 - p), 'and is home if it says that'); }
      // every step has to be answered: left alone, it drops to the edge at once
      const now = Int8Array.from(cells);
      for (let j = 0; j + 1 < r.steps * 2; j += 2) {
        now[r.path[j]] = p; now[r.path[j + 1]] = p;
        assert.ok(gets(now, 3 - p), 'a step left unanswered brings it home');
        now[r.path[j + 1]] = 3 - p;
      }
      if (r.home) { now[r.path[r.path.length - 1]] = p; assert.ok(gets(now, 3 - p), 'the last move brings it home'); }
    }
  }
  assert.ok(found > 60 && proved > 10, `${found} ladders, ${proved} proved home, ${held} held`);
});

test('the coach sees why the piece ahead wins, and what is wrong with running too soon', () => {
  const cells = board(n, wood, stone);
  const ahead = explain(cells, n, WOOD, at(n, 'f4'));
  assert.deepEqual([ahead.kind, ahead.name, ahead.facts.a, ahead.facts.end], ['ladder', 'ladderAhead', 'f2', 'f5']);
  assert.equal(names(n, ahead.run.path), 'f3');
  const slip = critique(cells, n, WOOD, at(n, 'f3'), at(n, 'f4'));
  assert.equal(slip.kind, 'ladder');
  assert.match(slip.text, /f5/);
  assert.equal(names(n, slip.run.path), 'f3 g3 f4 g4');
  // and the same for the Mason
  const other = explain(swapped(n, cells), n, STONE, at(n, 'd6'));
  assert.equal(other.name, 'ladderAhead');
  assert.equal(other.facts.edge, 'falls');
  // left out on request, for speed
  assert.equal(explain(cells, n, WOOD, at(n, 'f4'), { ladders: false }).kind, 'edge');
});

test('running, keeping pace and stopping a ladder', () => {
  const size = 9;
  const on = explain(board(size, 'h2 h6 a5', 'i1 i2 a9'), size, WOOD, at(size, 'h3'));
  assert.deepEqual([on.name, on.facts.a, on.facts.b], ['ladderHome', 'h2', 'h6']);
  assert.ok(on.run.home);
  const stop = explain(board(size, 'h2 h6 a5', 'i1 i2 a9'), size, STONE, at(size, 'h4'));
  assert.deepEqual([stop.name, stop.facts.a, stop.facts.b], ['ladderStop', 'h2', 'h6']);
  const follow = explain(board(n, `${wood} f3`, stone), n, STONE, at(n, 'g3'));
  assert.deepEqual([follow.name, follow.facts.a, follow.facts.end], ['ladderFollow', 'f3', 'f5']);
});

test('no ladder is spoken of where another reason is the true one', () => {
  // f4 joins the same pieces here, but the way home is already safe on the other side
  const cells = board(n, `${wood} f1`, 'g2 f5 e6 f7 a7');
  assert.notEqual(explain(cells, n, WOOD, at(n, 'f4')).kind, 'ladder');
});
