import test from 'node:test';
import assert from 'node:assert/strict';
import { analyse, progressOf, LAMPS } from '../js/analysis.js';
import { WOOD, STONE, EMPTY, geometry, winningPath } from '../js/hex.js';

const board = (n, wood = [], stone = []) => {
  const cells = new Int8Array(n * n);
  for (const i of wood) cells[i] = WOOD;
  for (const i of stone) cells[i] = STONE;
  return cells;
};
const at = (n, r, c) => r * n + c;

test('masks mark same-side neighbours only', () => {
  const n = 5, g = geometry(n);
  const mid = at(n, 2, 2);
  const cells = board(n, [mid, at(n, 2, 3), at(n, 1, 3)], [at(n, 3, 2)]);
  const an = analyse(cells, n);
  for (let k = 0; k < 6; k++) {
    const j = g.ring[mid * 6 + k];
    assert.equal(!!(an.masks[mid] & (1 << k)), cells[j] === WOOD, `bit ${k}`);
  }
  assert.equal(an.masks[at(n, 3, 2)], 0, 'a lone stone has no same-side neighbours');
  assert.equal(an.masks[at(n, 0, 0)], 0, 'empty cells have no mask');
});

test('every lattice triangle owned by one side is found once', () => {
  for (const n of [3, 5, 7]) {
    const N = n * n;
    const full = board(n, [...Array(N).keys()]);
    const an = analyse(full, n);
    // an n×n rhombus of the triangular lattice holds 2(n-1)² triangles
    assert.equal(an.tris.length, 2 * (n - 1) ** 2, `n=${n}`);
    const ids = new Set(an.tris.map(t => t.id));
    assert.equal(ids.size, an.tris.length, 'ids are unique');
    const keys = new Set(an.tris.map(t => [...t.cells].sort((a, b) => a - b).join(',')));
    assert.equal(keys.size, an.tris.length, 'no triangle counted twice');
    // the three cells of each triangle are mutual neighbours
    const g = geometry(n);
    for (const t of an.tris) for (const a of t.cells) for (const b of t.cells) {
      if (a !== b) assert.ok([...g.ring.slice(a * 6, a * 6 + 6)].includes(b));
    }
  }
  const n = 5;
  const an = analyse(board(n, [at(n, 2, 2), at(n, 2, 3), at(n, 1, 3)], [at(n, 3, 1)]), n);
  assert.equal(an.tris.length, 1);
  assert.equal(an.tris[0].p, WOOD);
});

test('groups, best chain and spine follow the side\'s axis', () => {
  const n = 7;
  // Woodsman: a run from column 1 to column 4 on row 3, plus a stray piece
  const run = [at(n, 3, 1), at(n, 3, 2), at(n, 3, 3), at(n, 2, 4), at(n, 4, 2)];
  const an = analyse(board(n, [...run, at(n, 0, 6)], [at(n, 1, 1)]), n);
  const s = an.sides[WOOD];
  assert.equal(s.groups.length, 2);
  assert.equal(s.best.span, 4);
  assert.equal(s.best.lo, 1);
  assert.equal(s.best.hi, 4);
  assert.deepEqual(s.spine.map(c => c % n), [1, 2, 3, 4], 'spine walks column by column');
  assert.ok(Math.abs(s.reach - 3 / 6) < 1e-9);
  assert.equal(an.sides[STONE].best.span, 1);
});

test('a single gap is a threat, and its path skips the gap', () => {
  const n = 7;
  const row = [0, 1, 2, 4, 5, 6].map(c => at(n, 3, c));
  const an = analyse(board(n, row, [at(n, 0, 0), at(n, 6, 6)]), n);
  const s = an.sides[WOOD];
  assert.deepEqual(s.wins, [at(n, 3, 3)]);
  assert.equal(s.level, LAMPS.THREAT);
  assert.equal(s.threat.cell, at(n, 3, 3));
  assert.ok(!s.chain.includes(at(n, 3, 3)));
  assert.equal(s.chain.length, 6);
  // the gap is also a winning cell for nobody else
  assert.deepEqual(an.sides[STONE].wins, []);
});

test('a connected side is marked won', () => {
  const n = 5;
  const col = [0, 1, 2, 3, 4].map(r => at(n, r, 2));
  const cells = board(n, [], col);
  const an = analyse(cells, n);
  assert.equal(an.sides[STONE].level, LAMPS.WON);
  assert.deepEqual(an.sides[STONE].chain, winningPath(cells, n, STONE));
});

test('bridges and edge templates make a virtual connection', () => {
  const n = 7;
  // Woodsman pieces on columns 1, 3 and 5 of the same "bridge line": (3,1) bridges to (2,3), which
  // bridges to (1,5); columns 1 and 5 each sit on the second line with two empty cells in front.
  const wood = [at(n, 3, 1), at(n, 2, 3), at(n, 1, 5)];
  const an = analyse(board(n, wood), n);
  const s = an.sides[WOOD];
  assert.deepEqual(s.wins, [], 'no single move wins');
  assert.equal(s.level, LAMPS.THREAT, 'but the connection cannot be stopped');
  assert.deepEqual(s.chain, wood);

  // Fill one carrier of the middle bridge: still answerable? No: the bridge is now a single link.
  const cut = board(n, wood, [at(n, 2, 2)]);
  const an2 = analyse(cut, n);
  assert.notEqual(an2.sides[WOOD].level, LAMPS.THREAT, 'an intruded bridge is no longer a virtual connection');
});

test('a reported virtual connection survives every intrusion', () => {
  // A sound virtual connection must have an answer to any move into it: after the opponent plays
  // anywhere, the side can reply so that it is connected, one move from it, or still virtually so.
  let seed = 12345;
  const rand = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x80000000; };
  let checked = 0;
  for (let trial = 0; trial < 400 && checked < 25; trial++) {
    const n = 4 + Math.floor(rand() * 3), N = n * n;
    const cells = new Int8Array(N);
    const stones = 3 + Math.floor(rand() * 5);
    for (let s = 0; s < stones; s++) { const i = Math.floor(rand() * N); if (!cells[i]) cells[i] = s % 2 ? STONE : WOOD; }
    const an = analyse(cells, n);
    for (const p of [WOOD, STONE]) {
      const side = an.sides[p];
      if (!side.vc) continue;
      checked++;
      const q = 3 - p;
      for (let x = 0; x < N; x++) {
        if (cells[x]) continue;
        let answered = false;
        for (let y = 0; y < N && !answered; y++) {
          if (cells[y] || y === x) continue;
          const c2 = Int8Array.from(cells);
          c2[x] = q; c2[y] = p;
          const s2 = analyse(c2, n).sides[p];
          answered = s2.connected || s2.wins.length > 0 || !!s2.vc;
        }
        // or the intrusion was harmless and the side is still virtually connected without replying
        if (!answered) { const c3 = Int8Array.from(cells); c3[x] = q; const s3 = analyse(c3, n).sides[p]; answered = s3.wins.length > 1 || !!s3.vc; }
        assert.ok(answered, `n=${n} side ${p}: no answer to an intrusion at ${x} (${[...cells].join('')})`);
      }
    }
  }
  assert.ok(checked >= 5, `found ${checked} virtual connections to check`);
});

test('a bridge and two edge templates on separate cells hold the wall', () => {
  const n = 5;
  // Mason: (1,3) holds the top edge by a template and bridges to (2,1), which bridges to (4,0) on the bottom edge.
  const an = analyse(board(n, [], [at(n, 2, 1), at(n, 1, 3), at(n, 4, 0)]), n);
  assert.deepEqual(an.sides[STONE].wins, []);
  assert.equal(an.sides[STONE].level, LAMPS.THREAT);
  assert.deepEqual(an.sides[STONE].chain, [at(n, 1, 3), at(n, 2, 1), at(n, 4, 0)]);
});

test('lanterns wait for the middle game', () => {
  const n = 11;
  const early = analyse(board(n, [at(n, 5, 4), at(n, 5, 5), at(n, 5, 6)], [at(n, 2, 2)]), n);
  assert.equal(early.midgame, false);
  assert.equal(early.sides[WOOD].level, LAMPS.OFF);
  // a chain five columns long brings the middle game
  const mid = analyse(board(n, [3, 4, 5, 6, 7].map(c => at(n, 5, c)), [at(n, 2, 2), at(n, 3, 2), at(n, 4, 2)]), n);
  assert.equal(mid.midgame, true);
  assert.equal(mid.sides[WOOD].level, LAMPS.CHAIN);
  assert.equal(mid.sides[WOOD].chain.length, 5);
  assert.equal(mid.sides[STONE].level, LAMPS.CHAIN, 'both sides light their best chain');
});

test('progress rises with reach and threats, and stays within 0..1', () => {
  const n = 9;
  const empty = analyse(board(n), n);
  assert.equal(progressOf(empty, 0), 0);
  const row = [0, 1, 2, 3, 5, 6, 7, 8].map(c => at(n, 4, c));
  const threat = analyse(board(n, row), n);
  assert.ok(progressOf(threat, 8) >= 0.9);
  assert.ok(progressOf(threat, 500) <= 1);
  const half = analyse(board(n, [2, 3, 4, 5].map(c => at(n, 4, c))), n);
  const p = progressOf(half, 4);
  assert.ok(p > 0.2 && p < 0.6, `half-way chain gives mid-day light (${p})`);
  // the lanterns' middle game brings golden hour; a finished chain, dusk
  const long = analyse(board(n, [1, 2, 3, 4, 5].map(c => at(n, 4, c))), n);
  assert.ok(long.midgame && progressOf(long, 5) >= 0.7);
  const won = analyse(board(n, [0, 1, 2, 3, 4, 5, 6, 7, 8].map(c => at(n, 4, c))), n);
  assert.equal(progressOf(won, 9), 1);
});
