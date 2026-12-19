import test from 'node:test';
import assert from 'node:assert/strict';
import { createSearcher } from '../js/ai.js';
import { HexGame, WOOD, STONE, parseCell, cellName } from '../js/hex.js';

const place = (n, list) => { const g = new HexGame({ n, swap: false }); for (const t of list) g.play(parseCell(n, t)); return g; };

test('takes a win in one', () => {
  const n = 7;
  // Woodsman (to move) holds row 4 except g5
  const g = new HexGame({ n, swap: false });
  const wood = ['a5', 'b5', 'c5', 'd5', 'e5', 'f5'], stone = ['a1', 'b1', 'c1', 'd1', 'e1', 'f1'];
  for (let k = 0; k < 6; k++) { g.play(parseCell(n, wood[k])); g.play(parseCell(n, stone[k])); }
  const s = createSearcher(n);
  const r = s.choose({ cells: g.cells, toMove: g.toMove, level: 'journeyman' });
  assert.equal(r.reason, 'win');
  assert.ok(['g5', 'g4'].includes(cellName(n, r.move)), cellName(n, r.move));
});

test('blocks a single threat', () => {
  const n = 7;
  const g = new HexGame({ n, swap: false });
  // Mason holds column d rows 1..6; Woodsman scattered. Woodsman to move must block d7 (or c7? only d7/c7 connect)
  const stone = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6'], wood = ['a1', 'a3', 'g2', 'g4', 'b7', 'f6'];
  for (let k = 0; k < 6; k++) { g.play(parseCell(n, wood[k])); g.play(parseCell(n, stone[k])); }
  const s = createSearcher(n);
  const threats = s.winningCells(g.cells, STONE).map(i => cellName(n, i));
  const r = s.choose({ cells: g.cells, toMove: WOOD, level: 'journeyman' });
  if (threats.length === 1) assert.equal(cellName(n, r.move), threats[0]);
  assert.ok(threats.includes(cellName(n, r.move)), `${cellName(n, r.move)} not in ${threats}`);
});

test('opening and swap choices', () => {
  const n = 11, s = createSearcher(n);
  const empty = new Int8Array(n * n);
  const centre = s.choose({ cells: empty, toMove: WOOD, swapRule: false });
  assert.equal(centre.reason, 'opening');
  const fair = s.choose({ cells: empty, toMove: WOOD, swapRule: true });
  const i = fair.move, r = Math.floor(i / n), c = i % n;
  assert.equal(Math.min(r, c, n - 1 - r, n - 1 - c), 0, 'fair opening sits on the rim');
  const strong = new Int8Array(n * n); strong[parseCell(n, 'f6')] = WOOD;
  assert.equal(s.choose({ cells: strong, toMove: STONE, swapAllowed: true }).move, 'swap');
  const weak = new Int8Array(n * n); weak[parseCell(n, 'a1')] = WOOD;
  assert.notEqual(s.choose({ cells: weak, toMove: STONE, swapAllowed: true, level: 'apprentice' }).move, 'swap');
});

test('search returns legal moves from crowded positions', () => {
  const n = 9, s = createSearcher(n);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let t = 0; t < 6; t++) {
    const g = new HexGame({ n, swap: false });
    while (!g.over && g.moves.length < 40) {
      const empties = [...g.cells.keys()].filter(i => !g.cells[i]);
      g.play(empties[(rnd() * empties.length) | 0]);
    }
    if (g.over) continue;
    const r = s.choose({ cells: g.cells, toMove: g.toMove, level: 'apprentice' });
    assert.ok(g.isLegal(r.move), `illegal ${r.move}`);
  }
});

function playGame(n, levelA, levelB, seedFirst) {
  // A plays the Woodsman, B the Mason. No swap.
  const g = new HexGame({ n, swap: false });
  const a = createSearcher(n), b = createSearcher(n);
  if (seedFirst != null) g.play(seedFirst);
  while (!g.over) {
    const me = g.toMove === WOOD ? a : b, lvl = g.toMove === WOOD ? levelA : levelB;
    let mv;
    if (lvl === 'random') { const e = [...g.cells.keys()].filter(i => !g.cells[i]); mv = e[(Math.random() * e.length) | 0]; }
    else mv = me.choose({ cells: g.cells, toMove: g.toMove, level: lvl }).move;
    assert.ok(g.play(mv), 'legal');
  }
  return g.winner;
}

test('apprentice crushes random play', () => {
  for (let k = 0; k < 4; k++) {
    assert.equal(playGame(7, 'apprentice', 'random'), WOOD);
    assert.equal(playGame(7, 'random', 'apprentice'), STONE);
  }
});
