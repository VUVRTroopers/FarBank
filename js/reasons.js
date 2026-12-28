// Why a move is good, or what a move missed: the coach's explanations. This finds the reason on the board;
// the words for each are in coach-words.js.
//
// Everything here reads the board before the move. A move is described for its player p ("your"),
// the other side being q. The shapes it knows are the ones every Hex player learns first:
//   - the bridge: two pieces with two empty cells between them that both touch both pieces. If the
//     opponent takes one, take the other, and the pieces stay joined;
//   - the edge template: a piece one row from its own edge is as good as joined to it while the two
//     cells between it and the edge are open (a bridge to the edge);
//   - blocking from a distance: a piece right against the opponent's leading piece is easy to step
//     round; one further ahead on their route is not;
//   - the ladder: a race along an edge that runs until it meets a piece (ladders.js).

import { geometry, WOOD, STONE, EMPTY, cellName } from './hex.js';
import { WHY, SLIPS, TIPS } from './coach-words.js';
import { laddersOn } from './ladders.js';

const NAME = { [WOOD]: 'Woodsman', [STONE]: 'Mason' };
const PIECE = { [WOOD]: 'deck', [STONE]: 'tower' };
const EDGE = { [WOOD]: 'bank', [STONE]: 'falls' };
const GOAL = { [WOOD]: 'bridge', [STONE]: 'wall' };

const COUNT = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const more = (k, piece) => `${COUNT[k] || k} more ${piece}${k === 1 ? '' : 's'}`;

// One of the lines, with its { } filled in. The same position always gets the same line.
export function fill(lines, facts, seed = 0) {
  const line = lines[Math.abs(seed) % lines.length];
  return line.replace(/\{(\w+)\}/g, (all, name) => {
    if (facts[name] !== undefined) return facts[name];
    const low = facts[name[0].toLowerCase() + name.slice(1)];
    return low === undefined ? all : low[0].toUpperCase() + low.slice(1);
  });
}

// The lines speak to the player who moved. In a saved game that is someone else.
export function aboutThem(text, p) {
  const who = `the ${NAME[p]}`, as = (w, t) => (w[0] === 'Y' ? t[0].toUpperCase() + t.slice(1) : t);
  return text.replace(/\byour\b/gi, w => as(w, `${who}'s`)).replace(/\byou're\b/gi, w => as(w, `${who} is`)).replace(/\byou\b/gi, w => as(w, who));
}

// What every line may use.
const words = (n, p, x) => ({
  here: x >= 0 ? cellName(n, x) : '', them: `the ${NAME[3 - p]}`,
  piece: PIECE[p], goal: GOAL[p], edge: EDGE[p], theirPiece: PIECE[3 - p], theirGoal: GOAL[3 - p], theirEdge: EDGE[3 - p],
});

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

// The cells a bridge away from x, with the two cells between, both of them open: { to, via: [m1, m2] }.
function* openBridges(cells, ring, x) {
  for (let k = 0; k < 6; k++) {
    const m1 = ring[x * 6 + k], m2 = ring[x * 6 + (k + 1) % 6];
    if (m1 < 0 || m2 < 0 || cells[m1] !== EMPTY || cells[m2] !== EMPTY) continue;
    for (let d = 0; d < 6; d++) {
      const f = ring[m1 * 6 + d];
      if (f < 0 || f === x) continue;
      for (let e = 0; e < 6; e++) if (ring[m2 * 6 + e] === f) yield { to: f, via: [m1, m2] };
    }
  }
}

// Which groups are already as good as joined, by bridges that are still whole: an id per group.
function families(cells, ring, p, gid) {
  const of = Array.from({ length: Math.max(-1, ...gid) + 1 }, (_, i) => i);
  for (let i = 0; i < cells.length; i++) {
    if (cells[i] !== p) continue;
    for (const { to } of openBridges(cells, ring, i)) {
      if (cells[to] !== p) continue;
      const u = of[gid[i]], v = of[gid[to]];
      if (u !== v) for (let k = 0; k < of.length; k++) if (of[k] === v) of[k] = u;
    }
  }
  return of;
}

function steps(g, a, b) {
  const dr = g.row[a] - g.row[b], dc = g.col[a] - g.col[b];
  return Math.max(Math.abs(dr), Math.abs(dc), Math.abs(dr + dc));
}

// What x has to do with a ladder, where that is what makes it good for p: { name (in WHY), run, facts } or null.
// Of two ladders the one that gets further is spoken of.
function ladderAt(cells, n, p, x) {
  const L = laddersOn(n), after = Int8Array.from(cells), far = (a, b) => b.steps - a.steps;
  after[x] = p;
  const mine = L.all(cells, p).sort(far), setsOff = mine.filter(r => r.path[0] === x);
  const home = setsOff.find(r => r.home && r.on >= 0 && L.gets(cells, r));
  if (home) return { name: 'ladderHome', run: home, facts: { a: home.head, b: home.on } };
  // it waits ahead of a ladder that had nowhere to go, and the other side can't undo that in one move
  for (const r of mine) {
    if (r.home || r.path[0] === x) continue;
    const then = L.catches(cells, r, x);
    if (then && L.held(after, r) && !L.held(cells, r)) return { name: 'ladderAhead', run: then, facts: { a: r.head, end: r.end } };
  }
  // the other side was about to run one home
  for (const r of L.all(cells, 3 - p).sort(far)) {
    if (r.home && r.on >= 0 && L.gets(cells, r) && !L.gets(after, r)) return { name: 'ladderStop', run: r, facts: { a: r.head, b: r.on } };
  }
  // it answers a step of theirs, and they are going nowhere
  for (const r of L.all(after, 3 - p).sort(far)) {
    if (!r.home && L.viewsOf(r.p)[r.far ? 1 : 0].below(r.head, r.s)[1] === x && !L.gets(after, r)) return { name: 'ladderFollow', run: r, facts: { a: r.head, end: r.end } };
  }
  const goes = setsOff.find(r => !r.home && r.steps > 1);
  return goes ? { name: 'ladderRun', run: goes, facts: { answer: goes.path[1], end: goes.end } } : null;
}

// Why x is a good move for p. Returns { kind, text, tip? }: whole sentences, to follow the cell's name
// (and what they were made from: `name` in WHY, and `facts`), and for a ladder its `run` (see ladders.js).
// `ladders`: false leaves those out, which is quicker.
export function explain(cells, n, p, x, { ladders = true } = {}) {
  const { g, ring, own } = setup(cells, n), q = 3 - p, base = words(n, p, x);
  let stones = 0;
  for (let i = 0; i < cells.length; i++) if (cells[i] !== EMPTY) stones++;
  const because = (kind, name, facts = {}, tip = undefined, lines = WHY[name]) => {
    const f = { ...base };
    for (const [k, v] of Object.entries(facts)) f[k] = typeof v === 'number' ? cellName(n, v) : v;
    return { kind, text: fill(lines, f, x + stones), name, facts: f, ...(tip ? { tip } : {}) };
  };
  if (x < 0 || cells[x] !== EMPTY) return because('none', 'none');
  const scratch = Int8Array.from(cells);
  // a win, or the only way to stop one
  scratch[x] = p;
  const mine = routes(scratch, n, p), round = routes(scratch, n, q);
  if (mine.best === 0) return because('win', 'win');
  scratch[x] = q;
  if (routes(scratch, n, q).best === 0) return because('stop', 'stop');
  const gid = groups(cells, n, p);
  // answering a cut: x is the last open cell of a bridge whose other cell the opponent has taken
  for (const { a, c, mid } of bridgesThrough(ring, x)) {
    if (cells[mid] !== q || !own(a, p) || !own(c, p)) continue;
    if (a >= 0 && c >= 0 && gid[a] === gid[c]) continue;
    if (a >= 0 && c >= 0) return because('save', 'save', { a, b: c, cut: mid }, 'save');
    const piece = a >= 0 ? a : c;
    if (piece >= 0) return because('save', 'saveEdge', { a: piece, cut: mid }, 'save');
  }
  // joining groups
  const near = new Map();
  for (let k = 0; k < 6; k++) { const j = ring[x * 6 + k]; if (j >= 0 && cells[j] === p && !near.has(gid[j])) near.set(gid[j], j); }
  if (near.size >= 2) {
    const [a, b] = [...near.values()].sort((u, v) => u - v);
    return because('join', 'join', { a, b });
  }
  const touching = near.size ? [...near.values()][0] : -1;
  const ladder = ladders && stones > 3 ? ladderAt(cells, n, p, x) : null;
  const race = () => ({ ...because('ladder', ladder.name, ladder.facts, 'ladder'), run: ladder.run });
  if (ladder && ladder.name !== 'ladderRun') return race();
  // fresh bridges to p's other pieces, the biggest groups first
  const family = families(cells, ring, p, gid), size = new Map();
  for (const id of gid) if (id >= 0) size.set(family[id], (size.get(family[id]) || 0) + 1);
  const bridges = [];
  for (const b of openBridges(cells, ring, x)) {
    if (cells[b.to] !== p) continue;
    const f = family[gid[b.to]];
    if (touching >= 0 && f === family[gid[touching]]) continue;
    bridges.push({ ...b, family: f });
  }
  bridges.sort((u, v) => size.get(v.family) - size.get(u.family));
  const bridge = bridges[0];
  // safely joined to the edge (one row out, both cells between it and the edge open), when the pieces it
  // is joined to aren't on that edge already
  if (edgeDist(g, n, p, x) === 1) {
    const side = (p === WOOD ? g.col[x] : g.row[x]) === 1 ? 0 : 1;
    const below = [];
    for (let k = 0; k < 6; k++) { const j = ring[x * 6 + k]; if (j >= 0 && edgeDist(g, n, p, j) === 0) below.push(j); }
    const from = touching >= 0 ? touching : bridge ? bridge.to : -1;
    if (below.length === 2 && below.every(j => cells[j] === EMPTY) && !(from >= 0 && groupEdges(cells, n, p, gid, from)[side])) {
      const [c, d] = below;
      return because('edge', from >= 0 ? 'edgeFrom' : 'edge', { a: from >= 0 ? from : '', c, d }, 'edge');
    }
  }
  // linking two groups that weren't joined: touching one and bridging to the other, or bridging to both
  const second = touching >= 0 ? bridge
    : bridge && bridges.find(b => b.family !== bridge.family && !b.via.some(m => bridge.via.includes(m)));
  if (second) return because('link', 'link', { a: touching >= 0 ? touching : bridge.to, b: second.to }, 'bridge');
  if (ladder) return race();
  // going into one of the opponent's bridges, which they can still mend
  const theirGroups = groups(cells, n, q);
  let poke = null;
  for (const { a, c, mid } of bridgesThrough(ring, x)) {
    if (cells[mid] !== EMPTY || !own(a, q) || !own(c, q) || (a < 0 && c < 0)) continue;
    if (a >= 0 && c >= 0 && theirGroups[a] === theirGroups[c]) continue;
    poke = { a: a >= 0 ? a : c, b: a >= 0 && c >= 0 ? c : '', answer: mid };
  }
  // blocking: x lies on one of the opponent's shortest routes
  const theirs = routes(cells, n, q), blocks = !poke && onRoute(theirs, x);
  if (bridge) return because('bridge', blocks ? 'bridgeBlock' : 'bridge', { a: bridge.to, c: bridge.via[0], d: bridge.via[1] }, 'bridge');
  if (poke) return because('poke', poke.b === '' ? 'pokeEdge' : 'poke', poke);
  let lead = -1;                                     // the opponent's nearest piece
  for (let i = 0; i < cells.length; i++) if (cells[i] === q && (lead < 0 || steps(g, i, x) < steps(g, lead, x))) lead = i;
  const gap = lead < 0 ? n : steps(g, lead, x), mid = (n - 1) / 2;
  if (stones < n / 2 && gap > 3 && Math.max(Math.abs(g.row[x] - mid), Math.abs(g.col[x] - mid)) <= n / 5) return because('centre', 'centre');
  if (blocks) {
    const detour = round.best < 1e9 ? round.best - theirs.best : 0, name = gap === 1 ? (touching >= 0 ? 'blockBacked' : 'block') : gap <= 4 ? 'far' : 'road';
    const lines = detour > 0 ? [...WHY[name], ...WHY.detour] : WHY[name];
    return because(gap === 1 ? 'block' : 'far', name, { a: lead >= 0 ? lead : '', b: touching >= 0 ? touching : '', more: more(detour, PIECE[q]) }, gap === 1 ? undefined : 'far', lines);
  }
  if (mine.best < routes(cells, n, p).best) return because('closer', 'closer', { left: more(mine.best, PIECE[p]) });
  return because('none', 'none');
}

// What was wrong with move m when `best` was better, if it is one of the common slips. `lastQ` is the
// opponent's move just before (or -1). Returns { kind, text, tip?, run? } or null.
export function critique(cells, n, p, m, best, lastQ = -1) {
  const { ring, own, row, col } = setup(cells, n), q = 3 - p, base = words(n, p, m);
  if (m < 0 || cells[m] !== EMPTY) return null;
  const say = (name, facts = {}) => {
    const f = { ...base };
    for (const [k, v] of Object.entries(facts)) f[k] = cellName(n, v);
    return fill(SLIPS[name], f, m);
  };
  const gid = groups(cells, n, p);
  // the opponent had just cut into a bridge, and m let it go
  if (lastQ >= 0) {
    for (let k = 0; k < 6; k++) {
      const a = ring[lastQ * 6 + k], other = ring[lastQ * 6 + (k + 1) % 6], c = ring[lastQ * 6 + (k + 2) % 6];
      if (other < 0 || other === m || cells[other] !== EMPTY || !own(a, p) || !own(c, p)) continue;
      if (a >= 0 && c >= 0 && gid[a] === gid[c]) continue;
      if (a < 0 && c < 0) continue;
      const text = a >= 0 && c >= 0 ? say('cut', { a, b: c, answer: other }) : say('cutEdge', { a: a >= 0 ? a : c, answer: other });
      return { kind: 'cut', cell: other, text, tip: 'save' };
    }
  }
  // m fills a bridge that was still whole
  for (const { a, c, mid } of bridgesThrough(ring, m)) {
    if (cells[mid] !== EMPTY || !own(a, p) || !own(c, p)) continue;
    if (a >= 0 && c >= 0 && gid[a] === gid[c]) continue;
    if (a < 0 && c < 0) continue;
    return { kind: 'wasted', text: a >= 0 && c >= 0 ? say('wasted', { a, b: c }) : say('wastedEdge', { a: a >= 0 ? a : c }), tip: 'wasted' };
  }
  // m sets off on a ladder that goes nowhere
  const race = laddersOn(n).all(cells, p).find(r => r.path[0] === m && !r.home && r.steps > 1);
  if (race && best >= 0) return { kind: 'ladder', text: say('ladder', { end: race.end }), tip: 'ladder', run: race };
  // a block made right against the opponent's piece, when the better move blocks further off
  let against = -1;
  for (let k = 0; k < 6; k++) { const j = ring[m * 6 + k]; if (j >= 0 && cells[j] === q) against = j; }
  if (against >= 0 && best >= 0) {
    const theirs = routes(cells, n, q);
    let bestTouches = false;
    for (let k = 0; k < 6; k++) { const j = ring[best * 6 + k]; if (j >= 0 && cells[j] === q) bestTouches = true; }
    if (onRoute(theirs, m) && onRoute(theirs, best) && !bestTouches) return { kind: 'close-block', text: say('close', { a: against }), tip: 'far' };
  }
  // the rim, early on
  let stones = 0;
  for (let i = 0; i < cells.length; i++) if (cells[i] !== EMPTY) stones++;
  const r = row[m], c = col[m], rim = Math.min(r, c, n - 1 - r, n - 1 - c) === 0;
  if (rim && stones < n && best >= 0 && Math.min(row[best], col[best], n - 1 - row[best], n - 1 - col[best]) > 0) {
    let touchesAny = false;
    for (let k = 0; k < 6; k++) { const j = ring[m * 6 + k]; if (j >= 0 && cells[j] !== EMPTY) touchesAny = true; }
    if (!touchesAny) return { kind: 'rim', text: say('rim'), tip: 'rim' };
  }
  return null;
}

export { TIPS, NAME as SIDE_NAME, PIECE, EDGE, GOAL };
