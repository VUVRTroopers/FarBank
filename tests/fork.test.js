import test from 'node:test';
import assert from 'node:assert/strict';
import { HexGame, WOOD, STONE, cellName, parseCell } from '../js/hex.js';
import { gameAt, together, wayBack, computerIn, computerName, packFork, unpackFork } from '../js/fork.js';

const play = (n, moves, swap = true) => {
  const g = new HexGame({ n, swap });
  for (const t of moves.split(' ')) assert.ok(t === 'swap' ? g.swap() : g.play(parseCell(n, t)), t);
  return g;
};
const said = g => g.moves.map(m => g.notation(m)).join(' ');
const real = (game, more = {}) => ({ game, used: { mode: 'cpu', level: 10 }, seats: { [WOOD]: 'human', [STONE]: 'cpu' }, started: 1000, ended: 61000, aided: new Set(), log: [], turns: null, ...more });

const WON = 'a3 c1 b3 c2 c3';             // the Woodsman straight across a 3×3 board

test('a finished game can be played on from any of its moves but the winning one', () => {
  const g = play(3, WON, false);
  assert.equal(g.winner, WOOD);
  for (let k = 0; k < g.moves.length; k++) {
    const t = gameAt(g, k);
    assert.equal(t.moves.length, k);
    assert.equal(t.over, false);
    assert.deepEqual([...t.cells], [...g.cellsAt(k)]);
    assert.equal(t.toMove, k % 2 ? STONE : WOOD);
  }
  assert.equal(gameAt(g, g.moves.length), null);
});

test('a try leaves the real game alone', () => {
  const g = play(5, 'c3 b2 d4 c4'), before = said(g), t = gameAt(g, 2);
  t.play(parseCell(5, 'a1'));
  assert.equal(said(g), before);
  assert.equal(said(t), 'c3 b2 a1');
});

test('a resigned game can be played on from where it was given up', () => {
  const g = play(7, 'd4 c5 e3');
  g.resign(STONE);
  const t = gameAt(g, 3);
  assert.ok(t && !t.over);
  assert.equal(t.toMove, STONE);
});

test('the swap goes with the moves, and may be made where it was not', () => {
  const g = play(7, 'a2 swap d4 c5');
  const t = gameAt(g, 3);
  assert.equal(t.cells[parseCell(7, 'b1')], STONE);
  assert.equal(said(t), 'a2 swap d4');
  assert.ok(gameAt(g, 1).canSwap());
  assert.equal(gameAt(play(7, 'a2 d4', false), 1).canSwap(), false);
});

test('two games part at the first move that differs', () => {
  const g = play(7, 'a2 swap d4 c5');
  assert.equal(together(g, play(7, 'a2 swap d4 c5 e3')), 4);
  assert.equal(together(g, play(7, 'a2 swap d4 c4')), 3);
  assert.equal(together(g, play(7, 'a2 d4')), 1);
  assert.equal(together(g, play(7, 'g7')), 0);
});

test('the way back is where the real game was left', () => {
  const g = play(7, 'a2 swap d4 c5 e3 b6');
  const t = gameAt(g, 3);
  for (const c of ['c5', 'e3', 'b7']) t.play(parseCell(7, c));     // the same moves for a while, then others
  assert.equal(wayBack({ from: 3, real: real(g) }, t), 3);
  const again = gameAt(t, 6);                                      // a try from the end of that try
  again.play(parseCell(7, 'f1'));
  assert.equal(wayBack({ from: 6, real: real(g) }, again), 5);     // the real game never had b7
});

test('the computer in a saved game is known by its name', () => {
  assert.deepEqual(computerIn({ [WOOD]: 'Alice', [STONE]: computerName(10) }), { side: STONE, level: 10 });
  assert.deepEqual(computerIn({ [WOOD]: 'Computer, Foreman II', [STONE]: '' }), { side: WOOD, level: 8 });
  assert.equal(computerIn({ [WOOD]: computerName(3), [STONE]: computerName(4) }), null);
  assert.equal(computerIn({ [WOOD]: 'Alice', [STONE]: 'Bob' }), null);
  assert.equal(computerIn(null), null);
});

test('a try is kept and read again with its real game', () => {
  const g = play(7, 'd4 c5 e3');
  g.resign(STONE);
  const t = gameAt(g, 2);
  t.play(parseCell(7, 'f2'));
  const back = unpackFork(JSON.parse(JSON.stringify(packFork({ from: 2, real: real(g) }))), t);
  assert.equal(back.from, 2);
  assert.equal(said(back.real.game), said(g));
  assert.equal(back.real.game.winner, WOOD);
  assert.equal(back.real.game.reason, 'resign');
  assert.deepEqual(back.real.seats, { [WOOD]: 'human', [STONE]: 'cpu' });
  assert.equal(back.real.used.level, 10);
  assert.equal(back.real.ended - back.real.started, 60000);
  assert.equal(packFork(null), null);
});

test('a game left online keeps how it ended', () => {
  const g = play(7, 'd4 c5');
  g.winner = WOOD; g.reason = 'left';
  const names = { [WOOD]: 'Alice', [STONE]: 'Bob' };
  const back = unpackFork(JSON.parse(JSON.stringify(packFork({ from: 1, real: real(g, { used: { mode: 'record', names }, seats: { [WOOD]: 'remote', [STONE]: 'remote' } }) }))), gameAt(g, 1));
  assert.equal(back.real.game.reason, 'left');
  assert.deepEqual(back.real.used.names, names);
  assert.equal(back.real.used.shown, undefined);
  // names that a shared record leaves out, but the cards show
  const shown = { [WOOD]: 'Cara', [STONE]: 7 }, kept = unpackFork(JSON.parse(JSON.stringify(packFork({ from: 1, real: real(g, { used: { mode: 'record', names, shown }, seats: { [WOOD]: 'remote', [STONE]: 'remote' } }) }))), gameAt(g, 1));
  assert.deepEqual(kept.real.used.shown, { [WOOD]: 'Cara', [STONE]: '' });
});

test('a try that can\'t be right is turned away', () => {
  const g = play(7, 'd4 c5 e3'), t = gameAt(g, 2), good = JSON.parse(JSON.stringify(packFork({ from: 2, real: real(g) })));
  assert.ok(unpackFork(good, t));
  const bad = change => { const d = structuredClone(good); change(d); return unpackFork(d, t); };
  assert.equal(unpackFork(null, t), null);
  assert.equal(unpackFork({}, t), null);
  assert.equal(bad(d => { d.from = 9; }), null);
  assert.equal(bad(d => { d.from = '2'; }), null);
  assert.equal(bad(d => { d.real.game.n = 9; }), null);
  assert.equal(bad(d => { d.real.game.moves = ['d4', 'd4']; }), null);
  assert.equal(bad(d => { d.real.used.mode = 'puzzle'; }), null);
  assert.equal(bad(d => { d.real.seats = {}; }), null);
  assert.deepEqual(bad(d => { d.real.used = { mode: 'record' }; }).real.used.names, { [WOOD]: '', [STONE]: '' });
  assert.equal(cellName(7, 0), 'a1');
});
