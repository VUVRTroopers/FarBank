// Reading the board for the scenery. Which pieces touch which, the clumps and chains they form, and
// how close each side is to joining its two edges. Nothing here affects the rules: the result only
// decides how the board dresses itself (outlines, fused platforms, cranes, lanterns and the light).
//
// Everything is local and cheap (a few passes over at most 169 cells), so it runs after every change.

import { geometry, DIRS, WOOD, STONE, EMPTY, winningPath } from './hex.js';

// The cell across neighbours k and k+1 (a bridge partner), as a lattice offset.
const BRIDGE = DIRS.map((d, k) => { const e = DIRS[(k + 1) % 6]; return [d[0] + e[0], d[1] + e[1]]; });

// Level of a side's lanterns: none, lit along its best chain, bright (one move from winning, or
// holding a virtual connection), or connected (the game is won).
export const LAMPS = { OFF: 0, CHAIN: 1, THREAT: 2, WON: 3 };

export function analyse(cells, n) {
  const g = geometry(n), N = n * n, ring = g.ring;
  // 6-bit masks: bit k set when the neighbour in direction k belongs to the same side.
  const masks = new Uint8Array(N);
  let stones = 0;
  for (let i = 0; i < N; i++) {
    const p = cells[i];
    if (!p) continue;
    stones++;
    let m = 0;
    for (let k = 0; k < 6; k++) { const j = ring[i * 6 + k]; if (j >= 0 && cells[j] === p) m |= 1 << k; }
    masks[i] = m;
  }
  // Clumps: lattice triangles whose three cells all belong to one side. Each cell names two of the
  // triangles around it (between neighbours 0–1 and 1–2), so every triangle has exactly one id.
  const tris = [];
  for (let i = 0; i < N; i++) {
    const p = cells[i], m = masks[i];
    if (!p) continue;
    if ((m & 3) === 3) tris.push({ id: i * 2, p, cells: [i, ring[i * 6], ring[i * 6 + 1]] });
    if ((m & 6) === 6) tris.push({ id: i * 2 + 1, p, cells: [i, ring[i * 6 + 1], ring[i * 6 + 2]] });
  }
  const sides = { [WOOD]: readSide(cells, n, WOOD, g), [STONE]: readSide(cells, n, STONE, g) };
  // Mid-game: the board is about a third full, or someone's chain reaches nearly half way across.
  const fill = stones / N;
  const midgame = fill >= 0.3 || Math.max(sides[WOOD].bestSpan, sides[STONE].bestSpan) >= Math.ceil(0.45 * n);
  for (const p of [WOOD, STONE]) {
    const s = sides[p];
    if (s.level === LAMPS.OFF && midgame && s.best && s.best.cells.length >= 3) { s.level = LAMPS.CHAIN; s.chain = s.spine; }
  }
  return { n, masks, tris, sides, stones, fill, midgame };
}

// How far the day has come, 0 (morning) to 1 (dusk), for the "passing day" light. It follows the
// struggle as well as the clock: the board filling, the chains stretching across, golden hour as the
// lanterns come on in the middle game, dusk drawing in when a side is about to win (or cannot be
// stopped), and nightfall's edge at the win itself. The caller keeps the largest value seen so far,
// so the day never runs backwards.
export function progressOf(an, moves) {
  const N = an.n * an.n;
  const W = an.sides[WOOD], S = an.sides[STONE];
  const reach = Math.max(W.reach, S.reach, 0);
  const top = Math.max(W.level, S.level);
  return Math.min(1, Math.max(
    moves / (0.6 * N),
    reach * 0.75,
    an.midgame ? 0.7 : 0,
    top >= LAMPS.THREAT ? 0.9 : 0,
    top >= LAMPS.WON ? 1 : 0,
  ));
}

function readSide(cells, n, p, g) {
  const N = n * n, ring = g.ring;
  const axis = p === WOOD ? g.col : g.row;          // the Woodsman crosses columns, the Mason rows
  const group = new Int16Array(N).fill(-1);
  const groups = [];
  const stack = [];
  for (let i = 0; i < N; i++) {
    if (cells[i] !== p || group[i] >= 0) continue;
    const id = groups.length, list = [];
    let lo = n, hi = -1;
    group[i] = id; stack.push(i);
    while (stack.length) {
      const a = stack.pop();
      list.push(a);
      const v = axis[a];
      if (v < lo) lo = v;
      if (v > hi) hi = v;
      for (let k = 0; k < 6; k++) {
        const b = ring[a * 6 + k];
        if (b >= 0 && cells[b] === p && group[b] < 0) { group[b] = id; stack.push(b); }
      }
    }
    list.sort((a, b) => a - b);
    groups.push({ id, cells: list, lo, hi, span: hi - lo + 1, start: lo === 0, end: hi === n - 1 });
  }
  // The best chain reaches furthest across; ties go to the bigger group, then the first found.
  let best = null;
  for (const G of groups) if (!best || G.span > best.span || (G.span === best.span && G.cells.length > best.cells.length)) best = G;
  const spine = best ? pathWithin(cells, p, g, axis, best.cells.filter(c => axis[c] === best.lo), c => axis[c] === best.hi) : [];
  const connected = groups.some(G => G.start && G.end);

  // Empty cells that would join the two edges at once.
  const wins = [];
  if (!connected) {
    for (let e = 0; e < N; e++) {
      if (cells[e] !== EMPTY) continue;
      let s = axis[e] === 0, t = axis[e] === n - 1;
      for (let k = 0; k < 6 && !(s && t); k++) {
        const b = ring[e * 6 + k];
        if (b >= 0 && cells[b] === p) { const G = groups[group[b]]; s = s || G.start; t = t || G.end; }
      }
      if (s && t) wins.push(e);
    }
  }
  let threat = null;
  for (const e of wins.slice(0, 8)) {
    const c2 = Int8Array.from(cells);
    c2[e] = p;
    const path = winningPath(c2, n, p);
    if (path && (!threat || path.length < threat.path.length)) threat = { cell: e, path };
  }
  const vc = connected || threat ? null : virtualConnection(cells, n, p, g, groups, group, axis);

  let level = LAMPS.OFF, chain = [];
  if (connected) { level = LAMPS.WON; chain = winningPath(cells, n, p) || []; }
  else if (threat) { level = LAMPS.THREAT; chain = threat.path.filter(c => c !== threat.cell); }
  else if (vc) { level = LAMPS.THREAT; chain = vc; }

  return {
    p, groups, group, best, spine, connected, wins, threat, vc, level, chain,
    bestSpan: best ? best.span : 0,
    reach: best && n > 1 ? (best.span - 1) / (n - 1) : 0,
  };
}

// Shortest path through p's pieces from any of `from` to the first cell passing `isGoal`.
function pathWithin(cells, p, g, axis, from, isGoal) {
  if (!from.length) return [];
  const prev = new Map(), q = [];
  for (const c of from) { prev.set(c, -1); q.push(c); }
  for (let h = 0; h < q.length; h++) {
    const a = q[h];
    if (isGoal(a)) { const path = []; for (let x = a; x !== -1; x = prev.get(x)) path.push(x); return path.reverse(); }
    for (let k = 0; k < 6; k++) {
      const b = g.ring[a * 6 + k];
      if (b >= 0 && cells[b] === p && !prev.has(b)) { prev.set(b, a); q.push(b); }
    }
  }
  return [from[0]];
}

// Is p joined edge to edge by groups, bridges (two empty cells between two of p's pieces) and
// edge templates (a piece on the second line with both cells in front of it empty), using no empty
// cell twice? If so, every intrusion has an answer and the connection cannot be stopped. Returns
// the pieces along it in order (start edge first), or null. Finds no false connections; it can
// miss deeper ones, which only means the lanterns wait until the threat is a single move.
function virtualConnection(cells, n, p, g, groups, group, axis) {
  const ring = g.ring, G = groups.length, START = G, END = G + 1, N = n * n;
  if (!G) return null;
  const adj = Array.from({ length: G + 2 }, () => []);
  const link = (a, b, carrier, sa, sb) => {
    adj[a].push({ to: b, carrier, from: sa, at: sb });
    adj[b].push({ to: a, carrier, from: sb, at: sa });
  };
  for (const grp of groups) {
    if (grp.start) link(START, grp.id, [], -1, -1);
    if (grp.end) link(grp.id, END, [], -1, -1);
    for (const s of grp.cells) {
      // edge templates from the second line
      for (const [line, node] of [[0, START], [n - 1, END]]) {
        if (axis[s] !== (line === 0 ? 1 : n - 2) || n < 3) continue;
        const front = [];
        for (let k = 0; k < 6; k++) { const j = ring[s * 6 + k]; if (j >= 0 && axis[j] === line) front.push(j); }
        if (front.length === 2 && cells[front[0]] === EMPTY && cells[front[1]] === EMPTY) {
          if (node === START) link(START, grp.id, front, -1, s); else link(grp.id, END, front, s, -1);
        }
      }
      // bridges to other groups (each found from its lower-numbered group)
      const r = g.row[s], c = g.col[s];
      for (let k = 0; k < 6; k++) {
        const m1 = ring[s * 6 + k], m2 = ring[s * 6 + (k + 1) % 6];
        if (m1 < 0 || m2 < 0 || cells[m1] !== EMPTY || cells[m2] !== EMPTY) continue;
        const rr = r + BRIDGE[k][0], cc = c + BRIDGE[k][1];
        if (rr < 0 || cc < 0 || rr >= n || cc >= n) continue;
        const f = rr * n + cc;
        if (cells[f] !== p || group[f] <= grp.id) continue;
        link(grp.id, group[f], [m1, m2], s, f);
      }
    }
  }
  // Depth-first search for a route whose carriers are pairwise disjoint.
  const used = new Uint8Array(N), onPath = new Uint8Array(G + 2), trail = [];
  let budget = 6000;
  const dfs = node => {
    if (node === END) return true;
    if (--budget < 0) return false;
    onPath[node] = 1;
    // try direct links first, then the least crowded carriers
    const edges = adj[node].slice().sort((a, b) => a.carrier.length - b.carrier.length);
    for (const e of edges) {
      if (onPath[e.to] || e.carrier.some(x => used[x])) continue;
      for (const x of e.carrier) used[x] = 1;
      trail.push(e);
      if (dfs(e.to)) return true;
      trail.pop();
      for (const x of e.carrier) used[x] = 0;
    }
    onPath[node] = 0;
    return false;
  };
  if (!dfs(START)) return null;
  // Walk it through the groups: from where each group is entered to where it is left.
  const out = [];
  for (let k = 0; k + 1 < trail.length; k++) {
    const inE = trail[k], outE = trail[k + 1], grp = groups[inE.to];
    const entry = inE.at >= 0 ? [inE.at] : grp.cells.filter(c => axis[c] === 0);
    const exitAt = outE.from;
    const goal = exitAt >= 0 ? c => c === exitAt : c => axis[c] === n - 1;
    out.push(...pathWithin(cells, p, g, axis, entry, goal));
  }
  return out.length ? out : null;
}
