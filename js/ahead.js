// Reading ahead: proves wins that take several moves to bring about, whatever the other side does. The
// puzzles are made of these (puzzles.js). finish.js sees the last step only, a chain that one more piece
// makes unstoppable; this looks further back from there, move by move.
//
// How it stays quick: if p could close a chain in some way, the other side has to do something about it, and
// only a move in the cells that chain leans on does. With several ways to close one, only the cells they
// all lean on will do, and often there are none. So each time only a few answers need trying, and what is
// left of a won position is the cells it leans on, which cut down the answers one step further back.
//
// What it proves is so. What it can't prove may still be won: it gives up at a limit, and tries only the
// likelier moves for p.
//
// The same reading serves for one leg of the way: whether a piece can be brought home to one edge, whatever the
// rest of the board does (see `leg`, and ladders.js).

import { geometry, winningPath, DIRS, WOOD, EMPTY } from './hex.js';

const FAR = 999, WIDE = 14;

export function createReader(n) {
  const { col, row } = geometry(n), S = n * n, W = (S + 31) >> 5;
  const at = (r, c) => (r < 0 || c < 0 || r >= n || c >= n ? -1 : r * n + c);
  // around each cell: its neighbours, and [a cell a bridge away, the two cells between]…
  const near = [], over = [];
  for (let i = 0; i < S; i++) {
    const step = DIRS.map(([r, c]) => at(row[i] + r, col[i] + c));
    near.push(Int16Array.from(step.filter(j => j >= 0)));
    over.push(Int16Array.from(DIRS.flatMap(([r, c], k) => {
      const [r2, c2] = DIRS[(k + 1) % 6], j = at(row[i] + r + r2, col[i] + c + c2);
      return j >= 0 ? [j, step[k], step[(k + 1) % 6]] : [];
    })));
  }
  const place = p => (p === WOOD ? col : row);

  // sets of cells, 32 to a number
  const has = (b, i) => (b[i >> 5] >>> (i & 31)) & 1, put = (b, i) => { b[i >> 5] |= 1 << (i & 31); };
  const none = b => { for (let i = 0; i < W; i++) if (b[i]) return false; return true; };
  const cellsOf = b => { const out = []; for (let i = 0; i < S; i++) if (has(b, i)) out.push(i); return out; };

  // How every cell hangs on to one of p's edges through a chain of p's pieces: at the cost of how many
  // links, from which cell, and over which two open cells. An empty cell can hang on, but nothing hangs on it.
  const sideOf = () => ({ cost: new Int16Array(S), from: new Int16Array(S), a: new Int16Array(S), b: new Int16Array(S) });
  const A = sideOf(), B = sideOf(), done = new Uint8Array(S);
  const bucket = Array.from({ length: S + 2 }, () => new Int16Array(S * 2)), size = new Int16Array(S + 2);
  let ties = null;            // { p, to: cell → cells, edge: cell → 1 (near) and/or 2 (far) }: joined for good (see `tied`)
  let leg = null;             // { from, last }: only `from` has to be joined, to that edge. Otherwise edge to edge
  function reach(cells, p, last, s, from = -1) {
    const P = place(p), q = 3 - p, edge = last ? n - 1 : 0, second = last ? n - 2 : 1;
    let top = 0;
    s.cost.fill(FAR); done.fill(0); size[0] = 0;
    const relax = (j, c, from, a, b) => {
      if (done[j] || c >= s.cost[j]) return;
      s.cost[j] = c; s.from[j] = from; s.a[j] = a; s.b[j] = b;
      while (top < c) size[++top] = 0;
      if (size[c] < S * 2) bucket[c][size[c]++] = j;
    };
    const spare = (i, a, b) => { for (let j = i; j >= 0; j = s.from[j]) if (s.a[j] === a || s.a[j] === b || s.b[j] === a || s.b[j] === b) return false; return true; };
    if (from >= 0) relax(from, 0, -1, -1, -1);
    else for (let k = 0; k < n; k++) {
      const i = p === WOOD ? k * n + edge : edge * n + k, j = p === WOOD ? k * n + second : second * n + k;
      if (cells[i] !== q) relax(i, 0, -1, -1, -1);
      if (cells[j] === q) continue;
      let a = -1, b = -1;
      for (const x of near[j]) if (P[x] === edge && cells[x] === EMPTY) { if (a < 0) a = x; else b = x; }
      if (b >= 0) relax(j, 1, -1, a, b);
    }
    if (from < 0 && ties && ties.p === p) for (const [i, e] of ties.edge) if (e & (last ? 2 : 1)) relax(i, 0, -1, -1, -1);
    for (let c = 0; c <= top; c++) while (size[c]) {
      const i = bucket[c][--size[c]];
      if (done[i] || s.cost[i] !== c) continue;
      done[i] = 1;
      if (cells[i] !== p) continue;
      for (const j of near[i]) if (cells[j] !== q) relax(j, c, i, -1, -1);
      if (ties && ties.p === p && ties.to.has(i)) for (const j of ties.to.get(i)) relax(j, c, i, -1, -1);
      const o = over[i];
      for (let k = 0; k < o.length; k += 3) if (cells[o[k]] !== q && !done[o[k]] && c + 1 < s.cost[o[k]] && cells[o[k + 1]] === EMPTY && cells[o[k + 2]] === EMPTY && spare(i, o[k + 1], o[k + 2])) relax(o[k], c + 1, i, o[k + 1], o[k + 2]);
    }
  }

  // Every way p could make a chain unstoppable with one more piece: { move, on (the cells it leans on), left
  // (links to fill) }. If one stands already, just that, with move -1.
  const mark = new Int32Array(S);
  let marks = 0;
  function threats(cells, p) {
    if (leg) { reach(cells, p, leg.last, A); reach(cells, p, false, B, leg.from); }
    else { reach(cells, p, false, A); reach(cells, p, true, B); }
    const out = [];
    for (let i = 0; i < S; i++) {
      if (A.cost[i] >= FAR || B.cost[i] >= FAR) continue;
      const on = new Uint32Array(W);
      let fits = true;
      marks++;
      for (let j = i; j >= 0; j = A.from[j]) if (A.a[j] >= 0) { mark[A.a[j]] = mark[A.b[j]] = marks; put(on, A.a[j]); put(on, A.b[j]); }
      for (let j = i; j >= 0 && fits; j = B.from[j]) if (B.a[j] >= 0) { fits = mark[B.a[j]] !== marks && mark[B.b[j]] !== marks; put(on, B.a[j]); put(on, B.b[j]); }
      if (!fits || has(on, i)) continue;
      const left = A.cost[i] + B.cost[i];
      if (cells[i] === p) return [{ move: -1, on, left }];
      put(on, i);
      out.push({ move: i, on, left });
    }
    return out;
  }

  // The cells all of them lean on; `all`, if given, gathers those that any of the ones needed for that do.
  function shared(ways, all = null) {
    const must = ways[0].on.slice();
    all?.set(ways[0].on);
    for (let k = 1; k < ways.length && !none(must); k++) {
      let cut = false;
      for (let i = 0; i < W; i++) { const x = (must[i] & ways[k].on[i]) >>> 0; if (x !== must[i]) cut = true; must[i] = x; }
      if (cut && all) for (let i = 0; i < W; i++) all[i] |= ways[k].on[i];
    }
    return must;
  }

  let looked = 0, limit = Infinity;

  // p has just built. Does p win within `depth` more moves of theirs, whatever comes? null if that can't be
  // proved, or { on, depth, answers: [[the other side's move, p's answer, how many moves that still takes]] }.
  function holds(cells, p, depth) {
    if (looked++ > limit) return null;
    const ways = threats(cells, p), all = new Uint32Array(W), answers = [];
    if (ways.length && ways[0].move < 0) return { on: ways[0].on, depth: 0, answers };
    if (depth < 1) return null;
    let must, took = 1;
    if (ways.length) must = shared(ways, all);
    else {
      // no threat yet: what if the other side did nothing?
      const w = depth < 2 ? null : wins(cells, p, depth, ways);
      if (!w) return null;
      must = w.on.slice(); all.set(w.on); took = w.depth;
    }
    for (const x of cellsOf(must)) {
      if (!has(must, x)) continue;                 // an answer found on the way does for this one too
      cells[x] = 3 - p;
      const w = wins(cells, p, depth);
      cells[x] = EMPTY;
      if (!w) return null;
      answers.push([x, w.move, w.depth]);
      for (let i = 0; i < W; i++) { must[i] &= w.on[i]; all[i] |= w.on[i]; }
      put(all, x);
      took = Math.max(took, w.depth);
    }
    return { on: all, depth: took, answers };
  }

  // p is to move: a move that wins within `depth` moves of theirs, the shortest first: { move, on, depth } or null.
  function wins(cells, p, depth, ways = threats(cells, p)) {
    if (ways.length) { const w = ways.reduce((a, b) => (b.left < a.left ? b : a)); return { move: w.move, on: w.on, depth: 1 }; }
    if (depth < 2) return null;
    const tries = likely(cells, p);
    for (let d = 2; d <= depth; d++) for (const move of tries) {
      const h = after(cells, p, move, d - 1);
      if (h) { const on = h.on.slice(); put(on, move); return { move, on, depth: d }; }      // d, even if h is shorter: threats() can miss a way, and no less than d would prove this again
      if (looked > limit) return null;
    }
    return null;
  }

  const after = (cells, p, move, depth) => { cells[move] = p; const h = holds(cells, p, depth); cells[move] = EMPTY; return h; };

  // Once nothing can stop p, the way home: the cells that finish the chain, as they'd be played, the other side's
  // first. null if p isn't there yet.
  function home(cells, p) {
    const now = Int8Array.from(cells), out = [];
    for (;;) {
      if (winningPath(now, n, p)) return out;
      const [chain] = threats(now, p);
      if (!chain || chain.move >= 0) return null;
      const open = cellsOf(chain.on), x = open[Math.floor(Math.random() * open.length)];
      now[x] = 3 - p;
      // the piece that mends it, or, where that did no harm, one that fills another link
      const ways = threats(now, p), best = ways.reduce((a, b) => (b.left < a.left ? b : a), { left: FAR }), move = best.move === -1 ? cellsOf(best.on)[0] : best.move;
      if (move === undefined) return null;                       // not seen again: it can be played on by hand
      now[move] = p; out.push(x, move);
    }
  }

  // The moves worth trying for p: where the other side threatens to get through, only those that get in the
  // way of all it could do; and of these the ones on the shortest ways across.
  function likely(cells, p, wide = WIDE) {
    const theirs = leg ? [] : threats(cells, 3 - p);
    if (theirs.length && theirs[0].move < 0) return [];
    const must = theirs.length ? shared(theirs) : null, out = [];
    const a = steps(cells, p, leg ? leg.last : false), b = leg ? steps(cells, p, false, leg.from) : steps(cells, p, true);
    for (let i = 0; i < S; i++) if (cells[i] === EMPTY && a[i] < FAR && b[i] < FAR && (!must || has(must, i))) out.push([a[i] + b[i], i]);
    // for one leg, in the same order whichever edge and side it is, so that it takes as much reading
    const back = leg && !leg.last ? -1 : 1, along = i => (leg && p !== WOOD ? col[i] * n + row[i] : i);
    return out.sort((x, y) => x[0] - y[0] || back * (along(x[1]) - along(y[1]))).slice(0, wide).map(x => x[1]);
  }

  // How many more pieces it takes p to join each cell to an edge (or to the piece `from`), whole bridges counting
  // as joined.
  function steps(cells, p, last, from = -1) {
    const P = place(p), q = 3 - p, edge = last ? n - 1 : 0, second = last ? n - 2 : 1, dist = new Int16Array(S).fill(FAR), queue = [[]];
    const relax = (j, c) => { const d = c + (cells[j] === p ? 0 : 1); if (cells[j] !== q && d < dist[j]) { dist[j] = d; (queue[d] ||= []).push(j); } };
    if (from >= 0) relax(from, 0);
    else for (let i = 0; i < S; i++) if (P[i] === edge || (P[i] === second && near[i].filter(j => P[j] === edge && cells[j] === EMPTY).length === 2)) relax(i, 0);
    if (from < 0 && ties && ties.p === p) for (const [i, e] of ties.edge) if (e & (last ? 2 : 1)) relax(i, 0);
    for (let c = 0; c < queue.length; c++) for (const list = queue[c] || []; list.length;) {
      const i = list.pop(), o = over[i];
      if (dist[i] !== c) continue;
      for (const j of near[i]) relax(j, c);
      if (ties && ties.p === p && cells[i] === p && ties.to.has(i)) for (const j of ties.to.get(i)) relax(j, c);
      for (let k = 0; k < o.length; k += 3) if (cells[o[k + 1]] === EMPTY && cells[o[k + 2]] === EMPTY) relax(o[k], c);
    }
    return dist;
  }

  // A chain hangs together by its bridges, each good for itself: go into one of its two cells, and the other mends
  // it. So whoever reads far ahead can take them as mended, if they give up both cells for anything else: what p
  // wins like that, p wins. It saves going through every one of them again at every step, and is what makes a long
  // ladder short work. The board with p's bridges tied like that, or null if there are none.
  function tied(cells, p) {
    const P = place(p), q = 3 - p, board = Int8Array.from(cells), to = new Map(), edge = new Map(), root = new Int16Array(S + 2).map((_, i) => i);
    const top = i => { while (root[i] !== i) i = root[i]; return i; }, EDGES = [S, S + 1];
    const join = (a, b) => { const x = top(a), y = top(b); root[x] = y; return x !== y; };
    for (let i = 0; i < S; i++) if (cells[i] === p) {
      for (const j of near[i]) if (cells[j] === p) join(i, j);
      if (P[i] === 0) join(i, EDGES[0]);
      if (P[i] === n - 1) join(i, EDGES[1]);
    }
    let any = false;
    const free = (a, b) => board[a] === EMPTY && board[b] === EMPTY, give = (a, b) => { board[a] = board[b] = q; any = true; };
    for (let i = 0; i < S; i++) if (cells[i] === p) {
      for (let k = 0, o = over[i]; k < o.length; k += 3) if (o[k] > i && cells[o[k]] === p && free(o[k + 1], o[k + 2]) && join(i, o[k])) {
        give(o[k + 1], o[k + 2]);
        for (const [a, b] of [[i, o[k]], [o[k], i]]) to.set(a, [...(to.get(a) || []), b]);
      }
      for (const [line, at, bit] of [[1, 0, 1], [n - 2, n - 1, 2]]) if (P[i] === line) {
        const two = near[i].filter(j => P[j] === at);
        if (two.length === 2 && free(two[0], two[1]) && join(i, EDGES[bit - 1])) { give(two[0], two[1]); edge.set(i, (edge.get(i) || 0) | bit); }
      }
    }
    return any ? { board, ties: { p, to, edge } } : null;
  }
  // Each question may look at so many positions at most. (`cells` are changed while it reads, and put back.)
  const ask = f => (cells, p, x, y, most = 2000) => { looked = 0; limit = most; return f(cells, p, x, y); };
  const inTies = (cells, p, f) => { const t = tied(cells, p); if (!t) return null; ties = t.ties; try { return f(t.board); } finally { ties = null; } };
  const read = ask((cells, p, depth) => wins(cells, p, depth)), stands = ask((cells, p, depth) => holds(cells, p, depth)), tried = ask((cells, p, move, depth) => after(cells, p, move, depth));
  const along = f => (cells, p, from, last, ...a) => { leg = { from, last }; try { return f(cells, p, ...a); } finally { leg = null; } };
  return {
    threats,
    // the same for one leg: bringing p's piece `from` home to one edge (`last`: the far one)
    leg: {
      threats: along(threats),
      wins: along((cells, p, depth, most) => read(cells, p, depth, null, most)),
      // with the other side to move
      holds: along((cells, p, depth, most) => stands(cells, p, depth, null, most)),
    },
    home,
    likely,
    // the shortest win for p, to move, within `depth` of their moves: { move, depth, on (the cells it leans on) }, or null
    wins: (cells, p, depth, most) => read(cells, p, depth, null, most),
    // after p's `move`, is it won within `depth` more? { depth, answers }, or null
    after: (cells, p, move, depth, most) => tried(cells, p, move, depth, most),
    // the same two with p's chains tied. A move that goes into a bridge isn't counted in the depth: it is mended,
    // and all is as before
    tied: {
      wins: (cells, p, depth, most) => inTies(cells, p, board => read(board, p, depth, null, most)),
      after(cells, p, move, depth, most) {
        cells[move] = p;
        try { return inTies(cells, p, board => stands(board, p, depth, null, most)); } finally { cells[move] = EMPTY; }
      },
    },
    cellsOf,
  };
}
