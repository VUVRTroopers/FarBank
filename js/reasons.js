// Why a move is good, or what a move missed, in a few plain words: the coach's explanations.
//
// Everything here reads the board before the move. A move is described for its player p ("your"),
// the other side being q. The shapes it knows are the ones every Hex player learns first:
//   - the bridge: two pieces with two empty cells between them that both touch both pieces. If the
//     opponent takes one, take the other, and the pieces stay joined;
//   - the edge template: a piece one row from its own edge is as good as joined to it while the two
//     cells between it and the edge are open (a bridge to the edge);
//   - blocking from a distance: a piece right against the opponent's leading piece is easy to step
//     round; one further ahead on their route is not.

import { geometry, WOOD, STONE, EMPTY, cellName } from './hex.js';

const NAME = { [WOOD]: 'Woodsman', [STONE]: 'Mason' };
const PIECE = { [WOOD]: 'deck', [STONE]: 'tower' };
const EDGE = { [WOOD]: 'bank', [STONE]: 'falls' };
const GOAL = { [WOOD]: 'bridge', [STONE]: 'wall' };

// The lessons behind the shapes, for players meeting them the first few times.
export const TIPS = {
  bridge: 'A bridge is two pieces with two open cells between them that touch both. If one is taken, take the other, and the pair stays joined.',
  save: 'When one cell of your bridge is taken, take the other at once, or the pair is cut apart.',
  edge: 'A piece one row from your edge is as good as joined to it while both cells between it and the edge are open.',
  far: 'Block from a distance: a piece right in front of the leading piece is easy to step around.',
  wasted: 'A bridge whose two cells are both open is already safe: filling it in spends a move for nothing.',
  rim: 'Early on, moves along the edge of the board do little: the fight is in the middle.',
};

const edgeCode = p => (p === WOOD ? -1 : -2);

function setup(cells, n) {
  const g = geometry(n), S = n * n;
  const own = (x, p) => (x >= 0 ? cells[x] === p : x === edgeCode(p));
  return { g, S, ring: g.ring, row: g.row, col: g.col, own };
}

// How far a cell is from p's own edges (0 = on an edge row), and which one is nearer.
function edgeDist(g, n, p, i) {
  const a = p === WOOD ? g.col[i] : g.row[i];
  return Math.min(a, n - 1 - a);
}

// Groups of p's pieces joined by plain adjacency: an id per cell (-1 where p has nothing).
function groups(cells, n, p) {
  const { ring, S } = setup(cells, n), id = new Int32Array(S).fill(-1);
  let k = 0;
  const stack = [];
  for (let i = 0; i < S; i++) {
    if (cells[i] !== p || id[i] >= 0) continue;
    id[i] = k; stack.push(i);
    while (stack.length) {
      const c = stack.pop();
      for (let d = 0; d < 6; d++) { const j = ring[c * 6 + d]; if (j >= 0 && cells[j] === p && id[j] < 0) { id[j] = k; stack.push(j); } }
    }
    k++;
  }
  return id;
}

// Does p's group through cell i touch p's edges? Returns [touchesStart, touchesEnd].
function groupEdges(cells, n, p, gid, i) {
  const g = geometry(n), S = n * n;
  if (i === undefined || gid[i] < 0) return [false, false];
  let a = false, b = false;
  for (let j = 0; j < S; j++) {
    if (gid[j] !== gid[i]) continue;
    const t = p === WOOD ? g.col[j] : g.row[j];
    if (t === 0) a = true;
    if (t === n - 1) b = true;
  }
  return [a, b];
}

// Fewest empty cells p still needs to join their edges, counted from each edge: 0-1 breadth-first, p's
// pieces free, the opponent's walls. Returns { from, to, best } where from[i] counts the cell itself.
export function routes(cells, n, p) {
  const { ring, S, row, col } = setup(cells, n), INF = 1e9;
  const cost = i => (cells[i] === p ? 0 : cells[i] === EMPTY ? 1 : INF);
  const run = startEdge => {
    const dist = new Float64Array(S).fill(INF), dq = [];
    for (let i = 0; i < S; i++) {
      const t = p === WOOD ? col[i] : row[i];
      if (t === startEdge && cost(i) < INF) { dist[i] = cost(i); dq.push(i); }
    }
    // a plain queue with re-relaxing is plenty for boards this small
    for (let h = 0; h < dq.length; h++) {
      const c = dq[h];
      for (let d = 0; d < 6; d++) {
        const j = ring[c * 6 + d];
        if (j < 0) continue;
        const w = cost(j);
        if (w >= INF) continue;
        if (dist[c] + w < dist[j]) { dist[j] = dist[c] + w; dq.push(j); }
      }
    }
    return dist;
  };
  const from = run(0), to = run(n - 1);
  let best = INF;
  for (let i = 0; i < S; i++) { const t = p === WOOD ? col[i] : row[i]; if (t === n - 1) best = Math.min(best, from[i]); }
  return { from, to, best, cost };
}

const onRoute = (r, i) => r.best < 1e9 && r.from[i] + r.to[i] - r.cost(i) === r.best;

// The bridges a cell x is a carrier of: pairs a, c of p's (pieces or edge) that both touch x and the
// other carrier `mid`. Yields { a, c, mid } with a, c cells or edge codes.
function* bridgesThrough(ring, x) {
  for (let k = 0; k < 6; k++) {
    const a = ring[x * 6 + k], mid = ring[x * 6 + (k + 1) % 6], c = ring[x * 6 + (k + 2) % 6];
    if (mid < 0) continue;
    yield { a, c, mid };
  }
}

const where = (n, x) => (x >= 0 ? cellName(n, x) : null);
const pieceAt = (n, p, x) => `${PIECE[p]} on ${cellName(n, x)}`;

// Why x is a good move for p. Returns { kind, text, tip? }: text reads after "it" ("it bridges to…").
export function explain(cells, n, p, x) {
  const { ring, own } = setup(cells, n), q = 3 - p, Q = NAME[q];
  if (x < 0 || cells[x] !== EMPTY) return { kind: 'none', text: 'is where your chances are best' };
  const scratch = Int8Array.from(cells);
  // a win, or the only way to stop one
  scratch[x] = p;
  const mine = routes(scratch, n, p);
  if (mine.best === 0) return { kind: 'win', text: `completes your ${GOAL[p]}` };
  scratch[x] = q;
  if (routes(scratch, n, q).best === 0) return { kind: 'stop', text: `stops the ${Q} winning there` };
  scratch[x] = EMPTY;
  const gid = groups(cells, n, p);
  // answering a cut: x is the last open cell of a bridge whose other cell the opponent has taken
  for (const { a, c, mid } of bridgesThrough(ring, x)) {
    if (cells[mid] !== q || !own(a, p) || !own(c, p)) continue;
    if (a >= 0 && c >= 0 && gid[a] === gid[c]) continue;
    if (a >= 0 && c >= 0) return { kind: 'save', text: `answers the ${Q}'s cut into your bridge between ${where(n, a)} and ${where(n, c)}`, tip: 'save' };
    const piece = a >= 0 ? a : c;
    if (piece >= 0) return { kind: 'save', text: `keeps your ${pieceAt(n, p, piece)} joined to the ${EDGE[p]}`, tip: 'save' };
  }
  // joining groups
  const near = new Map();
  for (let k = 0; k < 6; k++) { const j = ring[x * 6 + k]; if (j >= 0 && cells[j] === p && !near.has(gid[j])) near.set(gid[j], j); }
  if (near.size >= 2) {
    const [a, b] = [...near.values()].sort((u, v) => u - v);
    return { kind: 'join', text: `joins your ${PIECE[p]}s on ${where(n, a)} and ${where(n, b)}` };
  }
  // safely joined to the edge (one row out, both cells between it and the edge open), when its group
  // isn't on that edge already
  const geo = geometry(n);
  if (edgeDist(geo, n, p, x) === 1) {
    const side = (p === WOOD ? geo.col[x] : geo.row[x]) === 1 ? 0 : 1;
    const below = [];
    for (let k = 0; k < 6; k++) { const j = ring[x * 6 + k]; if (j >= 0 && edgeDist(geo, n, p, j) === 0) below.push(j); }
    const touching = [...near.values()][0];
    const already = touching !== undefined && groupEdges(cells, n, p, gid, touching)[side];
    if (below.length === 2 && below.every(j => cells[j] === EMPTY) && !already) {
      const how = `through two cells the ${Q} can't both block`;
      return { kind: 'edge', text: touching !== undefined ? `ties your ${pieceAt(n, p, touching)} to the ${EDGE[p]} ${how}` : `is tied to the ${EDGE[p]} ${how}`, tip: 'edge' };
    }
  }
  // a fresh bridge to one of p's pieces (both carriers open), to the biggest group it can reach
  let bridgeTo = -1, size = -1;
  const groupSize = new Map();
  for (let i = 0; i < gid.length; i++) if (gid[i] >= 0) groupSize.set(gid[i], (groupSize.get(gid[i]) || 0) + 1);
  for (let k = 0; k < 6; k++) {
    const m1 = ring[x * 6 + k], m2 = ring[x * 6 + (k + 1) % 6];
    if (m1 < 0 || m2 < 0 || cells[m1] !== EMPTY || cells[m2] !== EMPTY) continue;
    // the cell across the pair from x touches both m1 and m2
    for (let d = 0; d < 6; d++) {
      const f = ring[m1 * 6 + d];
      if (f < 0 || f === x || cells[f] !== p) continue;
      let touches = false;
      for (let e = 0; e < 6; e++) if (ring[m2 * 6 + e] === f) touches = true;
      if (touches && !near.has(gid[f]) && groupSize.get(gid[f]) > size) { size = groupSize.get(gid[f]); bridgeTo = f; }
    }
  }
  // blocking: x lies on one of the opponent's shortest routes
  const theirs = routes(cells, n, q);
  const blocks = onRoute(theirs, x);
  let touchesQ = false;
  for (let k = 0; k < 6; k++) { const j = ring[x * 6 + k]; if (j >= 0 && cells[j] === q) touchesQ = true; }
  if (bridgeTo >= 0) return { kind: 'bridge', text: `bridges to your ${pieceAt(n, p, bridgeTo)}${blocks ? `, and stands in the ${Q}'s way` : ''}`, tip: 'bridge' };
  if (blocks) return touchesQ ? { kind: 'block', text: `blocks the ${Q}'s way` } : { kind: 'far', text: `blocks the ${Q} from a distance`, tip: 'far' };
  const before = routes(cells, n, p);
  if (mine.best < before.best) return { kind: 'closer', text: `brings your ${GOAL[p]} a step closer to the other ${EDGE[p]}` };
  return { kind: 'none', text: 'is where your chances are best' };
}

// What was wrong with move m when `best` was better, if it is one of the common slips. `lastQ` is the
// opponent's move just before (or -1). Returns { kind, text, tip? } or null.
export function critique(cells, n, p, m, best, lastQ = -1) {
  const { ring, own, row, col } = setup(cells, n), q = 3 - p, Q = NAME[q];
  if (m < 0 || cells[m] !== EMPTY) return null;
  const gid = groups(cells, n, p);
  // the opponent had just cut into a bridge, and m let it go
  if (lastQ >= 0) {
    for (let k = 0; k < 6; k++) {
      const a = ring[lastQ * 6 + k], other = ring[lastQ * 6 + (k + 1) % 6], c = ring[lastQ * 6 + (k + 2) % 6];
      if (other < 0 || other === m || cells[other] !== EMPTY || !own(a, p) || !own(c, p)) continue;
      if (a >= 0 && c >= 0 && gid[a] === gid[c]) continue;
      if (a < 0 && c < 0) continue;
      const pair = a >= 0 && c >= 0 ? `your bridge between ${where(n, a)} and ${where(n, c)}` : `the bridge from your ${pieceAt(n, p, a >= 0 ? a : c)} to the ${EDGE[p]}`;
      return { kind: 'cut', cell: other, text: `The ${Q} had cut into ${pair}: it needed answering at ${where(n, other)}.`, tip: 'save' };
    }
  }
  // m fills a bridge that was still whole
  for (const { a, c, mid } of bridgesThrough(ring, m)) {
    if (cells[mid] !== EMPTY || !own(a, p) || !own(c, p)) continue;
    if (a >= 0 && c >= 0 && gid[a] === gid[c]) continue;
    if (a < 0 && c < 0) continue;
    return { kind: 'wasted', text: a >= 0 && c >= 0 ? `That filled in your bridge between ${where(n, a)} and ${where(n, c)}, which was already safe.` : `That filled in the gap below your ${pieceAt(n, p, a >= 0 ? a : c)}, which was already safely joined to the ${EDGE[p]}.`, tip: 'wasted' };
  }
  // a block made right against the opponent's piece, when the better move blocks further off
  let touchesQ = false;
  for (let k = 0; k < 6; k++) { const j = ring[m * 6 + k]; if (j >= 0 && cells[j] === q) touchesQ = true; }
  if (touchesQ && best >= 0) {
    const theirs = routes(cells, n, q);
    let bestTouches = false;
    for (let k = 0; k < 6; k++) { const j = ring[best * 6 + k]; if (j >= 0 && cells[j] === q) bestTouches = true; }
    if (onRoute(theirs, m) && onRoute(theirs, best) && !bestTouches) return { kind: 'close-block', text: `Blocking right against the ${Q}'s piece is easy to step around.`, tip: 'far' };
  }
  // the rim, early on
  let stones = 0;
  for (let i = 0; i < cells.length; i++) if (cells[i] !== EMPTY) stones++;
  const r = row[m], c = col[m], rim = Math.min(r, c, n - 1 - r, n - 1 - c) === 0;
  if (rim && stones < n && best >= 0 && Math.min(row[best], col[best], n - 1 - row[best], n - 1 - col[best]) > 0) {
    let touchesAny = false;
    for (let k = 0; k < 6; k++) { const j = ring[m * 6 + k]; if (j >= 0 && cells[j] !== EMPTY) touchesAny = true; }
    if (!touchesAny) return { kind: 'rim', text: 'That build on the rim does little this early.', tip: 'rim' };
  }
  return null;
}

export { NAME as SIDE_NAME, PIECE, EDGE, GOAL };
