// Ladders. One side runs along its edge, a row or two out, and every step threatens to drop to it, so every step
// has to be answered right below. So the two run on side by side until they meet something: another of the
// runner's pieces, which takes it home, or one of the other side's, which ends it.
//
// This finds the ladders on a board and runs each to its end. Whether one matters is another question: with
// pieces all over the board nearly any move helps some ladder or other. So the coach (reasons.js) speaks of one
// only where the reader (ahead.js) can prove that it is what brings the piece home.

import { geometry, WOOD, EMPTY } from './hex.js';
import { createReader } from './ahead.js';

const DEEP = 6, READ = 500;               // moves ahead, and positions looked at, for a proof

let last = null;
// One is kept, for the size of board in play.
export function laddersOn(n) { return last && last.n === n ? last : (last = createLadders(n)); }

function createLadders(n) {
  const S = n * n, { row, col } = geometry(n), R = createReader(n);
  // The board as p sees it from one of its edges: `out` rows from it, `on` cells along. Below the cell (out, on)
  // are (out - 1, on) and (out - 1, on + 1), from either side.
  const views = [1, 2].map(p => [false, true].map(far => {
    const at = (out, on) => {
      if (out < 0 || on < 0 || out >= n || on >= n) return -1;
      const a = far ? n - 1 - out : out, b = far ? n - 1 - on : on;
      return p === WOOD ? b * n + a : a * n + b;
    };
    const out = i => { const a = p === WOOD ? col[i] : row[i]; return far ? n - 1 - a : a; };
    const on = i => { const b = p === WOOD ? row[i] : col[i]; return far ? n - 1 - b : b; };
    // the two cells below, the one behind first for someone going in direction s
    const below = (i, s) => { const h = out(i) - 1, t = on(i), two = [at(h, t), at(h, t + 1)]; return s > 0 ? two : two.reverse(); };
    return { far, at, out, on, below, next: (i, s) => at(out(i), on(i) + s) };
  }));
  const viewsOf = p => views[p - 1];

  // The ladder p's piece `head` has in direction s along the edge of view V, with p to move. null if there is none.
  //   path    the steps and their answers in turn, the first of them p's
  //   steps   how many of p's steps have to be answered (0 if it is one move from home as it is)
  //   home    it gets there: `path` then ends with the move that does it, and `on` is the piece that was waiting (or -1)
  //   end     where it runs out, if it doesn't
  function run(cells, p, V, head, s) {
    const q = 3 - p, high = V.out(head);
    if (cells[head] !== p || (high !== 1 && high !== 2)) return null;
    const [behind, ahead] = V.below(head, s);
    if (ahead < 0 || cells[ahead] !== q || (behind >= 0 && cells[behind] !== q)) return null;       // nothing in its way, or a way down
    const board = Int8Array.from(cells), path = [];
    let at = head, steps = 0;
    const over = end => (steps ? { p, head, s, far: V.far, path, steps, home: false, end, on: -1 } : null);
    for (;;) {
      const ways = R.leg.threats(board, p, head, V.far);
      if (ways.length) {
        if (ways[0].move < 0) return null;                      // home already
        const { move } = ways.reduce((a, b) => (b.left < a.left ? b : a));
        path.push(move);
        return { p, head, s, far: V.far, path, steps, home: true, end: move, on: waiting(cells, p, V, move) };
      }
      const step = V.next(at, s);
      if (step < 0) return over(at);
      if (board[step] === q) return over(step);
      const fresh = board[step] === EMPTY;
      at = step;
      if (!fresh) continue;                                     // a piece of p's own on the way, though not home itself
      const [, under] = V.below(step, s);
      if (under < 0 || board[under] !== EMPTY) return over(under < 0 ? step : under);
      // does it have to be answered?
      board[step] = p;
      if (high === 2) { board[under] = p; const drops = R.leg.threats(board, p, head, V.far); board[under] = EMPTY; if (!drops.length || drops[0].move >= 0) return over(under); }
      board[under] = q;
      path.push(step, under); steps++;
    }
  }

  // Of p's pieces that are home to that edge already, the one the runner meets with its last move: the nearest to
  // it, and of those the one closest to the edge.
  function waiting(cells, p, V, move) {
    let best = -1, near = 3;
    for (let i = 0; i < S; i++) {
      const r = row[i] - row[move], c = col[i] - col[move], d = Math.max(Math.abs(r), Math.abs(c), Math.abs(r + c)) + V.out(i) / 100;
      if (cells[i] !== p || d >= near) continue;
      const w = R.leg.threats(cells, p, i, V.far);
      if (w.length && w[0].move < 0) { best = i; near = d; }
    }
    return best;
  }

  // Every ladder p has that takes a step or more, with p to move.
  function all(cells, p) {
    const found = [];
    for (const V of viewsOf(p)) for (const high of [1, 2]) for (let t = 0; t < n; t++) {
      const i = V.at(high, t);
      if (cells[i] === p) for (const s of [1, -1]) { const r = run(cells, p, V, i, s); if (r && r.steps) found.push(r); }
    }
    return found;
  }

  // The same ladder on another board.
  const again = (cells, r) => run(cells, r.p, viewsOf(r.p)[r.far ? 1 : 0], r.head, r.s);

  // Would p's piece on `x`, built ahead of this ladder, take it home? The ladder running on to it, that is, and
  // not some other way round.
  function catches(cells, r, x) {
    const V = viewsOf(r.p)[r.far ? 1 : 0], board = Int8Array.from(cells);
    if (cells[x] !== EMPTY || (V.on(x) - V.on(r.head)) * r.s <= 0) return null;
    board[x] = r.p;
    const then = again(board, r);
    if (!then || !then.home) return null;
    if (then.steps) return { ...then, on: x };
    board[r.path[0]] = r.p;                      // it is only a step away: is that the step?
    const w = R.leg.threats(board, r.p, r.head, r.far);
    return w.length && w[0].move < 0 ? { ...then, path: [r.path[0]], end: r.path[0], on: x } : null;
  }

  return {
    n, all, again, catches,
    // Is a ladder's runner home as things stand? With the other side to move, or with the runner to move?
    held: (cells, r) => !!R.leg.holds(cells, r.p, r.head, r.far, DEEP, READ),
    gets: (cells, r) => !!R.leg.wins(cells, r.p, r.head, r.far, DEEP, READ),
    leg: R.leg, viewsOf,
  };
}
