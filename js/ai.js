// FarBank's CPU opponent: Monte-Carlo tree search with RAVE (rapid action value estimation).
//
// Hex suits this well. A random playout can fill the whole board, which always has exactly one winner,
// and since only the final colouring matters, "all moves as first" statistics are unusually reliable.
// The playouts answer intrusions into bridges (and into bridge-to-edge templates). That one pattern
// makes random games look far more like real ones. Before searching, the engine checks for wins in
// one and blocks the opponent's.
//
// Everything is in flat typed arrays so a search makes no garbage. The module is pure (no DOM), so it
// runs in a Web Worker (see ai-worker.js), or on the main thread in time slices as a fallback.

import { geometry, DIRS, WOOD, STONE, EMPTY } from './hex.js';

export const LEVELS = {
  // iterations: hard cap; ms: time cap; temp > 0 samples among good moves instead of taking the best.
  apprentice: { iterations: 1400, ms: 600, temp: 0.85, label: 'Apprentice' },
  journeyman: { iterations: 26000, ms: 1600, temp: 0, label: 'Journeyman' },
  master: { iterations: 160000, ms: 4200, temp: 0, label: 'Master' },
  hint: { iterations: 40000, ms: 1300, temp: 0, label: 'Hint' },
  // The coach: studying the player's position while they think (at least Master's search), and a
  // shorter look at the position a move leaves behind.
  coach: { iterations: 260000, ms: 9000, temp: 0, label: 'Coach' },
  judge: { iterations: 60000, ms: 1600, temp: 0, label: 'Coach' },
  review: { iterations: 30000, ms: 900, temp: 0, label: 'Coach' },
};

const MAX_SLOTS = 2_000_000;   // child records shared by all nodes (about 44 MB in all)
const EXPAND_AT = 8;           // visits a child needs before it gets a node of its own
const RAVE_K = 900;            // RAVE weight: beta = sqrt(K / (3n + K))
const EXPLORE = 0.08;
const PRIOR_N = 18;            // weight of the hand-written prior, in virtual AMAF visits

export function createSearcher(n) {
  const g = geometry(n);
  const S = n * n, ring = g.ring, col = g.col, row = g.row;
  const MAX_NODES = Math.max(2000, Math.floor(MAX_SLOTS / Math.max(1, S)));

  // Node table
  const nodeStart = new Int32Array(MAX_NODES);
  const nodeCount = new Int32Array(MAX_NODES);
  const nodeVisits = new Float64Array(MAX_NODES);
  const nodeToMove = new Int8Array(MAX_NODES);
  // Child slots
  const slotMove = new Int16Array(MAX_SLOTS);
  const slotN = new Float32Array(MAX_SLOTS), slotW = new Float32Array(MAX_SLOTS);
  const slotRN = new Float32Array(MAX_SLOTS), slotRW = new Float32Array(MAX_SLOTS);
  const slotChild = new Int32Array(MAX_SLOTS);
  let nodesUsed = 0, slotsUsed = 0;

  // Scratch state for one simulation
  const rootCells = new Int8Array(S), board = new Int8Array(S), played = new Int8Array(S);
  const rootEmpty = new Int16Array(S), emptyList = new Int16Array(S), emptyPos = new Int16Array(S);
  let rootEmptyCount = 0, emptyCount = 0, rootToMove = WOOD, rootLast = -1;
  const pathNode = new Int32Array(S + 2), pathSlot = new Int32Array(S + 2);
  const stack = new Int16Array(S), seen = new Int32Array(S);
  let seenGen = 1;
  const saves = new Int16Array(6);

  let seed = (Date.now() ^ 0x9e3779b9) >>> 0 || 1;
  const rand = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 4294967296; };

  const owner = (x, cells) => (x >= 0 ? cells[x] : x === -1 ? WOOD : x === -2 ? STONE : EMPTY);

  // Is player p connected edge to edge on `cells`?
  function connected(cells, p) {
    const gen = ++seenGen;
    let top = 0;
    for (let k = 0; k < n; k++) {
      const i = p === WOOD ? k * n : k;
      if (cells[i] === p) { seen[i] = gen; stack[top++] = i; }
    }
    while (top > 0) {
      const i = stack[--top];
      if (p === WOOD ? col[i] === n - 1 : row[i] === n - 1) return true;
      const b = i * 6;
      for (let k = 0; k < 6; k++) {
        const j = ring[b + k];
        if (j >= 0 && cells[j] === p && seen[j] !== gen) { seen[j] = gen; stack[top++] = j; }
      }
    }
    return false;
  }

  // Cells where player p would connect at once.
  function winningCells(cells, p) {
    const out = [];
    for (let i = 0; i < S; i++) {
      if (cells[i] !== EMPTY) continue;
      // quick filter: a winning stone must touch p's stones or p's edges
      let touches = false;
      const b = i * 6;
      for (let k = 0; k < 6 && !touches; k++) { const x = ring[b + k]; touches = owner(x, cells) === p; }
      if (!touches) continue;
      cells[i] = p;
      if (connected(cells, p)) out.push(i);
      cells[i] = EMPTY;
    }
    return out;
  }

  // Hand-written prior for player p moving at cell m on `cells` (a win-rate estimate around 0.5).
  function prior(cells, p, m, stonesOnBoard) {
    const q = 3 - p, b = m * 6;
    let v = 0.5, ownAdj = 0, oppAdj = 0;
    for (let k = 0; k < 6; k++) {
      const a = ring[b + k];
      if (a < 0) continue;
      if (cells[a] === p) ownAdj++; else if (cells[a] === q) oppAdj++;
    }
    // Bridge patterns around m: neighbours a, mid, c in cyclic order.
    for (let k = 0; k < 6; k++) {
      const a = ring[b + k], mid = ring[b + (k + 1) % 6], c = ring[b + (k + 2) % 6];
      const oa = owner(a, cells), oc = owner(c, cells);
      // m saves our bridge a–c whose other carrier (mid) was taken
      if (oa === p && oc === p && mid >= 0 && cells[mid] === q) v += 0.22;
      // m breaks the opponent's bridge only if its other carrier is taken already (otherwise it's futile)
      if (oa === q && oc === q && mid >= 0 && cells[mid] === p) v += 0.08;
    }
    // m makes a fresh bridge to one of our stones (both carriers empty)
    for (let k = 0; k < 6; k++) {
      const mid1 = ring[b + k], mid2 = ring[b + (k + 1) % 6];
      if (mid1 < 0 || mid2 < 0 || cells[mid1] !== EMPTY || cells[mid2] !== EMPTY) continue;
      // the cell across the pair (mid1, mid2) from m
      const far = bridgeFar(m, k);
      if (far >= 0 && cells[far] === p) { v += 0.05; break; }
    }
    if (oppAdj) v += 0.03 + 0.01 * Math.min(oppAdj, 3);
    if (ownAdj >= 3) v -= 0.05;          // filling in our own shape is usually slow
    // Early on, prefer the middle and avoid the rim.
    if (stonesOnBoard < Math.max(4, n >> 1)) {
      const r = row[m], c = col[m];
      const d = Math.min(r, c, n - 1 - r, n - 1 - c);
      v += 0.03 * Math.min(d, 3) - (d === 0 ? 0.04 : 0);
    } else {
      const r = row[m], c = col[m];
      if (Math.min(r, c, n - 1 - r, n - 1 - c) === 0 && ownAdj + oppAdj === 0) v -= 0.04;
    }
    return Math.min(0.95, Math.max(0.05, v));
  }

  // Bridge partner of cell m through the neighbour pair k, k+1 (or -1 off-board).
  const bridgeOff = [];
  for (let k = 0; k < 6; k++) {
    const d1 = DIRS[k], d2 = DIRS[(k + 1) % 6];
    bridgeOff.push([d1[0] + d2[0], d1[1] + d2[1]]);
  }
  function bridgeFar(m, k) {
    const r = row[m] + bridgeOff[k][0], c = col[m] + bridgeOff[k][1];
    return r >= 0 && r < n && c >= 0 && c < n ? r * n + c : -1;
  }

  function newNode(toMove, cells, empties, count) {
    if (nodesUsed >= MAX_NODES || slotsUsed + count > MAX_SLOTS) return -1;
    const id = nodesUsed++;
    nodeStart[id] = slotsUsed; nodeCount[id] = count; nodeVisits[id] = 0; nodeToMove[id] = toMove;
    const stones = S - count;
    for (let j = 0; j < count; j++) {
      const s = slotsUsed++, m = empties[j];
      slotMove[s] = m; slotN[s] = 0; slotW[s] = 0; slotChild[s] = -1;
      const pr = prior(cells, toMove, m, stones);
      slotRN[s] = PRIOR_N; slotRW[s] = PRIOR_N * pr;
    }
    return id;
  }

  function select(node) {
    const start = nodeStart[node], end = start + nodeCount[node];
    const logN = Math.log(nodeVisits[node] + 1);
    let best = start, bestV = -1e9;
    for (let s = start; s < end; s++) {
      const nn = slotN[s], rn = slotRN[s];
      const q = nn > 0 ? slotW[s] / nn : 0.5;
      const r = slotRW[s] / rn;
      const beta = Math.sqrt(RAVE_K / (3 * nn + RAVE_K));
      const v = (1 - beta) * q + beta * r + EXPLORE * Math.sqrt(logN / (nn + 1));
      if (v > bestV) { bestV = v; best = s; }
    }
    return best;
  }

  function take(m, p) {
    board[m] = p; played[m] = p;
    const idx = emptyPos[m], last = emptyList[--emptyCount];
    emptyList[idx] = last; emptyPos[last] = idx;
    emptyList[emptyCount] = m; emptyPos[m] = emptyCount;
  }

  // Fill the rest of the board, answering bridge intrusions; returns the winner.
  function playout(p, last) {
    while (emptyCount > 0) {
      let mv = -1;
      if (last >= 0) {
        const b = last * 6;
        let ns = 0;
        for (let k = 0; k < 6; k++) {
          const mid = ring[b + (k + 1) % 6];
          if (mid < 0 || board[mid] !== EMPTY) continue;
          if (owner(ring[b + k], board) === p && owner(ring[b + (k + 2) % 6], board) === p) saves[ns++] = mid;
        }
        if (ns) mv = saves[ns === 1 ? 0 : (rand() * ns) | 0];
      }
      if (mv < 0) mv = emptyList[(rand() * emptyCount) | 0];
      take(mv, p);
      last = mv; p = 3 - p;
    }
    return connected(board, WOOD) ? WOOD : STONE;
  }

  function iterate() {
    board.set(rootCells);
    emptyList.set(rootEmpty); emptyCount = rootEmptyCount;
    for (let j = 0; j < emptyCount; j++) emptyPos[emptyList[j]] = j;
    let node = 0, p = rootToMove, last = rootLast, depth = 0;
    for (;;) {
      const s = select(node);
      const m = slotMove[s];
      pathNode[depth] = node; pathSlot[depth] = s; depth++;
      take(m, p);
      last = m; p = 3 - p;
      if (emptyCount === 0) break;
      let child = slotChild[s];
      if (child < 0) {
        if (slotN[s] + 1 >= EXPAND_AT) {
          child = newNode(p, board, emptyList, emptyCount);
          if (child >= 0) slotChild[s] = child;
        }
        if (child < 0) break;
      }
      node = child;
    }
    const winner = playout(p, last);
    for (let d = 0; d < depth; d++) {
      const nd = pathNode[d], s = pathSlot[d], mover = nodeToMove[nd];
      const win = winner === mover ? 1 : 0;
      nodeVisits[nd] += 1;
      slotN[s] += 1; slotW[s] += win;
      const start = nodeStart[nd], end = start + nodeCount[nd];
      for (let t = start; t < end; t++) {
        if (played[slotMove[t]] === mover) { slotRN[t] += 1; slotRW[t] += win; }
      }
    }
  }

  // ----- public API -------------------------------------------------------------------------------

  // Opening moves are chosen by rule; searching an empty board is slow and teaches little.
  function openingMove(cells, toMove, swapRule, stones) {
    if (stones !== 0) return -1;
    const mid = (n - 1) >> 1;
    if (!swapRule || n <= 4) {
      // the centre, or a step away from it for variety on bigger boards
      const opts = [mid * n + mid];
      if (n >= 9 && n % 2 === 1) opts.push((mid - 1) * n + mid + 1, (mid + 1) * n + mid - 1);
      return opts[(rand() * opts.length) | 0];
    }
    // Under the swap rule, open on the rim, away from the sharp corners, so the answer is a real choice.
    const opts = [];
    for (let i = 0; i < S; i++) {
      const r = row[i], c = col[i];
      const d = Math.min(r, c, n - 1 - r, n - 1 - c);
      const sharp = Math.min(r + c, 2 * (n - 1) - r - c);
      if (d === 0 && sharp >= 3 && Math.abs(r - c) >= 2) opts.push(i);
    }
    return opts.length ? opts[(rand() * opts.length) | 0] : mid * n + mid;
  }

  // Should the Mason claim the Woodsman's opening stone?
  function wantsSwap(cell) {
    const r = row[cell], c = col[cell];
    const d = Math.min(r, c, n - 1 - r, n - 1 - c);
    const sharp = Math.min(r + c, 2 * (n - 1) - r - c);
    if (n <= 5) return d >= 1;
    return d >= 2 || (d === 1 && sharp > 2);
  }

  // Start a search. Returns a job: call run(ms) until done, then read result.
  // With `study`, it is the coach's look at a position rather than a move to play: no opening book or
  // swap, and the result is a study (see summary) that can be read at any time and cut short with stop().
  function start({ cells, toMove, level = 'journeyman', swapAllowed = false, swapRule = false, study = false }) {
    const L = LEVELS[level] || LEVELS.journeyman;
    rootCells.set(cells);
    rootToMove = toMove;
    rootEmptyCount = 0;
    let stones = 0;
    for (let i = 0; i < S; i++) { if (cells[i] === EMPTY) rootEmpty[rootEmptyCount++] = i; else stones++; }
    const job = { done: false, result: null, iterations: 0, run: null };
    const finish = res => { job.done = true; job.result = res; job.run = () => job; return job; };

    if (rootEmptyCount === 0) return finish(study ? { study: true, value: 0.5, best: -1, moves: [], iterations: 0, visits: 0 } : { move: -1, reason: 'full' });
    if (study) return startStudy(job, finish, L, toMove);

    if (swapAllowed && toMove === STONE && stones === 1) {
      const opening = cells.findIndex(v => v === WOOD);
      if (opening >= 0 && wantsSwap(opening)) return finish({ move: 'swap', reason: 'swap' });
    }
    const open = openingMove(cells, toMove, swapRule, stones);
    if (open >= 0) return finish({ move: open, reason: 'opening' });

    const scratch = Int8Array.from(cells);
    const wins = winningCells(scratch, toMove);
    if (wins.length) return finish({ move: wins[0], reason: 'win', winrate: 1 });
    const threats = winningCells(scratch, 3 - toMove);
    if (threats.length === 1) return finish({ move: threats[0], reason: 'block' });

    nodesUsed = 0; slotsUsed = 0;
    rootLast = -1;
    newNode(toMove, rootCells, rootEmpty, rootEmptyCount);
    // When the opponent threatens to win in several places we are lost in theory; still make them find it.
    const t0 = now();
    job.run = budgetMs => {
      const tEnd = now() + budgetMs;
      while (!job.done) {
        for (let k = 0; k < 64 && job.iterations < L.iterations; k++) { iterate(); job.iterations++; }
        const t = now();
        if (job.iterations >= L.iterations || t - t0 >= L.ms) { finish(pick(L, job.iterations, threats)); break; }
        if (t >= tEnd) break;
      }
      return job;
    };
    return job;
  }

  function pick(L, iterations, threats) {
    const start0 = nodeStart[0], end0 = start0 + nodeCount[0];
    let best = start0;
    for (let s = start0; s < end0; s++) if (slotN[s] > slotN[best] || (slotN[s] === slotN[best] && slotRW[s] / slotRN[s] > slotRW[best] / slotRN[best])) best = s;
    let chosen = best;
    if (L.temp > 0) {
      // Sample from moves that got a fair share of attention, weighted by visits.
      const cands = [];
      let total = 0;
      for (let s = start0; s < end0; s++) {
        if (slotN[s] >= slotN[best] * 0.25) { const w = Math.pow(slotN[s], 1 / L.temp); cands.push([s, w]); total += w; }
      }
      let x = rand() * total;
      for (const [s, w] of cands) { x -= w; if (x <= 0) { chosen = s; break; } }
    }
    let move = slotMove[chosen];
    // If we're lost anyway, at least block one of the threats so the opponent must see the other.
    if (threats.length > 1 && !threats.includes(move)) move = threats[0];
    const nn = slotN[chosen];
    return { move, reason: 'search', iterations, winrate: nn > 0 ? slotW[chosen] / nn : 0.5, nodes: nodesUsed };
  }

  // The coach's study of a position: every move the search looked at, with how much attention it got
  // (visits) and how often the side to move went on to win after it (w), best first.
  function startStudy(job, finish, L, toMove) {
    const scratch = Int8Array.from(rootCells);
    const wins = winningCells(scratch, toMove);
    if (wins.length) return finish({ study: true, value: 1, best: wins[0], moves: wins.map(m => ({ move: m, n: 1, w: 1 })), iterations: 0, visits: 0, reason: 'win' });
    const threats = winningCells(scratch, 3 - toMove);
    nodesUsed = 0; slotsUsed = 0;
    rootLast = -1;
    newNode(toMove, rootCells, rootEmpty, rootEmptyCount);
    const t0 = now();
    job.summary = () => summary(job.iterations, threats);
    job.stop = () => { if (!job.done) finish(job.summary()); return job; };
    job.run = budgetMs => {
      const tEnd = now() + budgetMs;
      while (!job.done) {
        for (let k = 0; k < 64 && job.iterations < L.iterations; k++) { iterate(); job.iterations++; }
        const t = now();
        if (job.iterations >= L.iterations || t - t0 >= L.ms) { finish(job.summary()); break; }
        if (t >= tEnd) break;
      }
      return job;
    };
    return job;
  }

  function summary(iterations, threats) {
    const start0 = nodeStart[0], end0 = start0 + nodeCount[0];
    const moves = [];
    for (let s = start0; s < end0; s++) if (slotN[s] > 0) moves.push({ move: slotMove[s], n: slotN[s], w: slotW[s] / slotN[s] });
    moves.sort((a, b) => b.n - a.n || b.w - a.w);
    let top = moves[0];
    // Facing a single winning threat, the block is the only move; the search sees that sooner or later
    if (threats.length === 1) top = moves.find(m => m.move === threats[0]) || { move: threats[0], n: 0, w: top ? top.w : 0.5 };
    // Facing two, the game is lost whatever is played
    const value = threats.length > 1 ? Math.min(top ? top.w : 0, 0.02) : top ? top.w : 0.5;
    return { study: true, value, best: top ? top.move : -1, moves: moves.slice(0, 48), iterations, visits: nodeVisits[0], threats: threats.slice(0, 4) };
  }

  // Convenience: run a whole search synchronously (used in the worker and in tests).
  function choose(opts) {
    const job = start(opts);
    while (!job.done) job.run(1e9);
    return job.result;
  }

  return { start, choose, winningCells: (cells, p) => winningCells(Int8Array.from(cells), p), wantsSwap };
}

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
