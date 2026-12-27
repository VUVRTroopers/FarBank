// Puzzles: positions with a strongest move to find, made up on the spot and never the same twice.
//
// A puzzle comes out of a game two computers play against each other in a second or less. They play well
// enough to make sensible positions, and loosely enough to leave openings, and wherever one of them has
// left the other a chance there is a puzzle. Each is then judged move by move: every plausible move gets
// a search of its own, so it is known how strong each one is and what its answer would be.
//
// The ten grades climb in two halves. In the first the win can be proved (see finish.js), and the puzzle is
// played out to the end: the last link of a chain at I, up to five or six moves ahead at V. In the second
// there is only the search to go by, the board grows emptier, and fewer and fewer moves will do.
//
// It is all plain work on numbers, so it runs in a worker (puzzle-worker.js) or, sliced, on the page.

import { createSearcher } from './ai.js';
import { createFinisher } from './finish.js';
import { HexGame, WOOD, STONE, EMPTY } from './hex.js';
import { explain } from './reasons.js';

// to: how many moves from the win; or full: how much of the board is taken, and find: moves to find.
// fits: how many moves may count as right. near: how far short of the strongest one of them may fall, in
// chances of winning; or, on the way to a sure win, how many moves longer it may take. beyond: the answer must be more than this (kinds of reason, see reasons.js).
// unseen: the answer should not be the first move that comes to mind.
const REFLEX = ['save', 'win', 'stop'], SMALL = [...REFLEX, 'join'];     // needing no thought, and hardly any
export const GRADES = [null,
  { to: [1, 2], fits: 5, near: 1, beyond: [] },
  { to: [2, 3], fits: 4, near: 1, beyond: REFLEX },
  { to: [3, 4], fits: 3, near: 1, beyond: REFLEX },
  { to: [4, 5], fits: 2, near: 0, beyond: SMALL },
  { to: [5, 12], fits: 2, near: 0, beyond: SMALL },
  { full: [0.2, 0.34], find: [2, 2], fits: 4, near: 0.14, beyond: SMALL },
  { full: [0.14, 0.26], find: [2, 3], fits: 3, near: 0.12, beyond: SMALL },
  { full: [0.1, 0.2], find: [2, 3], fits: 3, near: 0.1, beyond: SMALL },
  { full: [0.07, 0.14], find: [3, 3], fits: 2, near: 0.08, beyond: SMALL },
  { full: [0.04, 0.1], find: [3, 4], fits: 2, near: 0.07, beyond: SMALL, unseen: true },
];
const SAME = 0.02;             // a move this close to the strongest is as strong
const CLEAR = 0.05;            // and in a puzzle those that count stand out from the rest by this much
const LONGER = 0.88;           // what a move is worth, at most, that may still win but isn't on the short way
const LOOK = 2400, AFTER = 800;   // positions looked at: before a move, and after each one tried,
const SURER = 2800, AGAIN = 3;    // and after the leading ones, a second time, where there is no proof to go by
const NOW = 2, SOON = 1;
const TRIED = 8;               // moves tried, in the order they caught the eye

// Where the line falls between the moves that count and the rest, `ws` being what each is worth, the most
// first: in the widest gap, if there is a clear one with no more than `fits` moves above it. Otherwise 0.
export function lineIn(ws, near, fits, clear = CLEAR) {
  let widest = 0, line = 0;
  for (let i = 1; i <= Math.min(fits, ws.length) && ws[0] - ws[i - 1] <= near; i++) {
    const next = i < ws.length ? ws[i] : 0, gap = ws[i - 1] - next;
    if (gap >= clear && gap > widest) { widest = gap; line = (ws[i - 1] + next) / 2; }
  }
  return line;
}

// How a move worth w measures up in a position that has been looked at: 'best', 'strong' or 'weak'. A weak
// one can still win where the win is sure (`still`): there is only a shorter way.
export const measure = (w, look) => (w >= look.value - SAME ? 'best' : w >= look.line ? 'strong' : 'weak');
export const still = (w, look) => look.left > 0 && w >= LONGER - SAME && w < look.line;

const hash = text => { let h = 5381; for (let i = 0; i < text.length; i++) h = Math.imul(h, 33) ^ text.charCodeAt(i); return (h >>> 0).toString(36); };
export const puzzleKey = (n, cells) => n.toString(36) + hash(Array.from(cells).join(''));

const between = ([a, b], x = Math.random()) => a + Math.floor(x * (b - a + 1));
const shuffle = list => { for (let i = list.length - 1; i > 0; i--) { const j = between([0, i]); [list[i], list[j]] = [list[j], list[i]]; } return list; };
const now = () => performance.now();

// `slice` is how long to search before letting other things happen (ms).
export function createPuzzler({ judge = null, slice = 40 } = {}) {
  const boards = new Map();    // size → { S: searcher, F: finisher }; one is kept, as they are large
  const boardFor = n => {
    if (!boards.has(n)) { boards.clear(); boards.set(n, { S: createSearcher(n), F: createFinisher(n) }); }
    return boards.get(n);
  };

  // One search at a time, the most pressing first: a player waiting (NOW), what they are likely to need next
  // (SOON), then the next puzzle.
  const queue = [];
  let busy = false;
  const rest = () => new Promise(r => setTimeout(r, 0));
  function search(n, setup, { looks = Infinity, rank = 0, watch = null } = {}) {
    return new Promise((resolve, reject) => {
      const job = { n, setup, looks, watch, resolve, reject, rank };
      const at = queue.findIndex(q => q.rank < rank);
      if (at < 0) queue.push(job); else queue.splice(at, 0, job);
      pump();
    });
  }
  async function pump() {
    if (busy) return;
    busy = true;
    while (queue.length) {
      const q = queue.shift();
      try {
        const job = boardFor(q.n).S.start({ ...q.setup, judge });
        let rested = now();
        while (!job.done && job.iterations < q.looks) {
          job.run(q.watch ? 0 : Math.min(slice, 12));
          if (q.watch && !job.done) q.watch(job.leader());
          if (now() - rested > slice) { await rest(); rested = now(); }
        }
        q.resolve(q.setup.study ? (job.done ? job.result : job.stop().result) : job.result);
      } catch (err) { q.reject(err); }
      await rest();
    }
    busy = false;
  }

  // What player q answers with when p's pieces stand as in `cells`, given what the search would play: if
  // p's chain can't be stopped any more, q makes them prove it, link by link.
  function answer(n, cells, p, searched) {
    const { F } = boardFor(n), links = F.links(cells, p), q = 3 - p;
    if (!links.length) return searched;
    const beside = i => explain(cells, n, q, i).kind === 'none' ? 0 : 1;
    const picks = links.flat().map(i => [i, beside(i) + Math.random()]);
    return picks.sort((a, b) => b[1] - a[1])[0][0];
  }

  // Try a move: { move, w, reply }: how good it is for the player who makes it and what comes back.
  async function attempt(n, cells, p, move, rank, looks = AFTER) {
    const after = Int8Array.from(cells);
    after[move] = p;
    if (boardFor(n).S.winningCells(cells, p).includes(move)) return { move, w: 1, reply: -1 };
    const r = await search(n, { cells: after, toMove: 3 - p, level: 'coach', study: true }, { looks, rank });
    return { move, w: 1 - r.value, reply: r.value > 0.99 ? r.best : answer(n, after, p, r.best) };
  }

  // Look a position over for the player to move: { value, best, line, moves: [{ move, w, reply }] (strongest
  // first), left }. A move counts if it is worth `line` or more, and `left` is how many moves from the win
  // they are, if it can be proved. With `most`, gives up (null) if there is no clear line with at most that
  // many moves above it.
  async function look(n, cells, p, grade, { rank = 0, most = 0 } = {}) {
    const { S, F } = boardFor(n), home = F.finish(cells, p), wins = S.winningCells(cells, p);
    if (wins.length) return { value: 1, best: wins[0], line: 1, moves: wins.map(move => ({ move, w: 1, reply: -1 })), left: 1 };
    const eyed = [];            // the moves that led the search at some point, the last first
    const s = await search(n, { cells, toMove: p, level: 'coach', study: true, prove: false }, { looks: home ? AFTER : LOOK, rank, watch: m => { if (!eyed.includes(m)) eyed.unshift(m); } });
    if (!home) eyed.push(...(await glance(n, cells, p)).moves.slice(0, 4).map(m => m[0]));
    const moves = [], { near } = GRADES[grade], sorted = () => moves.sort((a, b) => b.w - a.w);
    const line = () => lineIn(sorted().map(m => m.w), near, most || 4);
    const won = move => { const after = Int8Array.from(cells); after[move] = p; return { move, w: 0.99, reply: answer(n, after, p, -1) }; };
    // on the way to a sure win the moves are told apart by how long they leave it, and getting no closer won't do
    const whole = home && F.gaps(cells, p) >= 0, worth = left => (left === home.left ? 0.99 : left <= home.left + near && !whole ? 0.94 : LONGER);
    if (home) home.sure.forEach((move, k) => moves.push({ ...won(move), w: worth(home.lefts[k]) }));
    for (const move of new Set([...eyed, ...s.moves.map(m => m.move)])) {
      if (moves.length >= (home ? home.sure.length + 3 : TRIED)) break;
      if (moves.some(m => m.move === move)) continue;
      moves.push(await attempt(n, cells, p, move, rank));
      if (most && !home && moves.length > most && !line()) return null;
    }
    if (home) {
      for (const m of moves) if (!home.sure.includes(m.move)) m.w = Math.min(m.w, LONGER);
      sorted().sort((a, b) => (b.move === home.move) - (a.move === home.move));
      return { value: 0.99, best: home.move, line: 0.92, moves, left: home.left + 1 };
    }
    for (const m of sorted().slice(0, AGAIN)) Object.assign(m, await attempt(n, cells, p, m.move, rank, SURER));
    const at = line();
    if (most && !at) return null;
    return { value: moves[0].w, best: moves[0].move, line: at || moves[0].w - near, moves, left: 0 };
  }

  // Someone's quick game, up to `stop` moves or to its end.
  async function play(n, stop, off) {
    const g = new HexGame({ n, swap: false }), lv = { [WOOD]: between([3, 6]), [STONE]: between([3, 6]) };
    g.play(between([0, n * n - 1]));
    while (!g.over && g.moves.length < stop && !off()) {
      const r = await search(n, { cells: g.cells, toMove: g.toMove, level: lv[g.toMove] });
      if (!g.play(r.move)) return null;
    }
    return g;
  }

  // Positions out of a game that are won in from–to moves by whoever is to move, but only if they find the
  // way: those that came up, and those there would have been without one piece of a chain that by then
  // could no longer be stopped. Each is the list of its pieces, in order.
  function wins(g, { to: [from, to], beyond }, fits) {
    const { n } = g, { F } = boardFor(n), out = [], order = g.moves.map(m => m.cell), when = [];
    const add = (moves, cells, p) => {
      if (F.gaps(cells, p) >= 0 || F.gaps(cells, 3 - p) >= 0) return;
      const home = F.finish(cells, p);
      if (!home || home.left + 1 < from || home.left + 1 > to || home.sure.length > fits) return;
      if (!beyond.includes(explain(cells, n, p, home.move).kind)) out.push({ moves });
    };
    for (let k = 2; k < order.length; k++) when.push(k);
    for (const k of shuffle(when)) {
      if (out.length >= 3) break;
      const cells = g.cellsAt(k), p = k % 2 ? STONE : WOOD, left = F.gaps(cells, 3 - p);
      if (left < 0) add(order.slice(0, k), cells, p);
      else if (left + 1 >= from && left + 1 <= to) {      // q has just built, and is through
        const q = 3 - p, his = order.slice(0, k).filter((_, i) => (i % 2 ? STONE : WOOD) === q), theirs = order.slice(0, k).filter((_, i) => (i % 2 ? STONE : WOOD) === p);
        for (const x of shuffle([...his]).slice(0, 12)) {
          if (out.length >= 3) break;
          const rest = his.filter(c => c !== x), fresh = Int8Array.from(cells);
          fresh[x] = EMPTY;
          const [wood, stone] = q === WOOD ? [rest, theirs] : [theirs, rest];
          add(wood.flatMap((c, i) => (i < stone.length ? [c, stone[i]] : [c])), fresh, q);
        }
      }
    }
    return out;
  }

  // A quick opinion of a position, with no search to speak of: how each likely move leaves things in the
  // judge's eyes. { value, moves: [[move, w]] (strongest first), first: the move that comes to mind }.
  async function glance(n, cells, p) {
    const S = n * n;
    if (!judge) {
      const s = await search(n, { cells, toMove: p, level: 'coach', study: true }, { looks: 250 });
      return { value: s.value, moves: s.moves.filter(m => m.n > s.visits * 0.02).map(m => [m.move, m.w]), first: s.best };
    }
    const hunches = new Float32Array(S), at = i => (p === WOOD ? i : (i % n) * n + Math.floor(i / n));   // as the judge sees the board
    const view = (from, q) => { const v = new Uint8Array(S); for (let i = 0; i < S; i++) if (from[i]) v[q === WOOD ? i : (i % n) * n + Math.floor(i / n)] = from[i] === q ? 1 : 2; return v; };
    const value = judge.run(n, view(cells, p), hunches), open = [];
    for (let i = 0; i < S; i++) if (cells[i] === EMPTY) open.push([i, hunches[at(i)]]);
    open.sort((a, b) => b[1] - a[1]);
    const after = Int8Array.from(cells), unused = new Float32Array(S);
    const moves = open.slice(0, 30).map(([i]) => { after[i] = p; const w = 1 - judge.run(n, view(after, 3 - p), unused); after[i] = EMPTY; return [i, w]; });
    return { value, moves: moves.sort((a, b) => b[1] - a[1]), first: open[0][0] };
  }

  // Places in a game worth a closer look: the board as full as the grade asks, the game still open, few moves
  // that would do, and the answer more than a reflex. The best come first, and those where it isn't the
  // first move that comes to mind before the rest.
  async function likely(g, [from, to], grade, fits, off) {
    const { n } = g, { F } = boardFor(n), G = GRADES[grade], plies = [], out = [];
    for (let k = from; k <= Math.min(to, g.moves.length - 1); k++) plies.push(k);
    for (const k of shuffle(plies).slice(0, judge && !judge.slow ? 16 : 4)) {
      if (off()) return [];
      await rest();
      const cells = g.cellsAt(k), p = k % 2 ? STONE : WOOD;
      if (F.finish(cells, p) || F.gaps(cells, 3 - p) >= 0) continue;
      const { value, moves, first } = await glance(n, cells, p), [[best, top]] = moves;
      if (value < 0.35 || top < 0.45 || top > 0.97) continue;
      const line = lineIn(moves.map(m => m[1]), G.near, fits, CLEAR * 0.8);
      if (!line || G.beyond.includes(explain(cells, n, p, best).kind)) continue;
      out.push([k, top - line + (best === first ? 0 : 1)]);
    }
    return out.sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, score]) => ({ moves: g.moves.slice(0, k).map(m => m.cell), unseen: score > 1 }));
  }

  // A move the look at a position did not take in, tried because the player made it: as hard a test as the
  // leading ones had, if it does well enough to be one of them.
  async function judgeMove(n, cells, p, move, look) {
    const m = await attempt(n, cells, p, move, NOW);
    if (look.left && m.reply >= 0) return { ...m, w: Math.min(m.w, LONGER) };      // the sure ones are all known
    return measure(m.w, look) === 'weak' || m.reply < 0 ? m : attempt(n, cells, p, move, NOW, SURER);
  }

  let turn = 0;
  // Make a puzzle: { n, grade, moves (cells, in the order they were built), toMove, find, toEnd, look, key }.
  // `known` are the keys of puzzles not to make again. Resolves to null if cancelled.
  async function make({ n, grade, known = [] }) {
    const mine = ++turn, off = () => mine !== turn, G = GRADES[grade], S = n * n, had = new Set(known), room = G.fits + (G.full && n >= 11 ? 1 : 0);
    const pieces = G.full && [Math.max(3, Math.round(G.full[0] * S)), Math.max(5, Math.round(G.full[1] * S))];
    for (let tries = 1; !off(); tries++) {
      const fits = room + Math.floor(tries / 25);     // hard to please at first; after a good many tries, less so
      const g = await play(n, G.to ? S : pieces[1] + 1, off);
      if (off()) return null;
      if (!g) continue;
      for (const { moves, unseen } of G.to ? wins(g, G, fits) : await likely(g, pieces, grade, fits, off)) {
        if (G.unseen && !unseen && tries < 5) continue;
        const cells = new Int8Array(S), p = moves.length % 2 ? STONE : WOOD;
        moves.forEach((c, i) => { cells[c] = i % 2 ? STONE : WOOD; });
        const key = puzzleKey(n, cells);
        if (off()) return null;
        if (had.has(key)) continue;
        const seen = await look(n, cells, p, grade, { most: fits });
        if (off()) return null;
        if (!seen || seen.value < 0.42 || G.beyond.includes(explain(cells, n, p, seen.best).kind)) continue;
        return { n, grade, moves, toMove: p, toEnd: !!G.to, find: G.to ? seen.left : between(G.find), look: seen, key, tries };
      }
    }
    return null;
  }

  return {
    make,
    cancel() { turn++; },
    look: (n, cells, p, grade, soon) => look(n, Int8Array.from(cells), p, grade, { rank: soon ? SOON : NOW }),
    attempt: (n, cells, p, move, look) => judgeMove(n, Int8Array.from(cells), p, move, look),
  };
}
