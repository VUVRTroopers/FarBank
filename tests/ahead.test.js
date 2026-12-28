import test from 'node:test';
import assert from 'node:assert/strict';
import { createReader } from '../js/ahead.js';
import { createFinisher } from '../js/finish.js';
import { winningPath, WOOD, STONE } from '../js/hex.js';

// Hex on a small board, solved outright: does p, to move, win?
function solver(n) {
  const known = new Map();
  return function wins(cells, p) {
    const key = cells.join('') + p;
    if (known.has(key)) return known.get(key);
    let won = false;
    for (let i = 0; i < cells.length && !won; i++) {
      if (cells[i]) continue;
      cells[i] = p;
      won = !!winningPath(cells, n, p) || !wins(cells, 3 - p);
      cells[i] = 0;
    }
    known.set(key, won);
    return won;
  };
}
// the same positions every time
function dice(seed) { return () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }; }
function scattered(n, pieces, rand) {
  const cells = new Int8Array(n * n);
  for (let k = 0; k < pieces;) { const i = Math.floor(rand() * n * n); if (!cells[i]) cells[i] = 1 + k++ % 2; }
  return cells;
}

test('what it proves is so, on boards small enough to solve', () => {
  const n = 5, R = createReader(n), wins = solver(n), rand = dice(7);
  let proved = 0, won = 0, deep = 0;
  for (let k = 0; k < 90; k++) {
    const cells = scattered(n, 12 + k % 4, rand);
    if (winningPath(cells, n, WOOD) || winningPath(cells, n, STONE)) continue;
    for (const p of [WOOD, STONE]) {
      const before = cells.join(''), truth = wins(cells, p), w = R.wins(cells, p, 5);
      assert.equal(cells.join(''), before, 'the board is left as it was');
      if (truth) won++;
      if (!w) continue;
      proved++; if (w.depth > 1) deep++;
      assert.ok(truth, `a proof for ${p} on ${before}`);
      if (w.move < 0) continue;
      cells[w.move] = p;
      assert.ok(winningPath(cells, n, p) || !wins(cells, 3 - p), 'and its move keeps the win');
      cells[w.move] = 0;
    }
  }
  assert.ok(proved > won * 0.8, `${proved} of ${won} won positions proved`);
  assert.ok(deep > 6, `${deep} of them more than a move deep`);
});

test('what it proves with the chains tied is so as well', () => {
  const n = 5, R = createReader(n), wins = solver(n), rand = dice(17);
  let more = 0, tried = 0;
  for (let k = 0; k < 160; k++) {
    const cells = scattered(n, 12 + k % 4, rand);
    if (winningPath(cells, n, WOOD) || winningPath(cells, n, STONE)) continue;
    for (const p of [WOOD, STONE]) {
      const before = cells.join(''), w = R.wins(cells, p, 5, 6), f = R.tied.wins(cells, p, 5, 60);          // the first has so few looks that it often gives up
      assert.equal(cells.join(''), before);
      if (!f || f.move < 0) continue;
      if (!w) more++;
      tried++;
      cells[f.move] = p;
      assert.ok(winningPath(cells, n, p) || !wins(cells, 3 - p), `${p} on ${before}`);
      cells[f.move] = 0;
      const x = cells.indexOf(0, k % 20);
      if (x >= 0 && R.tied.after(cells, p, x, 4, 60)) { cells[x] = p; assert.ok(!wins(cells, 3 - p), `${x} for ${p} on ${before}`); cells[x] = 0; more++; }
    }
  }
  assert.ok(more > 5 && tried > 50, `${more} more, of ${tried}`);
});

test('a long ladder home is no trouble', () => {
  // the runner is at h2; h3, h4, h5 and so on follow, each answered at the bank, and h7 is waiting
  const n = 9, R = createReader(n), cells = Int8Array.from('000000102020010012001000200100000000000000000000020000000000000000000010000002000'), x = 25;
  assert.equal(R.after(cells, WOOD, x, 7, 3000), null);          // too much to go through as it is
  const h = R.tied.after(cells, WOOD, x, 7, 3000);
  assert.equal(h && h.depth, 3);
  cells[x] = WOOD;
  for (const [reply] of h.answers) { cells[reply] = STONE; assert.ok(R.tied.wins(cells, WOOD, h.depth, 3000), `${reply}`); cells[reply] = 0; }
});

test('its answers hold, all the way to a chain that can\'t be stopped', () => {
  const n = 7, R = createReader(n), F = createFinisher(n), rand = dice(21);
  let played = 0;
  for (let k = 0; k < 120; k++) {
    const cells = scattered(n, 14 + k % 2, rand), p = 1 + k % 2;
    if (F.gaps(cells, 3 - p) >= 0) continue;
    const w = R.wins(cells, p, 4, 4000);
    if (!w || w.depth < 2) continue;
    played++;
    const h = R.after(cells, p, w.move, w.depth - 1, 4000);
    assert.equal(h.depth, w.depth - 1);
    // whatever the other side does next, there is a win in as many moves or fewer
    cells[w.move] = p;
    for (let x = 0; x < n * n; x++) {
      if (cells[x]) continue;
      cells[x] = 3 - p;
      const next = R.wins(cells, p, h.depth, 20000);
      assert.ok(next && next.depth <= h.depth, `an answer to ${x}`);
      cells[x] = 0;
    }
  }
  assert.ok(played >= 5, `${played} positions followed`);
});

test('a win it says takes so many moves is found again when allowed no more than that', () => {
  const n = 9, R = createReader(n), rand = dice(5);
  let seen = 0;
  // one that finish.js sees and threats() doesn't comes up on the way here
  const odd = Int8Array.from('000001000000000001002201220000000100010000120001000220200100022001000000100012000'), check = (cells, p) => {
    const w = R.wins(cells, p, 5, 3000);
    if (!w || w.depth < 2) return;
    seen++;
    const h = R.after(cells, p, w.move, w.depth - 1, 20000);
    assert.ok(h && h.depth <= w.depth - 1, `${w.depth} moves on ${cells.join('')}`);
  };
  check(odd, WOOD);
  assert.equal(seen, 1);
  for (let k = 0; k < 150; k++) check(scattered(n, 22 + k % 7, rand), 1 + k % 2);
  assert.ok(seen > 9, `${seen} of them`);
});

test('a chain one piece short is seen as finish.js sees it', () => {
  const n = 9, R = createReader(n), F = createFinisher(n), rand = dice(3);
  for (let k = 0; k < 150; k++) {
    const cells = scattered(n, 24 + k % 9, rand);
    for (const p of [WOOD, STONE]) {
      const ways = R.threats(cells, p), home = F.finish(cells, p);
      if (F.gaps(cells, p) >= 0) assert.equal(ways[0].move, -1);
      else assert.equal(ways.length > 0, !!home);
    }
  }
});

test('once nothing can stop it, the way home joins the banks', () => {
  const rand = dice(11);
  let homes = 0;
  for (let k = 0; k < 6000 && homes < 60; k++) {
    const n = 7, R = createReader(n), cells = scattered(n, 16 + k % 9, rand), p = 1 + k % 2;
    if (winningPath(cells, n, 3 - p) || winningPath(cells, n, p) || R.threats(cells, p)[0]?.move !== -1) { if (k % 50 === 0 && !(R.threats(cells, p)[0]?.move === -1)) assert.equal(R.home(cells, p), null); continue; }
    const before = cells.join(''), home = R.home(cells, p);
    homes++;
    assert.equal(cells.join(''), before);
    home.forEach((c, i) => { assert.equal(cells[c], 0, `${c} is open`); cells[c] = i % 2 ? p : 3 - p; });
    assert.ok(home.length % 2 === 0 && winningPath(cells, n, p), before);
  }
  assert.equal(homes, 60);
});

test('it stops where it is told to', () => {
  const R = createReader(11), cells = new Int8Array(121), t = performance.now();
  assert.equal(R.wins(cells, WOOD, 8, 300), null);
  assert.ok(performance.now() - t < 2000);
});
