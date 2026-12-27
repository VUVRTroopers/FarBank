// Finishing a won game. The search only asks whether a move wins, never how soon, so once a game is won
// it is as happy to build in a far corner as to close the last gap. This looks for a win that can be
// proved, and takes the shortest way home.
//
// The proof: two pieces that share two empty neighbours (a bridge) are as good as joined, and so is a
// piece in the second row with two empty cells before its own edge: whichever cell the opponent takes,
// the other one joins them. A chain of such links from edge to edge, no two leaning on the same cell,
// can't be stopped. Every move here leaves such a chain with fewer links to fill than before.

import { geometry, DIRS, WOOD, EMPTY } from './hex.js';

export function createFinisher(n) {
  const { col, row } = geometry(n), S = n * n, FAR = S;
  const at = (r, c) => (r < 0 || c < 0 || r >= n || c >= n ? -1 : r * n + c);
  // around each cell: its neighbours, and the cells a bridge away with the two cells between
  const near = [], over = [];
  for (let i = 0; i < S; i++) {
    const step = DIRS.map(([r, c]) => at(row[i] + r, col[i] + c));
    near.push(step.filter(j => j >= 0));
    over.push(DIRS.map(([r, c], k) => {
      const [r2, c2] = DIRS[(k + 1) % 6];
      return [at(row[i] + r + r2, col[i] + c + c2), step[k], step[(k + 1) % 6]];
    }).filter(([j]) => j >= 0));
  }
  const cost = new Int16Array(S + 1), from = new Int16Array(S + 1), gapA = new Int16Array(S + 1), gapB = new Int16Array(S + 1);
  const done = new Uint8Array(S + 1);

  // How many links of p's unstoppable chain are still to be filled, or -1 if there is no such chain.
  function gaps(cells, p) {
    const place = i => (p === WOOD ? col[i] : row[i]);
    cost.fill(9999); done.fill(0);
    const relax = (j, c, prev, a, b) => { if (!done[j] && c < cost[j]) { cost[j] = c; from[j] = prev; gapA[j] = a; gapB[j] = b; } };
    // the two empty cells between a second-row piece and an edge
    const landing = (i, edge) => { const e = near[i].filter(j => place(j) === edge && cells[j] === EMPTY); return e.length === 2 ? e : null; };
    for (let i = 0; i < S; i++) {
      if (cells[i] !== p) continue;
      if (place(i) === 0) relax(i, 0, -1, -1, -1);
      else if (place(i) === 1) { const e = landing(i, 0); if (e) relax(i, 1, -1, e[0], e[1]); }
    }
    const spare = (i, a, b) => { for (let j = i; j >= 0; j = from[j]) if (gapA[j] === a || gapA[j] === b || gapB[j] === a || gapB[j] === b) return false; return true; };
    for (;;) {
      let i = -1;
      for (let j = 0; j <= S; j++) if (!done[j] && cost[j] < 9999 && (i < 0 || cost[j] < cost[i])) i = j;
      if (i < 0) return -1;
      if (i === FAR) return cost[FAR];
      done[i] = 1;
      if (place(i) === n - 1) relax(FAR, cost[i], i, -1, -1);
      else if (place(i) === n - 2) { const e = landing(i, n - 1); if (e && spare(i, e[0], e[1])) relax(FAR, cost[i] + 1, i, e[0], e[1]); }
      for (const j of near[i]) if (cells[j] === p) relax(j, cost[i], i, -1, -1);
      for (const [j, a, b] of over[i]) if (cells[j] === p && cells[a] === EMPTY && cells[b] === EMPTY && spare(i, a, b)) relax(j, cost[i] + 1, i, a, b);
    }
  }

  // The links of p's unstoppable chain that are still to be filled, as pairs of empty cells: whichever of
  // a pair is taken, the other one joins them. None if there is no such chain.
  function links(cells, p) {
    const out = [];
    if (gaps(cells, p) >= 0) for (let j = FAR; j >= 0; j = from[j]) if (gapA[j] >= 0) out.push([gapA[j], gapB[j]]);
    return out;
  }

  // The move for p, to play now, that leaves the shortest unstoppable chain, how many links that leaves,
  // and every move that leaves such a chain with, in `lefts`, how many links each would leave:
  // { move, left, sure, lefts }, or null.
  function finish(position, p) {
    const cells = Int8Array.from(position);
    let best = null;
    const sure = [], lefts = [];
    for (let i = 0; i < S; i++) {
      if (cells[i] !== EMPTY) continue;
      cells[i] = p;
      const left = gaps(cells, p);
      cells[i] = EMPTY;
      if (left < 0) continue;
      sure.push(i); lefts.push(left);
      if (!best || left < best.left) best = { move: i, left, sure, lefts };
    }
    return best;
  }
  // The way home from an unstoppable chain: its links filled in one after another, as the cells would be played,
  // the other side's first. null if there is no such chain.
  const home = (cells, p) => (gaps(cells, p) < 0 ? null : links(cells, p).flatMap(([a, b]) => (Math.random() < 0.5 ? [a, b] : [b, a])));

  return { finish, gaps, links, home };
}
