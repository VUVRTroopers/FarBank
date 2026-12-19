import test from 'node:test';
import assert from 'node:assert/strict';
import { HexGame, WOOD, STONE, EMPTY, geometry, winningPath, cellName, parseCell, mirror } from '../js/hex.js';

test('geometry: neighbours are symmetric and edges are coded', () => {
  for (const n of [1, 2, 7, 11, 13]) {
    const g = geometry(n);
    for (let i = 0; i < n * n; i++) for (let k = 0; k < 6; k++) {
      const j = g.ring[i * 6 + k];
      if (j >= 0) assert.ok([...g.ring.slice(j * 6, j * 6 + 6)].includes(i), `n=${n} ${i}<->${j}`);
    }
    if (n > 1) {
      // left column touches the Woodsman edge, top row touches the Mason edge
      assert.ok([...g.ring.slice(n * 6, n * 6 + 6)].includes(-1));
      assert.ok([...g.ring.slice(1 * 6, 1 * 6 + 6)].includes(-2));
    }
  }
});

test('straight lines win for the right player', () => {
  const n = 7;
  const g = new HexGame({ n, swap: false });
  // Woodsman plays row 3 left→right, Mason plays row 0 (harmless).
  for (let c = 0; c < n; c++) {
    assert.ok(g.play(3 * n + c));
    if (g.over) break;
    assert.ok(g.play(0 * n + c));
  }
  assert.equal(g.winner, WOOD);
  assert.equal(g.reason, 'connect');
  assert.equal(g.path.length, n);
  assert.equal(g.path[0] % n, 0);
  assert.equal(g.path.at(-1) % n, n - 1);
});

test('mason wins top to bottom down a column', () => {
  const n = 5;
  const g = new HexGame({ n, swap: false });
  for (let r = 0; r < n; r++) {
    g.play(r * n + 0 === r * n ? r * n + 4 : 0); // wood: column 4 is fine as filler
    if (g.over) break;
    g.play(r * n + 2);
  }
  assert.equal(g.winner, STONE);
  assert.equal(g.path[0] < n, true);
  assert.equal(g.path.at(-1) >= n * (n - 1), true);
});

test('illegal moves are refused and the game stops at a win', () => {
  const g = new HexGame({ n: 3, swap: false });
  assert.equal(g.play(-1), null);
  assert.equal(g.play(9), null);
  assert.ok(g.play(4));
  assert.equal(g.play(4), null);
  assert.equal(g.toMove, STONE);
});

test('swap mirrors the opening and hands the move back', () => {
  const n = 11;
  const g = new HexGame({ n, swap: true });
  const a = parseCell(n, 'c2');            // row 1, col 2
  assert.ok(g.play(a));
  assert.ok(g.canSwap());
  const m = g.swap();
  assert.equal(m.to, mirror(n, a));
  assert.equal(cellName(n, m.to), 'b3');
  assert.equal(g.cells[a], EMPTY);
  assert.equal(g.cells[m.to], STONE);
  assert.equal(g.toMove, WOOD);
  assert.equal(g.canSwap(), false);
  g.undo();
  assert.equal(g.cells[a], WOOD);
  assert.equal(g.cells[m.to], EMPTY);
  assert.equal(g.toMove, STONE);
  // swapping a centre stone lands on itself
  const g2 = new HexGame({ n, swap: true });
  const ctr = 5 * n + 5;
  g2.play(ctr); g2.swap();
  assert.equal(g2.cells[ctr], STONE);
});

test('no swap without the rule, or after move two', () => {
  const g = new HexGame({ n: 7, swap: false });
  g.play(10);
  assert.equal(g.canSwap(), false);
  const h = new HexGame({ n: 7, swap: true });
  h.play(10); h.play(11);
  assert.equal(h.canSwap(), false);
});

test('every full board has exactly one winner (the Hex theorem)', () => {
  let seed = 12345;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
  for (const n of [2, 5, 8, 11, 13]) for (let t = 0; t < 400; t++) {
    const cells = new Int8Array(n * n).map(() => (rnd() < 0.5 ? WOOD : STONE));
    const w = winningPath(cells, n, WOOD), s = winningPath(cells, n, STONE);
    assert.ok(!!w !== !!s, `n=${n} trial ${t}`);
    const path = w || s, p = w ? WOOD : STONE;
    for (let k = 1; k < path.length; k++) {
      const a = path[k - 1], b = path[k];
      const g = geometry(n);
      assert.ok([...g.ring.slice(a * 6, a * 6 + 6)].includes(b), 'path is contiguous');
      assert.equal(cells[b], p);
    }
  }
});

test('notation round-trips and saved games reload', () => {
  for (const n of [7, 11, 19]) for (let i = 0; i < n * n; i++) assert.equal(parseCell(n, cellName(n, i)), i);
  assert.equal(parseCell(11, 'z9'), -1);
  assert.equal(parseCell(11, 'a12'), -1);
  const g = new HexGame({ n: 9, swap: true });
  g.play(parseCell(9, 'e5')); g.swap(); g.play(parseCell(9, 'c3')); g.play(parseCell(9, 'd7'));
  const copy = HexGame.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
  assert.deepEqual([...copy.cells], [...g.cells]);
  assert.equal(copy.toMove, g.toMove);
  assert.equal(HexGame.fromJSON({ n: 9, moves: ['e5', 'e5'] }), null);
  const r = new HexGame({ n: 7 }); r.play(3); r.resign(STONE);
  const r2 = HexGame.fromJSON(r.toJSON());
  assert.equal(r2.winner, WOOD); assert.equal(r2.reason, 'resign');
});

test('undo after a win clears the result', () => {
  const n = 3, g = new HexGame({ n, swap: false });
  g.play(0); g.play(3); g.play(1); g.play(4); g.play(2);
  assert.equal(g.winner, WOOD);
  g.undo();
  assert.equal(g.winner, EMPTY);
  assert.equal(g.path, null);
  assert.equal(g.toMove, WOOD);
});

test('cellsAt replays history including a swap', () => {
  const n = 5, g = new HexGame({ n, swap: true });
  g.play(1); g.swap(); g.play(12);
  assert.equal(g.cellsAt(1)[1], WOOD);
  assert.equal(g.cellsAt(2)[1], EMPTY);
  assert.equal(g.cellsAt(2)[mirror(n, 1)], STONE);
  assert.deepEqual([...g.cellsAt(3)], [...g.cells]);
});
