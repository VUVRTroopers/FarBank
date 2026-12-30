// FarBank's CPU opponent: Monte-Carlo tree search with RAVE (rapid action value estimation), guided by a small neural network, the judge (see judge.js).
//
// Hex suits this well. A random playout can fill the whole board, which always has exactly one winner,
// and since only the final colouring matters, "all moves as first" statistics are unusually reliable.
// The playouts answer intrusions into bridges (and into bridge-to-edge templates). That one pattern
// makes random games look far more like real ones. Before searching, the engine checks for wins in
// one and blocks the opponent's.
//
// Playouts alone read a small board well, but the number of ways a game can go grows so fast with the
// board that on a big one they mostly see noise: thinking for longer hardly helps. The judge makes up
// for it. Shown a position, it says at once where a strong player would look and who stands better, and
// the search spends its playouts there.
//
// Everything is in flat typed arrays so a search makes no garbage. The module is pure (no DOM), so it
// runs in a Web Worker (see ai-worker.js), or on the main thread in time slices as a fallback.

import { geometry, DIRS, WOOD, STONE, EMPTY } from './hex.js';
import { createFinisher } from './finish.js';

// The computer's ten levels (named in levels.js). They all play from the same network, and each looks at
// so many positions (`looks`) before it moves. The higher ones play the best move they found; the lower
// ones are careless, choosing among all the moves that caught their eye, and the looser one is (`loose`)
// the less it minds which. The first may even overlook that you're about to win (`misses`). They were set
// by matches, some 12,000 games, so that each is the same step up from the one before: it wins about two
// games in three on 7×7 and three in four on 13×13, where there is more to know. Where one figure
// wouldn't do for all four boards there is one for each, smallest first. The Master has no limit but the
// clock. To see how they stand to each other now, run tools/judge/ladder.mjs.
const LADDER = [
  { looks: 60, loose: 2.5, misses: 0.4 },
  { looks: 60, loose: 1.6 },
  { looks: 62, loose: 1.15 },
  { looks: 85, loose: 0.9 },
  { looks: 112, loose: [0.55, 0.65, 0.66, 0.69] },
  { looks: [390, 154, 130, 130], loose: [0, 0, 0.2, 0.2] },
  { looks: [800, 620, 430, 515] },
  { looks: [1900, 2250, 1400, 2000] },
  { looks: [5500, 9200, 6900, 8250] },
];
const forBoard = (v, n) => (Array.isArray(v) ? v[Math.min(3, Math.max(0, Math.round((n - 7) / 2)))] : v);

export const LEVELS = {
  // iterations: hard cap; ms: time cap; temp > 0 samples among the moves looked at instead of taking the
  // best, leaving out those with less than `wide` of its visits.
  // closes: takes the shortest way home once its win can be proved (see finish.js).
  // judge: from this size of board up, the search asks the network, and these caps hold instead.
  ...Object.fromEntries(LADDER.map(({ looks, loose = 0, misses = 0 }, k) => [k + 1, {
    // (without the network, plain playouts, each worth less)
    iterations: 1400 * (k + 1) ** 1.5 | 0, ms: 3000, temp: n => forBoard(loose, n), wide: 0, misses, closes: k > 2,
    judge: { from: 0, ms: masterMs, iterations: n => forBoard(looks, n) },
  }])),
  10: { iterations: 160000, ms: 4200, temp: 0, closes: true, judge: { from: 0, ms: masterMs } },
  hint: { iterations: 40000, ms: 1300, temp: 0, closes: true, judge: { from: 0, ms: 1300, iterations: 10000 } },
  // The coach: studying the player's position while they think, and a shorter look at the position a
  // move leaves behind.
  coach: { iterations: 260000, ms: 9000, temp: 0, judge: { from: 0, ms: 9000, iterations: 60000 } },
  judge: { iterations: 60000, ms: 1600, temp: 0, judge: { from: 0, ms: 1600, iterations: 12000 } },
  review: { iterations: 30000, ms: 900, temp: 0, judge: { from: 0, ms: 900, iterations: 6000 } },
};
function masterMs(n) { return 6000 - 700 * Math.max(0, 13 - n); }      // the big boards need the most thought
// It has room for boards up to 14×14. The menu's go to 13×13, but an opened record can be bigger: there the
// search manages on its own.
const JUDGE_TO = 14;
export const asksJudge = (level, n) => { const L = LEVELS[level]; return !!(L && L.judge && n >= L.judge.from && n <= JUDGE_TO); };

const MAX_SLOTS = 1_400_000;   // child records shared by all nodes (about 45 MB in all)
const RAVE_K = 900;            // RAVE weight: beta = sqrt(K / (3n + K))
// On its own the search tries moves by playout results, with a hand-written prior to start from.
const EXPAND_AT = 8;           // visits a child needs before it gets a node of its own
const EXPLORE = 0.08;
const PRIOR_N = 18;            // weight of the hand-written prior, in virtual AMAF visits
// With the judge, it tries them by the judge's hunches, and values them half by its verdicts on the
// positions they lead to and half by playouts.
const JUDGE_AT = 4;            // playouts a child needs before the judge is asked about it,
const JUDGE_AT_SLOW = 24;      // or if it has to run in plain JavaScript
const JUDGE_ROLLS = 2;         // playouts from each position reached
const HUNCH = 0.6;             // weight of the judge's hunches
const VERDICT = 0.5;           // share of a move's value that comes from its verdicts
const UNTRIED = 0.06;          // how far below its parent's value an untried move starts
const WORTH = 12;              // a judged visit tells about as much as this many plain playouts: studies
                               // are reported in those, so the coach can weigh either kind alike
const OFF = 3;                 // beyond a corner of the board

export function createSearcher(n) {
  const g = geometry(n);
  const S = n * n, col = g.col, row = g.row, finisher = createFinisher(n);

  // The board is searched with a border round it, so a stone's neighbours are always there to look at:
  // the Woodsman's banks left and right, the Mason's above and below.
  const W = n + 2, PS = W * W;
  const D = DIRS.map(([r, c]) => r * W + c), [D0, D1, D2, D3, D4, D5] = D;
  const pad = new Int16Array(S), unpad = new Int16Array(PS).fill(-1);
  for (let i = 0; i < S; i++) { pad[i] = (row[i] + 1) * W + col[i] + 1; unpad[pad[i]] = i; }
  const blank = new Uint8Array(PS), right = new Uint8Array(PS), bottom = new Uint8Array(PS);
  for (let r = 0; r < W; r++) for (let c = 0; c < W; c++) {
    const i = r * W + c, ro = r === 0 || r === n + 1, co = c === 0 || c === n + 1;
    blank[i] = ro && co ? OFF : co ? WOOD : ro ? STONE : EMPTY;
    right[i] = c === n + 1 ? 1 : 0; bottom[i] = r === n + 1 ? 1 : 0;
  }

  // Node table
  const MAX_NODES = Math.max(4000, Math.ceil(MAX_SLOTS / S * 1.6));
  const nodeStart = new Int32Array(MAX_NODES), nodeCount = new Int32Array(MAX_NODES);
  const nodeVisits = new Float64Array(MAX_NODES), nodeToMove = new Int8Array(MAX_NODES);
  const nodeJN = new Float64Array(MAX_NODES), nodeJW = new Float64Array(MAX_NODES);   // the judge's verdicts below it
  // Child slots: visits and wins, the same for "all moves as first", the judge's verdicts, its hunch
  const slotMove = new Int16Array(MAX_SLOTS), slotChild = new Int32Array(MAX_SLOTS);
  const slotN = new Float32Array(MAX_SLOTS), slotW = new Float32Array(MAX_SLOTS);
  const slotRN = new Float32Array(MAX_SLOTS), slotRW = new Float32Array(MAX_SLOTS);
  const slotJN = new Float32Array(MAX_SLOTS), slotJW = new Float32Array(MAX_SLOTS), slotP = new Float32Array(MAX_SLOTS);
  let nodesUsed = 0, slotsUsed = 0;

  // Scratch state for one simulation (cells are numbered as on the bordered board)
  const root = new Uint8Array(PS), board = new Uint8Array(PS);
  const rootEmpty = new Int16Array(S), emptyList = new Int16Array(S), emptyPos = new Int16Array(PS);
  let rootEmptyCount = 0, emptyCount = 0, rootToMove = WOOD;
  let judge = null, expandAt = EXPAND_AT;       // the judge for this search, if it has one
  const pathNode = new Int32Array(S + 2), pathSlot = new Int32Array(S + 2);
  const stack = new Int16Array(PS), seen = new Int32Array(PS);
  const view = new Uint8Array(S), hunches = new Float32Array(S), share = new Float32Array(S);
  let seenGen = 1;

  let seed = (Date.now() ^ (Math.random() * 0x7fffffff)) | 0 || 1;
  const below = m => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return ((seed >>> 16) * m) >>> 16; };   // 0..m-1
  const rand = () => below(65536) / 65536;

  const { saves, dead } = patterns();
  // What lies round a cell, two bits for each of its six neighbours.
  const around = i => board[i + D0] | board[i + D1] << 2 | board[i + D2] << 4 | board[i + D3] << 6 | board[i + D4] << 8 | board[i + D5] << 10;

  const bordered = cells => { const b = Uint8Array.from(blank); for (let i = 0; i < S; i++) b[pad[i]] = cells[i]; return b; };

  // Is player p connected edge to edge on the bordered board b?
  function connected(b, p) {
    const gen = ++seenGen;
    let top = 0;
    for (let k = 1; k <= n; k++) { const i = p === WOOD ? k * W + 1 : W + k; if (b[i] === p) { seen[i] = gen; stack[top++] = i; } }
    while (top > 0) {
      const i = stack[--top];
      for (let k = 0; k < 6; k++) {
        const j = i + D[k];
        if (b[j] !== p || seen[j] === gen) continue;
        if (p === WOOD ? right[j] : bottom[j]) return true;
        if (unpad[j] < 0) continue;
        seen[j] = gen; stack[top++] = j;
      }
    }
    return false;
  }

  // Cells where player p would connect at once.
  function winningCells(cells, p) {
    const b = bordered(cells), out = [];
    for (let i = 0; i < S; i++) {
      if (cells[i] !== EMPTY) continue;
      // quick filter: a winning stone must touch p's stones or p's edges
      const m = pad[i];
      let touches = false;
      for (let k = 0; k < 6 && !touches; k++) touches = b[m + D[k]] === p;
      if (!touches) continue;
      b[m] = p;
      if (connected(b, p)) out.push(i);
      b[m] = EMPTY;
    }
    return out;
  }

  // Hand-written prior for player p moving at cell m (a win-rate estimate around 0.5).
  const six = new Uint8Array(6);
  function prior(p, m, stonesOnBoard) {
    const q = 3 - p;
    let v = 0.5, ownAdj = 0, oppAdj = 0;
    for (let k = 0; k < 6; k++) {
      const a = six[k] = board[m + D[k]];
      if (unpad[m + D[k]] < 0) continue;
      if (a === p) ownAdj++; else if (a === q) oppAdj++;
    }
    // Bridge patterns around m: neighbours a, mid, c in cyclic order.
    for (let k = 0; k < 6; k++) {
      const a = six[k], mid = six[(k + 1) % 6], c = six[(k + 2) % 6];
      if (unpad[m + D[(k + 1) % 6]] < 0) continue;
      // m saves our bridge a–c whose other carrier (mid) was taken
      if (a === p && c === p && mid === q) v += 0.22;
      // m breaks the opponent's bridge only if its other carrier is taken already (otherwise it's futile)
      if (a === q && c === q && mid === p) v += 0.08;
    }
    // m makes a fresh bridge to one of our stones (both carriers empty)
    for (let k = 0; k < 6; k++) {
      if (six[k] !== EMPTY || six[(k + 1) % 6] !== EMPTY) continue;
      const far = m + D[k] + D[(k + 1) % 6];
      if (unpad[far] >= 0 && board[far] === p) { v += 0.05; break; }
    }
    if (oppAdj) v += 0.03 + 0.01 * Math.min(oppAdj, 3);
    if (ownAdj >= 3) v -= 0.05;          // filling in our own shape is usually slow
    // Early on, prefer the middle and avoid the rim.
    const r = row[unpad[m]], c = col[unpad[m]], d = Math.min(r, c, n - 1 - r, n - 1 - c);
    if (stonesOnBoard < Math.max(4, n >> 1)) v += 0.03 * Math.min(d, 3) - (d === 0 ? 0.04 : 0);
    else if (d === 0 && ownAdj + oppAdj === 0) v -= 0.04;
    return Math.min(0.95, Math.max(0.05, v));
  }

  // Ask the judge about the position on `board` with p to move: p's chance of winning, and in `hunches`
  // how much it likes each cell. It sees every position the same way round, with the side to move
  // joining left to right: for the Mason the board is flipped over its long diagonal.
  const turned = i => (i % n) * n + ((i / n) | 0);
  function ask(p) {
    for (let i = 0; i < S; i++) { const v = board[pad[i]]; if (p === WOOD) view[i] = v; else view[turned(i)] = v === EMPTY ? EMPTY : 3 - v; }
    return judge.run(n, view, hunches);
  }

  // A node for the position on `board`, or -1 if the table is full.
  function newNode(p) {
    if (nodesUsed >= MAX_NODES || slotsUsed + emptyCount > MAX_SLOTS) return -1;
    const id = nodesUsed++, start = slotsUsed, stones = S - emptyCount;
    nodeStart[id] = start; nodeVisits[id] = 0; nodeToMove[id] = p; nodeJN[id] = 0; nodeJW[id] = 0;
    if (judge) {
      nodeJN[id] = 1; nodeJW[id] = ask(p);
      let most = -1e9;
      for (let j = 0; j < emptyCount; j++) { const i = unpad[emptyList[j]], h = share[j] = hunches[p === WOOD ? i : turned(i)]; if (h > most) most = h; }
      for (let j = 0; j < emptyCount; j++) share[j] = Math.exp(share[j] - most);
    }
    let sum = 0;
    for (let j = 0; j < emptyCount; j++) {
      const m = emptyList[j];
      // a dead cell can never matter, whoever takes it (but leave something to play)
      if (dead[around(m)] && slotsUsed - start + emptyCount - j > 1) continue;
      const s = slotsUsed++;
      slotMove[s] = m; slotN[s] = 0; slotW[s] = 0; slotChild[s] = -1;
      if (judge) { slotRN[s] = 0; slotRW[s] = 0; slotJN[s] = 0; slotJW[s] = 0; slotP[s] = share[j]; sum += share[j]; }
      else { slotRN[s] = PRIOR_N; slotRW[s] = PRIOR_N * prior(p, m, stones); }
    }
    nodeCount[id] = slotsUsed - start;
    if (judge) for (let s = start; s < slotsUsed; s++) slotP[s] /= sum;
    return id;
  }

  function select(node) {
    const start = nodeStart[node], end = start + nodeCount[node];
    const logN = Math.log(nodeVisits[node] + 1);
    let best = start, bestV = -1e9;
    for (let s = start; s < end; s++) {
      const nn = slotN[s];
      const q = nn > 0 ? slotW[s] / nn : 0.5;
      const beta = Math.sqrt(RAVE_K / (3 * nn + RAVE_K));
      const v = (1 - beta) * q + beta * slotRW[s] / slotRN[s] + EXPLORE * Math.sqrt(logN / (nn + 1));
      if (v > bestV) { bestV = v; best = s; }
    }
    return best;
  }

  function selectJudged(node) {
    const start = nodeStart[node], end = start + nodeCount[node];
    const c = HUNCH * Math.sqrt(nodeVisits[node] + 1), value = nodeJW[node] / nodeJN[node];
    let best = start, bestV = -1e9;
    for (let s = start; s < end; s++) {
      const nn = slotN[s], jn = slotJN[s];
      const r = (slotRW[s] + 4 * value) / (slotRN[s] + 4);
      const beta = Math.sqrt(RAVE_K / (3 * nn + RAVE_K));
      const v = VERDICT * (jn > 0 ? slotJW[s] / jn : value - UNTRIED)
        + (1 - VERDICT) * (nn > 0 ? (1 - beta) * slotW[s] / nn + beta * r : r)
        + c * slotP[s] / (1 + nn);
      if (v > bestV) { bestV = v; best = s; }
    }
    return best;
  }

  // Fill the rest of the board, answering bridge intrusions; returns the winner.
  function playout(p, last) {
    const save1 = saves[WOOD], save2 = saves[STONE];
    let left = emptyCount, x = seed;
    while (left > 0) {
      let mv;
      const s = (p === WOOD ? save1 : save2)[board[last + D0] | board[last + D1] << 2 | board[last + D2] << 4 | board[last + D3] << 6 | board[last + D4] << 8 | board[last + D5] << 10];
      if (s !== 0) {
        let k = s & 7;
        if (s > 1023) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; k = (s >> (3 * (((x >>> 16) * (s >> 9)) >>> 16))) & 7; }
        mv = last + D[k];
      } else {
        x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
        mv = emptyList[((x >>> 16) * left) >>> 16];
      }
      board[mv] = p;
      const at = emptyPos[mv], tail = emptyList[--left];
      emptyList[at] = tail; emptyPos[tail] = at; emptyList[left] = mv; emptyPos[mv] = left;
      last = mv; p = 3 - p;
    }
    emptyCount = 0; seed = x;
    return winner();
  }

  // Who has joined their edges on a full board: walk the seam between the two colours from the corner
  // where the Woodsman's near bank meets the Mason's upstream edge, and see which far edge it runs into.
  // a is a cell of the Woodsman's, and the Mason's cell across the seam lies in direction k from it.
  function winner() {
    let a = W, k = 1;
    for (;;) {
      const t = a + D[k === 0 ? 5 : k - 1], v = board[t];
      if (v === WOOD) { a = t; if (right[t]) return WOOD; k = k === 5 ? 0 : k + 1; }
      else if (v === STONE) { if (bottom[t]) return STONE; k = k === 0 ? 5 : k - 1; }
      else return right[t] ? WOOD : STONE;      // one of the two corners where the edges meet
    }
  }

  function iterate() {
    board.set(root);
    emptyList.set(rootEmpty); emptyCount = rootEmptyCount;
    for (let j = 0; j < emptyCount; j++) emptyPos[emptyList[j]] = j;
    let node = 0, p = rootToMove, last = 0, depth = 0, asked = -1;
    for (;;) {
      const s = judge ? selectJudged(node) : select(node), m = slotMove[s];
      pathNode[depth] = node; pathSlot[depth] = s; depth++;
      board[m] = p;
      const at = emptyPos[m], tail = emptyList[--emptyCount];
      emptyList[at] = tail; emptyPos[tail] = at; emptyList[emptyCount] = m; emptyPos[m] = emptyCount;
      last = m; p = 3 - p;
      if (emptyCount === 0) break;
      if (slotChild[s] < 0) {
        if (slotN[s] + 1 >= expandAt) { asked = newNode(p); if (asked >= 0) slotChild[s] = asked; }
        break;
      }
      node = slotChild[s];
    }
    if (judge && asked >= 0) {
      const v = nodeJW[asked], side = nodeToMove[asked];
      for (let d = 0; d < depth; d++) {
        const nd = pathNode[d], s = pathSlot[d], x = nodeToMove[nd] === side ? v : 1 - v;
        nodeJN[nd] += 1; nodeJW[nd] += x; slotJN[s] += 1; slotJW[s] += x;
      }
    }
    const here = emptyCount;
    for (let k = judge ? JUDGE_ROLLS : 1; k > 0; k--) {
      const won = here === 0 ? winner() : playout(p, last);
      for (let d = 0; d < depth; d++) {
        const nd = pathNode[d], s = pathSlot[d], mover = nodeToMove[nd], win = won === mover ? 1 : 0;
        nodeVisits[nd] += 1;
        slotN[s] += 1; slotW[s] += win;
        const start = nodeStart[nd], end = start + nodeCount[nd];
        for (let t = start; t < end; t++) if (board[slotMove[t]] === mover) { slotRN[t] += 1; slotRW[t] += win; }
      }
      if (k > 1) { for (let j = 0; j < here; j++) board[emptyList[j]] = EMPTY; emptyCount = here; }
    }
  }

  // ----- public API -------------------------------------------------------------------------------

  // Opening moves are chosen by rule; searching an empty board is slow and teaches little.
  function openingMove(swapRule, stones) {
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
  // The levels that use the judge are given it here (from judge.js), or null to do without.
  // `prove: false` leaves a study to what the search itself makes of a position, however plain the win.
  const of = v => (typeof v === 'function' ? v(n) : v);       // a level's figure for this board
  function start({ cells, toMove, level = 6, swapAllowed = false, swapRule = false, study = false, prove = true, judge: given = null }) {
    const L = LEVELS[level] || LEVELS[6];
    root.set(blank);
    rootToMove = toMove;
    rootEmptyCount = 0;
    let stones = 0;
    for (let i = 0; i < S; i++) { if (cells[i] === EMPTY) rootEmpty[rootEmptyCount++] = pad[i]; else { root[pad[i]] = cells[i]; stones++; } }
    const job = { done: false, result: null, iterations: 0, run: null };
    const finish = res => { job.done = true; job.result = res; job.run = () => job; return job; };

    if (rootEmptyCount === 0) return finish(study ? { study: true, value: 0.5, best: -1, moves: [], iterations: 0, visits: 0 } : { move: -1, reason: 'full' });
    if (!study) {
      if (swapAllowed && toMove === STONE && stones === 1) {
        const opening = cells.findIndex(v => v === WOOD);
        if (opening >= 0 && wantsSwap(opening)) return finish({ move: 'swap', reason: 'swap' });
      }
      const open = openingMove(swapRule, stones);
      if (open >= 0) return finish({ move: open, reason: 'opening' });
    }
    const wins = winningCells(cells, toMove);
    if (wins.length) {
      return finish(study ? { study: true, value: 1, best: wins[0], moves: wins.map(m => ({ move: m, n: 1, w: 1 })), iterations: 0, visits: 0, reason: 'win' }
        : { move: wins[0], reason: 'win', winrate: 1 });
    }
    // When the opponent threatens to win in several places we are lost in theory; still make them find it.
    const threats = winningCells(cells, 3 - toMove);
    if (!study && threats.length === 1 && !(L.misses && rand() < L.misses)) return finish({ move: threats[0], reason: 'block' });
    // A win that can be proved is played out by the shortest way, with nothing left to think about.
    const home = (study ? prove : L.closes) ? finisher.finish(cells, toMove) : null;
    if (!study && home) return finish({ move: home.move, reason: 'finish', winrate: 1 });
    const beaten = study && prove && !home && finisher.gaps(cells, 3 - toMove) >= 0;

    judge = L.judge && n >= L.judge.from ? given : null;
    expandAt = !judge ? EXPAND_AT : judge.slow ? JUDGE_AT_SLOW : JUDGE_AT;
    const cap = judge ? L.judge : L, most = of(cap.iterations) || Infinity, ms = of(cap.ms);
    nodesUsed = 0; slotsUsed = 0;
    board.set(root); emptyList.set(rootEmpty); emptyCount = rootEmptyCount;
    newNode(toMove);
    const end = study ? () => job.summary() : () => pick(L, job.iterations, threats);
    if (study) {
      job.summary = () => settle(summary(job.iterations, threats), home, beaten);
      job.stop = () => { if (!job.done) finish(job.summary()); return job; };
      job.leader = leader;
    }
    const t0 = now(), step = judge ? 4 : 64;
    job.run = budgetMs => {
      const tEnd = now() + budgetMs;
      while (!job.done) {
        for (let k = 0; k < step && job.iterations < most; k++) { iterate(); job.iterations++; }
        const t = now();
        if (job.iterations >= most || t - t0 >= ms || (!study && judge && settled(t - t0, ms))) { finish(end()); break; }
        if (t >= tEnd) break;
      }
      return job;
    };
    return job;
  }

  // No need to think on once no other move could catch the favourite in the time left.
  function settled(spent, ms) {
    if (spent < ms * 0.25) return false;
    const start = nodeStart[0], end = start + nodeCount[0];
    let first = 0, second = 0;
    for (let s = start; s < end; s++) { const v = slotN[s]; if (v > first) { second = first; first = v; } else if (v > second) second = v; }
    return first - second > nodeVisits[0] * (ms - spent) / spent;
  }

  // How good a move has turned out to be, for the side that plays it.
  function worth(s) {
    const q = slotN[s] > 0 ? slotW[s] / slotN[s] : 0.5;
    return judge && slotJN[s] > 0 ? VERDICT * slotJW[s] / slotJN[s] + (1 - VERDICT) * q : q;
  }

  // The move with the most attention so far.
  function leader() {
    const start = nodeStart[0], end = start + nodeCount[0];
    let best = start;
    for (let s = start; s < end; s++) if (slotN[s] > slotN[best]) best = s;
    return unpad[slotMove[best]];
  }

  function pick(L, iterations, threats) {
    const start0 = nodeStart[0], end0 = start0 + nodeCount[0];
    let best = start0;
    for (let s = start0; s < end0; s++) if (slotN[s] > slotN[best] || (slotN[s] === slotN[best] && slotRW[s] / slotRN[s] > slotRW[best] / slotRN[best])) best = s;
    let chosen = best;
    const temp = of(L.temp);
    if (temp > 0) {
      // Sample from moves that got enough attention, weighted by visits.
      const cands = [];
      let total = 0;
      for (let s = start0; s < end0; s++) {
        if (slotN[s] >= slotN[best] * (L.wide || 0)) { const w = Math.pow(slotN[s], 1 / temp); cands.push([s, w]); total += w; }
      }
      let x = rand() * total;
      for (const [s, w] of cands) { x -= w; if (x <= 0) { chosen = s; break; } }
    }
    let move = unpad[slotMove[chosen]];
    // If we're lost anyway, at least block one of the threats so the opponent must see the other.
    if (threats.length > 1 && !threats.includes(move)) move = threats[0];
    return { move, reason: 'search', iterations, winrate: worth(chosen), nodes: nodesUsed, judged: !!judge };
  }

  // The coach's study of a position: every move the search looked at, with how much attention it got
  // (visits) and the chance of winning it gives the side to move (w), best first.
  function summary(iterations, threats) {
    const start0 = nodeStart[0], end0 = start0 + nodeCount[0], k = judge ? WORTH / JUDGE_ROLLS : 1;
    const moves = [];
    for (let s = start0; s < end0; s++) if (slotN[s] > 0) moves.push({ move: unpad[slotMove[s]], n: slotN[s] * k, w: worth(s) });
    moves.sort((a, b) => b.n - a.n || b.w - a.w);
    let top = moves[0];
    // Facing a single winning threat, the block is the only move; the search sees that sooner or later
    if (threats.length === 1) top = moves.find(m => m.move === threats[0]) || { move: threats[0], n: 0, w: top ? top.w : 0.5 };
    // Facing two, the game is lost whatever is played
    const value = threats.length > 1 ? Math.min(top ? top.w : 0, 0.02) : top ? top.w : 0.5;
    return { study: true, value, best: top ? top.move : -1, moves: moves.slice(0, 48), iterations: iterations * (judge ? WORTH : 1), visits: nodeVisits[0] * k, threats: threats.slice(0, 4) };
  }

  // What can be proved outweighs what the search guesses: with a win in hand (home) the shortest way there
  // is best and every move that keeps it is as good as won; against an unstoppable chain (beaten) none is.
  function settle(sum, home, beaten) {
    const SURE = 0.99;
    if (beaten) { sum.value = Math.min(sum.value, 1 - SURE); for (const m of sum.moves) m.w = Math.min(m.w, 1 - SURE); }
    if (!home) return sum;
    for (const m of sum.moves) if (home.sure.includes(m.move)) m.w = Math.max(m.w, SURE);
    const first = { move: home.move, n: Math.max(1, sum.moves.length ? sum.moves[0].n : 0), w: SURE };
    sum.moves = [first, ...sum.moves.filter(m => m.move !== home.move)];
    sum.best = home.move; sum.value = SURE;
    return sum;
  }

  // Convenience: run a whole search synchronously (used in the worker and in tests).
  function choose(opts) {
    const job = start(opts);
    while (!job.done) job.run(1e9);
    return job.result;
  }

  return { start, choose, winningCells, wantsSwap };
}

// What can be read off a cell's six neighbours, two bits each (0 empty, 1 the Woodsman's, 2 the Mason's,
// 3 beyond a corner), the same for every board.
let table = null;
function patterns() {
  if (table) return table;
  // saves[p][around]: the cell has just been taken by p's opponent. Which neighbours would keep a bridge
  // of p's that it cut? Up to three directions, three bits each, with their number above them.
  const saves = [null, new Uint16Array(4096), new Uint16Array(4096)];
  // dead[around]: however the empty neighbours are filled, the cell joins nothing of either side's.
  const dead = new Uint8Array(4096);
  for (let code = 0; code < 4096; code++) {
    const v = [0, 1, 2, 3, 4, 5].map(k => (code >> (2 * k)) & 3);
    for (const p of [WOOD, STONE]) {
      let out = 0, count = 0;
      for (let k = 0; k < 6; k++) if (v[k] === EMPTY && v[(k + 5) % 6] === p && v[(k + 1) % 6] === p) out |= k << (3 * count++);
      saves[p][code] = out | (count << 9);
    }
    if (v.includes(OFF)) continue;
    let alive = false;
    for (let fill = 0; fill < 64 && !alive; fill++) {
      const c = v.map((x, k) => (x === EMPTY ? 1 + ((fill >> k) & 1) : x));
      alive = c.filter((x, k) => x !== c[(k + 1) % 6]).length >= 4;      // it parts two groups of each colour
    }
    dead[code] = alive ? 0 : 1;
  }
  return (table = { saves, dead });
}

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
