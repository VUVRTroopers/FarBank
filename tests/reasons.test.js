import test from 'node:test';
import assert from 'node:assert/strict';
import { explain, critique, routes } from '../js/reasons.js';
import { WOOD, STONE } from '../js/hex.js';

const n = 7;
const at = (r, c) => r * n + c;
const board = (wood = [], stone = []) => {
  const cells = new Int8Array(n * n);
  for (const [r, c] of wood) cells[at(r, c)] = WOOD;
  for (const [r, c] of stone) cells[at(r, c)] = STONE;
  return cells;
};

test('a winning move and the move that stops one', () => {
  const row = [[3, 0], [3, 1], [3, 2], [3, 4], [3, 5], [3, 6]];
  assert.equal(explain(board(row), n, WOOD, at(3, 3)).kind, 'win');
  const col = [[0, 3], [1, 3], [2, 3], [4, 3], [5, 3], [6, 3]];
  const r = explain(board([[0, 0]], col), n, WOOD, at(3, 3));
  assert.equal(r.kind, 'stop');
  assert.match(r.text, /stops the Mason/);
});

test('bridges, cuts answered, and joins', () => {
  const bridge = explain(board([[3, 2]]), n, WOOD, at(2, 4));
  assert.equal(bridge.kind, 'bridge');
  assert.match(bridge.text, /bridges to your deck on c4/);
  const save = explain(board([[3, 2], [2, 4]], [[3, 3]]), n, WOOD, at(2, 3));
  assert.equal(save.kind, 'save');
  assert.match(save.text, /cut into your bridge between c4 and e3/);
  const join = explain(board([[3, 2], [3, 4]]), n, WOOD, at(3, 3));
  assert.equal(join.kind, 'join');
  assert.equal(join.text, 'joins your decks on c4 and e4');
  // the Mason's pieces are towers
  assert.match(explain(board([], [[1, 3]]), n, STONE, at(3, 2)).text, /tower on d2/);
});

test('the edge template, only where the group is not already on that edge', () => {
  assert.equal(explain(board([[3, 3]]), n, WOOD, at(3, 1)).kind, 'edge');
  assert.match(explain(board([[3, 2]]), n, WOOD, at(3, 1)).text, /ties your deck on c4 to the bank/);
  // a cell between it and the bank is taken: no template
  assert.notEqual(explain(board([], [[4, 0]]), n, WOOD, at(3, 1)).kind, 'edge');
  // the Mason's edge is the falls
  assert.match(explain(board(), n, STONE, at(1, 3)).text, /falls/);
});

test('blocks from a distance and close up', () => {
  assert.equal(explain(board([], [[1, 3]]), n, WOOD, at(4, 3)).kind, 'far');
  assert.equal(explain(board([], [[1, 3]]), n, WOOD, at(2, 3)).kind, 'block');
});

test('routes count the empty cells still needed', () => {
  assert.equal(routes(board(), n, WOOD).best, n);
  assert.equal(routes(board([], [[1, 3]]), n, STONE).best, n - 1);
  const wall = [0, 1, 2, 3, 4, 5, 6].map(r => [r, 3]);
  assert.ok(routes(board([], wall), n, WOOD).best >= 1e9);
});

test('slips: a cut left unanswered, a safe bridge filled in, a block too close, the rim', () => {
  const cut = critique(board([[3, 2], [2, 4]], [[3, 3]]), n, WOOD, at(5, 5), at(2, 3), at(3, 3));
  assert.equal(cut.kind, 'cut');
  assert.match(cut.text, /answering at d3/);
  assert.equal(critique(board([[3, 2], [2, 4]]), n, WOOD, at(3, 3), at(5, 1)).kind, 'wasted');
  assert.equal(critique(board([], [[1, 3]]), n, WOOD, at(2, 3), at(4, 3)).kind, 'close-block');
  assert.equal(critique(board(), n, WOOD, at(0, 0), at(3, 3)).kind, 'rim');
  // nothing to say about an ordinary move
  assert.equal(critique(board([[3, 3]], [[2, 2]]), n, WOOD, at(4, 4), at(4, 2)), null);
});
