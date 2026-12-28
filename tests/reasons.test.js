import test from 'node:test';
import assert from 'node:assert/strict';
import { explain, critique, routes, fill, aboutThem } from '../js/reasons.js';
import { WHY, SLIPS, SAY, TIPS } from '../js/coach-words.js';
import { WOOD, STONE } from '../js/hex.js';

// The words themselves are free to change (js/coach-words.js), so these look at the reason found and the
// cells it names, never at the phrasing.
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
  assert.equal(r.facts.them, 'the Mason');
});

test('bridges, cuts answered, and joins', () => {
  const bridge = explain(board([[3, 2]]), n, WOOD, at(2, 4));
  assert.equal(bridge.kind, 'bridge');
  assert.deepEqual([bridge.facts.a, bridge.facts.piece, [bridge.facts.c, bridge.facts.d].sort()], ['c4', 'deck', ['d3', 'd4']]);
  const save = explain(board([[3, 2], [2, 4]], [[3, 3]]), n, WOOD, at(2, 3));
  assert.equal(save.kind, 'save');
  assert.deepEqual([[save.facts.a, save.facts.b].sort(), save.facts.cut], [['c4', 'e3'], 'd4']);
  const join = explain(board([[3, 2], [3, 4]]), n, WOOD, at(3, 3));
  assert.equal(join.kind, 'join');
  assert.deepEqual([join.facts.a, join.facts.b], ['c4', 'e4']);
  // the Mason's pieces are towers
  const tower = explain(board([], [[1, 3]]), n, STONE, at(3, 2)).facts;
  assert.deepEqual([tower.a, tower.piece], ['d2', 'tower']);
});

test('the edge template, only where the group is not already on that edge', () => {
  assert.equal(explain(board([[3, 3]]), n, WOOD, at(3, 1)).kind, 'edge');
  const home = explain(board([[3, 2]]), n, WOOD, at(3, 1));
  assert.deepEqual([home.name, home.facts.a, home.facts.edge, [home.facts.c, home.facts.d].sort()], ['edgeFrom', 'c4', 'bank', ['a4', 'a5']]);
  // a piece a bridge away counts too, unless it is on that edge already
  assert.equal(explain(board([[2, 3]]), n, WOOD, at(3, 1)).facts.a, 'd3');
  assert.notEqual(explain(board([[3, 0], [3, 1], [3, 2]]), n, WOOD, at(4, 1)).kind, 'edge');
  // a cell between it and the bank is taken: no template
  assert.notEqual(explain(board([], [[4, 0]]), n, WOOD, at(3, 1)).kind, 'edge');
  // the Mason's edge is the falls
  assert.equal(explain(board(), n, STONE, at(1, 3)).facts.edge, 'falls');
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
  assert.equal(cut.cell, at(2, 3));
  assert.equal(critique(board([[3, 2], [2, 4]]), n, WOOD, at(3, 3), at(5, 1)).kind, 'wasted');
  assert.equal(critique(board([], [[1, 3]]), n, WOOD, at(2, 3), at(4, 3)).kind, 'close-block');
  assert.equal(critique(board(), n, WOOD, at(0, 0), at(3, 3)).kind, 'rim');
  // nothing to say about an ordinary move
  assert.equal(critique(board([[3, 3]], [[2, 2]]), n, WOOD, at(4, 4), at(4, 2)), null);
});

test('linking two groups, going into a bridge, and the middle early on', () => {
  const link = explain(board([[3, 1], [3, 5]]), n, WOOD, at(3, 2));
  assert.notEqual(link.kind, 'link', 'e4 is too far from f4 to be joined');
  const both = explain(board([[4, 1], [2, 5]], [[0, 0], [6, 6]]), n, WOOD, at(3, 3));
  assert.deepEqual([both.kind, [both.facts.a, both.facts.b].sort()], ['link', ['b5', 'f3']]);
  const poke = explain(board([], [[1, 3], [3, 2]]), n, WOOD, at(2, 3));
  assert.deepEqual([poke.kind, poke.facts.answer], ['poke', 'c3']);
  assert.equal(explain(board(), n, WOOD, at(3, 3)).kind, 'centre');
});

test('every line the coach has only uses { } it can fill in', () => {
  const always = ['here', 'them', 'piece', 'goal', 'edge', 'theirPiece', 'theirGoal', 'theirEdge'];
  const extra = {
    WHY: { save: 'a b cut', saveEdge: 'a cut', join: 'a b', edgeFrom: 'a c d', edge: 'c d', link: 'a b', bridgeBlock: 'a c d', bridge: 'a c d', poke: 'a b answer', pokeEdge: 'a answer', far: 'a more', road: 'more', block: 'a more', blockBacked: 'a b more', detour: 'more', closer: 'left',
      ladderHome: 'a b', ladderAhead: 'a end', ladderStop: 'a b', ladderFollow: 'a end', ladderRun: 'answer end' },
    SLIPS: { cut: 'a b answer', cutEdge: 'a answer', wasted: 'a b', wastedEdge: 'a', close: 'a', ladder: 'end' },
  };
  for (const [part, all] of Object.entries({ WHY, SLIPS })) for (const [name, lines] of Object.entries(all)) {
    assert.ok(Array.isArray(lines) && lines.length, `${part}.${name} needs a list of at least one line`);
    const known = new Set([...always, ...(extra[part][name] || '').split(' ')]);
    for (const line of lines) for (const [, w] of line.matchAll(/\{(.*?)\}/g)) assert.ok(known.has(w[0].toLowerCase() + w.slice(1)), `${part}.${name}: {${w}} in "${line}"`);
  }
  for (const [name, lines] of Object.entries(SAY)) for (const line of lines) for (const [, w] of line.matchAll(/\{(.*?)\}/g)) assert.ok((name === 'notThat' ? ['them', 'reply'] : ['here', 'why']).includes(w.toLowerCase()), `SAY.${name}: {${w}}`);
  for (const k of ['bridge', 'save', 'edge', 'far', 'wasted', 'rim', 'ladder']) assert.equal(typeof TIPS[k], 'string');
});

test('filling in a line, and speaking of someone else', () => {
  assert.equal(fill(['{Them} at {a}: {them}.'], { them: 'the Mason', a: 'c4' }), 'The Mason at c4: the Mason.');
  assert.equal(fill(['one', 'two'], {}, 3), 'two');
  assert.equal(aboutThem('Your deck. You can win: it leaves you your bridge.', WOOD), "The Woodsman's deck. The Woodsman can win: it leaves the Woodsman the Woodsman's bridge.");
});
