// Game records: SGF files and links, out and back in, and what other tools write.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HexGame, WOOD, STONE, EMPTY, cellName, parseCell } from '../js/hex.js';
import { toSgf, fromSgf, toLink, fromLink, readRecord, fileName } from '../js/record.js';

const same = (a, b) => {
  assert.equal(b.n, a.n);
  assert.deepEqual(b.moves, a.moves);
  assert.deepEqual([...b.cells], [...a.cells]);
  assert.equal(b.winner, a.winner);
  assert.equal(b.reason, a.reason);
  assert.equal(b.swapRule, a.swapRule);
};

// a random game to its end (or `stop` moves), sometimes with the swap
function random(n, seed, { swap = false, stop = Infinity } = {}) {
  let s = seed; const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  const g = new HexGame({ n, swap });
  while (!g.over && g.moves.length < stop) {
    if (swap && g.moves.length === 1) { g.swap(); continue; }
    const open = [...g.cells.keys()].filter(i => g.cells[i] === EMPTY);
    g.play(open[Math.floor(rnd() * open.length)]);
  }
  return g;
}

test('a game comes back from a file and from a link just as it was played', () => {
  let seed = 1;
  for (const n of [3, 5, 7, 9, 11, 13, 14, 19]) for (const swap of [false, true]) {
    const g = random(n, seed++, { swap });
    assert.ok(g.over);
    same(g, fromSgf(toSgf(g)).game);
    same(g, fromLink(toLink('https://example.com/FarBank/', g)).game);
  }
});

test('how a game ended is kept: resigned, out of time, left, or not over', () => {
  for (const [end, reason] of [[g => g.resign(STONE), 'resign'], [g => g.timeout(WOOD), 'time'], [g => { g.resign(WOOD); g.reason = 'left'; }, 'left'], [() => {}, null]]) {
    const g = random(9, 7, { stop: 12 });
    end(g);
    assert.equal(g.reason, reason);
    same(g, fromSgf(toSgf(g)).game);
    same(g, fromLink(toLink('https://example.com/', g)).game);
  }
});

test('names travel with the game, whatever is in them', () => {
  const g = random(7, 3, { stop: 5 });
  const names = { [WOOD]: 'A]b\\c / d', [STONE]: 'Zoë #1 (x)' };
  assert.deepEqual(fromSgf(toSgf(g, { names })).names, names);
  assert.deepEqual(fromLink(toLink('https://example.com/', g, { names })).names, names);
  assert.deepEqual(fromLink(toLink('https://example.com/', g)).names, { [WOOD]: '', [STONE]: '' });
  // the Mason's alone
  assert.deepEqual(fromLink(toLink('https://example.com/', g, { names: { [STONE]: 'Bo' } })).names, { [WOOD]: '', [STONE]: 'Bo' });
});

test('the file follows the convention for Hex: Black opens and joins top to bottom', () => {
  const g = new HexGame({ n: 3, swap: false });
  // the Woodsman straight across row 2 (a2 b2 c2), from the near bank to the far one
  for (const c of ['a2', 'a1', 'b2', 'b1', 'c2']) g.play(parseCell(3, c));
  assert.equal(g.winner, WOOD);
  const sgf = toSgf(g, { date: new Date(2026, 0, 2) });
  assert.match(sgf, /^\(;FF\[4\]GM\[11\]/);
  assert.match(sgf, /SZ\[3\]/); assert.match(sgf, /DT\[2026-01-02\]/); assert.match(sgf, /RE\[B\+\]/);
  // one column from its first row to its last: Black's direction
  assert.deepEqual([...sgf.matchAll(/;B\[(\w+)\]/g)].map(m => m[1]), ['b1', 'b2', 'b3']);
  const s = new HexGame({ n: 5, swap: true });
  s.play(parseCell(5, 'a3')); s.swap(); s.play(parseCell(5, 'c3')); s.resign(STONE);
  assert.match(toSgf(s), /;B\[c1\];W\[swap-pieces\];B\[c3\]/);
  assert.match(toSgf(s), /RE\[B\+Resign\]/);
});

test('files from other tools: comments, variations, odd spacing, Go-style cells, resigning as a move', () => {
  const g = fromSgf('some words first (;FF[4] GM[11]\nSZ[11:11] C[a \\] tricky (;B[k11\\]) one]\n ;B[a2]C[hm] ;W[f6](;B[ g7 ];W[resign])(;B[c3];W[c4]))').game;
  assert.deepEqual(g.moves.map(m => cellName(11, m.cell)), ['b1', 'f6', 'g7']);
  assert.equal(g.winner, WOOD); assert.equal(g.reason, 'resign');
  const lg = fromSgf('(;FF[4]EV[x]PB[ann]PW[bob]SZ[13]GM[11];B[ab];W[swap];B[gg];W[hc]RE[?])');
  assert.deepEqual(lg.game.moves.map(m => (m.kind === 'swap' ? 'swap' : cellName(13, m.cell))), ['b1', 'swap', 'g7', 'c8']);
  assert.deepEqual(lg.names, { [WOOD]: 'ann', [STONE]: 'bob' });
  assert.equal(lg.game.over, false);
});

test('a swap that changes the players over leaves the stone where it is', () => {
  const g = fromSgf('(;GM[11]SZ[7];B[a3];W[swap-sides];W[d4];B[e5];W[c5])').game;
  assert.deepEqual(g.moves.map(m => [m.player, m.kind === 'swap' ? 'swap' : cellName(7, m.cell)]), [[WOOD, 'c1'], [STONE, 'd4'], [WOOD, 'e5'], [STONE, 'e3']]);
});

test('a first player written as White already joins left to right: the board is not turned over', () => {
  const r = fromSgf('(;GM[11]SZ[5]PW[ann]RE[W+];W[a3];B[b1];W[b3];B[c1];W[c3];B[d1];W[d3];B[e1];W[e3])');
  assert.equal(r.game.winner, WOOD); assert.equal(r.game.reason, 'connect');
  assert.deepEqual(r.game.path.map(i => cellName(5, i)), ['a3', 'b3', 'c3', 'd3', 'e3']);
  assert.equal(r.names[WOOD], 'ann');
});

test('the board has the last word on who won, and nothing after the win counts', () => {
  const r = fromSgf('(;GM[11]SZ[3]RE[W+R];B[b1];W[a1];B[b2];W[a2];B[b3];W[a3])');
  assert.equal(r.game.winner, WOOD); assert.equal(r.game.reason, 'connect'); assert.equal(r.game.moves.length, 5);
});

test('what is not a game of Hex is turned away', () => {
  for (const t of ['', 'hello', '{}', '(;', '(;GM[11]', '(;GM[11])', '(;GM[1]SZ[9];B[aa];W[bb])', '(;SZ[11];B[a1])',
    '(;GM[11]SZ[11:9];B[a1])', '(;GM[11]SZ[40];B[a1])', '(;GM[11]SZ[2];B[a1])', '(;GM[11]SZ[7];B[a1];W[a1])', '(;GM[11]SZ[7];B[h1])',
    '(;GM[11]SZ[7];B[a1];B[b2])', '(;GM[11]SZ[7];B[pass];W[b2])', '(;GM[11]SZ[7]AB[a1][b2];W[c3])', '(;GM[11]SZ[7];B[a1];W[b2];B[swap-pieces])',
    '(;GM[11]SZ[7];B[a1', 'https://example.com/', 'https://example.com/#game=', 'https://example.com/#game=11s', 'https://example.com/#game=11s/zz', 'https://example.com/#game=99s/00',
    'https://example.com/#game=7s/0000', 'https://example.com/#game=7s/0', 'https://example.com/#game=7n/00zz', 'x'.repeat(300000), null, undefined, 5, {}]) assert.equal(readRecord(t), null, String(t).slice(0, 60));
});

test('a link is found inside a message, and one cut short in the names still opens', () => {
  const g = random(7, 5, { stop: 6 });
  const link = toLink('https://example.com/FarBank/?x=1#old', g, { names: { [WOOD]: 'Zoë', [STONE]: 'Bo' } });
  assert.match(link, /^https:\/\/example\.com\/FarBank\/\?x=1#game=7n\//);
  same(g, readRecord(`look at this: ${link} wow`).game);
  const cut = readRecord(link.replace(/%AB\/Bo$/, ''));
  same(g, cut.game); assert.equal(cut.names[WOOD], '');
  assert.ok(toLink('https://example.com/', random(19, 9)).length < 850);
});

test('every way of cutting or spoiling a record is handled without a throw', () => {
  const g = random(9, 11, { swap: true }), sgf = toSgf(g, { names: { [WOOD]: 'a]b' } }), link = toLink('https://e.x/', g);
  let s = 5; const rnd = k => (s = (s * 48271) % 2147483647) % k;
  for (const t of [sgf, link]) for (let k = 0; k < 1500; k++) {
    const a = rnd(t.length), cut = k % 3 === 0 ? t.slice(0, a) : k % 3 === 1 ? t.slice(0, a) + String.fromCharCode(32 + rnd(95)) + t.slice(a + 1) : t.slice(0, a) + t.slice(a + rnd(6));
    const r = readRecord(cut);
    if (r) assert.ok(r.game.moves.length > 0 && r.game.n <= 19);
  }
});

test('a file name says what it is and when', () => {
  assert.equal(fileName(random(9, 2, { stop: 3 }), new Date(2026, 11, 3, 9, 5)), 'farbank-9x9-2026-12-03-0905.sgf');
});
