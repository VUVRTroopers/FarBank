// FarBank: the rules of Hex.
//
// The board is an n×n rhombus of hexagonal cells. Cell (r, c) has index r*n + c.
// Neighbours of (r, c): (r, c±1), (r±1, c), (r-1, c+1), (r+1, c-1).
//
//   WOOD  (the Woodsman) moves first and joins column 0 (near bank) to column n-1 (far bank).
//   STONE (the Mason) joins row 0 (upstream) to row n-1 (downstream).
//
// With the swap (pie) rule, the Mason may answer the opening move by claiming it:
// the stone is mirrored across the long diagonal ((r, c) → (c, r)), becomes the Mason's,
// and the Woodsman moves again. That's the same as the two players changing sides.

export const EMPTY = 0, WOOD = 1, STONE = 2;
export const other = p => 3 - p;

// Neighbour offsets in cyclic order around a cell; consecutive entries are adjacent to each other.
export const DIRS = [[0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1], [1, 0]];

const geoCache = new Map();

// Shared lookup tables for a board size.
// ring[i*6+k] is the k-th neighbour of cell i in cyclic order, or a code for what lies off the board:
//   -1 = the Woodsman's edge (beyond column 0 or n-1), -2 = the Mason's edge, -3 = beyond a corner.
export function geometry(n) {
  if (geoCache.has(n)) return geoCache.get(n);
  const size = n * n;
  const ring = new Int16Array(size * 6);
  const row = new Int8Array(size), col = new Int8Array(size);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    const i = r * n + c;
    row[i] = r; col[i] = c;
    for (let k = 0; k < 6; k++) {
      const rr = r + DIRS[k][0], cc = c + DIRS[k][1];
      const rOut = rr < 0 || rr >= n, cOut = cc < 0 || cc >= n;
      ring[i * 6 + k] = rOut && cOut ? -3 : cOut ? -1 : rOut ? -2 : rr * n + cc;
    }
  }
  const g = { n, size, ring, row, col };
  geoCache.set(n, g);
  return g;
}

export function neighbours(n, i) {
  const g = geometry(n), out = [];
  for (let k = 0; k < 6; k++) { const j = g.ring[i * 6 + k]; if (j >= 0) out.push(j); }
  return out;
}

// Does cell i touch the first / second goal edge of player p?
export function onStartEdge(n, p, i) { return p === WOOD ? i % n === 0 : i < n; }
export function onEndEdge(n, p, i) { return p === WOOD ? i % n === n - 1 : i >= n * (n - 1); }

// Shortest chain of p's stones joining p's two edges, as a list of cells from start edge to end edge,
// or null when p is not connected. Breadth-first, so the chain uses as few stones as possible.
export function winningPath(cells, n, p) {
  const g = geometry(n), size = n * n;
  const prev = new Int16Array(size).fill(-2);
  const queue = new Int16Array(size);
  let head = 0, tail = 0;
  for (let i = 0; i < size; i++) {
    if (cells[i] === p && onStartEdge(n, p, i)) { prev[i] = -1; queue[tail++] = i; }
  }
  while (head < tail) {
    const i = queue[head++];
    if (onEndEdge(n, p, i)) {
      const path = [];
      for (let k = i; k !== -1; k = prev[k]) path.push(k);
      return path.reverse();
    }
    for (let k = 0; k < 6; k++) {
      const j = g.ring[i * 6 + k];
      if (j >= 0 && cells[j] === p && prev[j] === -2) { prev[j] = i; queue[tail++] = j; }
    }
  }
  return null;
}

// All of p's stones connected to the given cells.
export function groupOf(cells, n, p, seeds) {
  const g = geometry(n), seen = new Uint8Array(n * n), out = [];
  const stack = seeds.filter(i => cells[i] === p);
  for (const s of stack) seen[s] = 1;
  while (stack.length) {
    const i = stack.pop();
    out.push(i);
    for (let k = 0; k < 6; k++) {
      const j = g.ring[i * 6 + k];
      if (j >= 0 && !seen[j] && cells[j] === p) { seen[j] = 1; stack.push(j); }
    }
  }
  return out;
}

export function letters(c) {
  // a..z, then aa, ab... (boards here never go past 19, but keep it total)
  let s = '';
  c += 1;
  while (c > 0) { const m = (c - 1) % 26; s = String.fromCharCode(97 + m) + s; c = Math.floor((c - 1) / 26); }
  return s;
}

export function cellName(n, i) { return letters(i % n) + (Math.floor(i / n) + 1); }

export function parseCell(n, text) {
  const m = /^([a-z]+)(\d+)$/i.exec(String(text).trim());
  if (!m) return -1;
  let c = 0;
  for (const ch of m[1].toLowerCase()) c = c * 26 + (ch.charCodeAt(0) - 96);
  c -= 1;
  const r = parseInt(m[2], 10) - 1;
  return r >= 0 && r < n && c >= 0 && c < n ? r * n + c : -1;
}

export const mirror = (n, i) => (i % n) * n + Math.floor(i / n);

// A game of Hex, with history, undo, swap, resignation and time forfeits.
export class HexGame {
  constructor({ n = 11, swap = true } = {}) {
    this.n = n;
    this.swapRule = !!swap;
    this.reset();
  }

  reset() {
    this.cells = new Int8Array(this.n * this.n);
    this.moves = [];          // {kind:'place', cell, player} | {kind:'swap', from, to, player}
    this.winner = EMPTY;
    this.reason = null;       // 'connect' | 'resign' | 'time' | 'left'
    this.path = null;         // winning chain, start edge → end edge
  }

  get size() { return this.n * this.n; }
  get over() { return this.winner !== EMPTY; }
  get toMove() { return this.moves.length % 2 === 0 ? WOOD : STONE; }
  get lastMove() { return this.moves.length ? this.moves[this.moves.length - 1] : null; }
  get stonesPlaced() { return this.cells.reduce((a, v) => a + (v ? 1 : 0), 0); }

  // The cell most recently changed (for "last move" markers).
  get lastCell() {
    const m = this.lastMove;
    return !m ? -1 : m.kind === 'swap' ? m.to : m.cell;
  }

  isLegal(i) {
    return !this.over && Number.isInteger(i) && i >= 0 && i < this.size && this.cells[i] === EMPTY;
  }

  canSwap() {
    return !this.over && this.swapRule && this.moves.length === 1 && this.moves[0].kind === 'place';
  }

  play(i) {
    if (!this.isLegal(i)) return null;
    const player = this.toMove;
    this.cells[i] = player;
    const move = { kind: 'place', cell: i, player };
    this.moves.push(move);
    this.checkWin(player);
    return move;
  }

  swap() {
    if (!this.canSwap()) return null;
    const from = this.moves[0].cell, to = mirror(this.n, from);
    this.cells[from] = EMPTY;
    this.cells[to] = STONE;
    const move = { kind: 'swap', from, to, player: STONE };
    this.moves.push(move);
    this.checkWin(STONE);   // can't connect with one stone unless n = 1, but stay honest
    return move;
  }

  checkWin(player) {
    const path = winningPath(this.cells, this.n, player);
    if (path) { this.winner = player; this.reason = 'connect'; this.path = path; }
    return !!path;
  }

  resign(player) {
    if (this.over) return false;
    this.winner = other(player); this.reason = 'resign'; this.path = null;
    return true;
  }

  timeout(player) {
    if (this.over) return false;
    this.winner = other(player); this.reason = 'time'; this.path = null;
    return true;
  }

  // Take back the last move. Returns it, or null when there is nothing to undo.
  undo() {
    const m = this.moves.pop();
    if (!m) return null;
    if (m.kind === 'place') this.cells[m.cell] = EMPTY;
    else { this.cells[m.to] = EMPTY; this.cells[m.from] = WOOD; }
    this.winner = EMPTY; this.reason = null; this.path = null;
    return m;
  }

  // Board as it stood after the first k moves (for reviewing a finished game).
  cellsAt(k) {
    const cells = new Int8Array(this.size);
    for (const m of this.moves.slice(0, k)) {
      if (m.kind === 'place') cells[m.cell] = m.player;
      else { cells[m.from] = EMPTY; cells[m.to] = STONE; }
    }
    return cells;
  }

  notation(m) {
    return m.kind === 'swap' ? 'swap' : cellName(this.n, m.cell);
  }

  toJSON() {
    return {
      n: this.n, swap: this.swapRule,
      moves: this.moves.map(m => (m.kind === 'swap' ? 'swap' : cellName(this.n, m.cell))),
      winner: this.winner, reason: this.reason,
    };
  }

  static fromJSON(data) {
    const n = Number(data?.n);
    if (!Number.isInteger(n) || n < 3 || n > 19) return null;
    const g = new HexGame({ n, swap: !!data.swap });
    for (const t of Array.isArray(data.moves) ? data.moves : []) {
      if (g.over) break;
      const ok = t === 'swap' ? g.swap() : g.play(parseCell(n, t));
      if (!ok) return null;
    }
    if (!g.over && ['resign', 'time', 'left'].includes(data.reason) && (data.winner === WOOD || data.winner === STONE)) {
      g.winner = data.winner; g.reason = data.reason;
    }
    return g;
  }
}
