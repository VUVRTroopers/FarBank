// Composes ladder puzzles for Training, for js/ladder-set.js: positions with one winning move, which either runs
// a ladder home or puts the piece it will run to in its way.
//   node tools/ladders/compose.mjs size seconds out.jsonl
//
// Each starts as a sketch: the Woodsman's chain from the near bank to a piece a row or two from the far one, the
// Mason right in front of it, and a few pieces about. If some move there wins, provably, by a ladder, the other
// moves that win are closed off one at a time, taking back whatever spoils it, until that move is the only one.
// Then whatever isn't needed comes off, and the sides are evened out. What is left is turned into puzzles by
// collect.mjs, which has the last word.

import { appendFileSync } from 'node:fs';
import { createReader } from '../../js/ahead.js';
import { createFinisher } from '../../js/finish.js';
import { laddersOn } from '../../js/ladders.js';
import { explain } from '../../js/reasons.js';
import { WOOD, STONE, EMPTY } from '../../js/hex.js';

const [, , size, seconds, file] = process.argv;
const n = Number(size), S = n * n, R = createReader(n), F = createFinisher(n), L = laddersOn(n), V = L.viewsOf(WOOD)[1];
const p = WOOD, q = STONE, DEEP = 6, READ = 1500;
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1)), pick = list => list[rnd(0, list.length - 1)];
const shuffled = list => list.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
const count = (c, v) => c.reduce((sum, x) => sum + (x === v), 0);

// What makes x a ladder worth finding, or null: a run long enough to have to be read out.
function ladder(c, x) {
  const why = explain(c, n, p, x), run = why.run;
  if (why.name === 'ladderHome' && run.steps >= 3) return { kind: 'home', steps: run.steps };
  if (why.name !== 'ladderAhead') return null;
  const before = L.all(c, p).find(r => r.head === run.head && r.s === run.s && r.far === run.far);
  return before && before.steps >= 2 ? { kind: 'ahead', steps: before.steps } : null;
}
const wins = (c, x, deep = DEEP, read = READ) => R.after(c, p, x, deep, read / 3) || R.tied.after(c, p, x, deep, read);
const quiet = c => F.gaps(c, p) < 0 && F.gaps(c, q) < 0;
// the moves that might win as well
const likely = (c, x) => R.likely(c, p, 16).filter(i => i !== x);

// are the cells (i, j) and (a, b) next to each other, seen from the far bank?
const touch = (i, j, a, b) => { const r = a - i, c = b - j; return Math.max(Math.abs(r), Math.abs(c), Math.abs(r + c)) === 1; };

function sketch() {
  const c = new Int8Array(S), s = pick([1, -1]), H = Math.random() < 0.85 ? 1 : 2;
  const t = s > 0 ? rnd(1, n - 5) : rnd(4, n - 2), x = V.at(H, t), [back, front] = V.below(x, s);
  if (x < 0 || back < 0 || front < 0) return null;
  c[x] = p; c[front] = q; c[back] = q;
  // over the runner's shoulder: with a piece of its own there it could jump ahead, and wouldn't need to run
  const shoulder = V.at(H + 1, s > 0 ? t : t - 1);
  const low = s > 0 ? 0 : 1, chain = [[H, t]], links = new Set();
  for (let h = H, u = t; h < n - 2;) {                  // back to the near bank, by bridges and steps
    const ways = [[2, -1], [2, -1], [1, 0], [1, -1], [1, -2], [1, 1]].map(([a, b]) => [h + a, u + b]).filter(([a, b]) => { const i = V.at(a, b); return i >= 0 && !c[i] && i !== shoulder && (h > 3 || b >= low); });
    if (!ways.length) return null;
    const [a, b] = pick(ways);
    // a bridge leans on the two cells between: they stay open
    for (const [i, j] of [[h + 1, u], [h + 1, u - 1], [h, u - 1], [h, u + 1]]) if (touch(i, j, a, b)) links.add(V.at(i, j));
    [h, u] = [a, b];
    c[V.at(h, u)] = p; chain.push([h, u]);
  }
  const put = (v, h, u) => { const i = V.at(h, u); if (i >= 0 && !c[i] && !links.has(i)) c[i] = v; };
  if (chain[chain.length - 1][0] === n - 2) { const [h, u] = chain[chain.length - 1]; links.add(V.at(h + 1, u)); links.add(V.at(h + 1, u - 1)); }
  // the Mason has followed it here: a wall behind, too
  const reach = rnd(2, 5);
  for (const [h, u] of chain) if (h > 1 && h <= reach) for (let b = s > 0 ? u : u + 1, k = 0; k < 2; b -= s, k++) {
    const i = V.at(h - 1, b);
    if (i >= 0 && !c[i] && !links.has(i)) { c[i] = q; break; }
  }
  const room = s > 0 ? n - 1 - t : t;
  if (room >= 5 && Math.random() < 0.8) {              // someone to run to, and the Mason's roof over the way there
    const to = rnd(4, Math.min(8, room)), roof = rnd(H + 1, H + 3);
    put(p, rnd(1, 2), t + s * to);
    if (shoulder >= 0 && Math.random() < 0.7) put(q, H + 1, s > 0 ? t : t - 1);
    for (let k = rnd(0, 1); k < to; k += rnd(1, 2)) if (Math.random() < 0.7) put(q, roof, t + s * k);
  } else { put(q, rnd(0, 2), t + s * rnd(3, 5)); put(p, rnd(2, 4), t + s * rnd(1, 5)); }   // or nothing, and a second way to get about
  for (let k = rnd(2, 5); k > 0; k--) put(q, rnd(1, 4), t + s * rnd(-3, 6));
  return c;
}

// The moves the ladders on the board suggest: to run one that gets home, or to stand in the way of one that doesn't.
function offered(c) {
  const out = new Set();
  for (const r of L.all(c, p)) {
    if (r.home) { if (r.steps >= 3 && r.on >= 0) out.add(r.path[0]); continue; }
    if (r.steps < 2 || L.held(c, r)) continue;
    for (let h = 1; h < 5; h++) for (let k = 1; k < 8; k++) {
      const i = V.at(h, V.on(r.head) + r.s * k);
      if (i >= 0 && i !== r.path[0] && c[i] === EMPTY && L.catches(c, r, i)) out.add(i);
    }
  }
  return shuffled([...out]);
}

// Close off everything else that wins. c is changed; false if it can't be done.
function only(c, x, end) {
  for (let k = 0; k < 40 && Date.now() < end; k++) {
    const rival = likely(c, x).find(i => wins(c, i));
    if (rival === undefined) return true;
    const near = [rival, ...shuffled([...Array(S).keys()].filter(i => c[i] === EMPTY && i !== x && i !== rival && far(i, rival) <= 2)).slice(0, 5)];
    let ok = false;
    for (const spot of near) {
      c[spot] = q;
      if (quiet(c) && ladder(c, x) && wins(c, x) && !wins(c, rival)) { ok = true; break; }
      c[spot] = EMPTY;
    }
    if (!ok) return false;
  }
  return false;
}
function far(a, b) { const r = Math.floor(a / n) - Math.floor(b / n), c = a % n - b % n; return Math.max(Math.abs(r), Math.abs(c), Math.abs(r + c)); }

const holds = (c, x) => quiet(c) && !!ladder(c, x) && !!wins(c, x) && !likely(c, x).some(i => wins(c, i));
const stop = Date.now() + seconds * 1000, seen = { tries: 0, ladder: 0, only: 0, kept: 0 };
while (Date.now() < stop) {
  seen.tries++;
  const c = sketch();
  if (!c || !quiet(c)) continue;
  if (R.wins(c, p, 1, 1)) continue;
  const x = offered(c).find(i => ladder(c, i) && wins(c, i));
  if (x === undefined) continue;
  seen.ladder++;
  if (!only(c, x, stop)) continue;
  seen.only++;
  // whatever isn't needed comes off
  for (const i of shuffled([...Array(S).keys()].filter(i => c[i]))) { const v = c[i]; c[i] = EMPTY; if (!holds(c, x)) c[i] = v; }
  // and the sides are made even, with pieces where they change nothing
  for (const i of shuffled([...Array(S).keys()])) {
    const over = count(c, q) - count(c, p);
    if (!over) break;
    if (c[i] || i === x) continue;
    c[i] = over > 0 ? p : q;
    if (!holds(c, x)) c[i] = EMPTY;
  }
  if (count(c, p) !== count(c, q)) continue;
  const w = wins(c, x), what = ladder(c, x);
  if (!w || w.depth < 2) continue;
  seen.kept++;
  appendFileSync(file, JSON.stringify({ n, cells: c.join(''), x, depth: w.depth, ...what }) + '\n');
}
console.log(`${n}x${n}: ${seen.tries} sketches, ${seen.ladder} with a ladder that wins, ${seen.only} where nothing else does, ${seen.kept} kept`);
