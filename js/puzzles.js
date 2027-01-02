// Puzzles: positions with a strongest move to find, made up on the spot and never the same twice.
// (For the two big boards there is a stock of them, made here too, but ahead of time: stock.js.)
//
// A puzzle comes out of a game two computers play against each other in a second or less. They play well
// enough to make sensible positions, and loosely enough to leave openings, and wherever one of them has
// left the other a chance there is a puzzle. Each is then judged move by move: every plausible move gets
// a search of its own, so it is known how strong each one is and what its answer would be.
//
// What makes one hard is how far ahead it has to be seen, and how few moves will do. The grades climb by that:
//   I, II       the last piece of a chain, played out link by link to the end (finish.js).
//   III to VIII a win that has to be seen from further and further back: two moves before nothing can stop it
//               at III, five and more at VIII. It is proved (ahead.js), and the position is made tight, a piece
//               at a time, until one move wins and every other one throws it away. From V on that move is one
//               a first look tends to miss.
//               At these stages one in a few turns on a ladder. Those are composed ahead of time (drills.js).
//   IX, X       next to nothing on the board, too early to prove anything: the strongest move, as judged by
//               the search, and again not the one that comes to mind.
//
// It is all plain work on numbers, so it runs in a worker (puzzle-worker.js) or, sliced, on the page.

import { createSearcher } from './ai.js';
import { createFinisher } from './finish.js';
import { createReader } from './ahead.js';
import { HexGame, WOOD, STONE, EMPTY } from './hex.js';
import { explain as reasonFor } from './reasons.js';
import { drillsFor, setUp, way as wayHome, keeps, WAYS } from './drills.js';

// name: how the menu calls it, as stages of a trail up the gorge: the higher you stand, the further you see.
// to: how many moves from the win. Or deep: how many moves before nothing can stop it. Or full: how much of
// the board is taken, and find: moves to find.
// fits: how many moves may count as right. near: how far short of the strongest one of them may fall, in
// chances of winning; or, on the way to a sure win, how many moves longer it may take.
// beyond: the answer must be more than this (kinds of reason, see reasons.js).
// hidden: how often, at most, a first look may hit on it (1: always).
// unseen: the answer should not be the first move that comes to mind.
const REFLEX = ['save', 'win', 'stop'], SMALL = [...REFLEX, 'join'];     // needing no thought, and hardly any
export const GRADES = [null,
  { name: 'Riverbank', to: [1, 2], fits: 5, near: 1, beyond: [] },
  { name: 'Stepping Stones', to: [2, 4], fits: 3, near: 1, beyond: REFLEX },
  { name: 'Footpath', deep: [2, 2], fits: 2, near: 1, beyond: SMALL, hidden: 1 },
  { name: 'Hillside', deep: [3, 3], fits: 2, near: 1, beyond: SMALL, hidden: 1 },
  { name: 'Switchback', deep: [3, 3], fits: 1, near: 0, beyond: SMALL, hidden: 0.5 },
  { name: 'Ledge', deep: [4, 4], fits: 1, near: 0, beyond: SMALL, hidden: 0.7 },
  { name: 'Ridge', deep: [4, 5], fits: 1, near: 0, beyond: SMALL, hidden: 0.3 },
  { name: 'Lookout', deep: [5, 8], fits: 1, near: 0, beyond: SMALL, hidden: 0.5 },
  { name: 'High Pass', full: [0.07, 0.15], find: [2, 3], fits: 2, near: 0.08, beyond: SMALL, hidden: 0.4 },
  { name: 'Summit', full: [0.04, 0.1], find: [3, 4], fits: 2, near: 0.07, beyond: SMALL, hidden: 0.4, unseen: true },
];
const SAME = 0.02;             // a move this close to the strongest is as strong
const CLEAR = 0.05;            // and in a puzzle those that count stand out from the rest by this much
const LONGER = 0.88;           // what a move is worth, at most, that may still win but isn't on the short way
const LOOK = 2400, AFTER = 800;   // positions looked at: before a move, and after each one tried,
const SURER = 2800, AGAIN = 3;    // and after the leading ones, a second time, where there is no proof to go by
const NOW = 2, SOON = 1;
const TRIED = 8;               // moves tried, in the order they caught the eye
// Composing one: how many changes are tried in all, and in a row to no avail. tight: how good the next best move
// may look; beaten: and how good it may turn out to be, once searched.
// crowded: how full the board may stay, if pieces can be spared, and how often that is tried, or with nobody waiting.
const STEPS = 200, STUCK = 50, TIGHT = 0.4, BEATEN = 0.62, CROWDED = 0.33, THIN = 50, THINNER = 400;
const READ = 1000, READ_ON = 20000;       // positions read ahead: to make one, and to play one
const DRILLS = 0.25;           // how many are about ladders, where there are any
const FIRST = 60, LOOKS = 8;              // a first look, without the judge, and how many are taken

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

const explain = (cells, n, p, x) => reasonFor(cells, n, p, x, { ladders: false });      // enough here, and quicker
const hash = text => { let h = 5381; for (let i = 0; i < text.length; i++) h = Math.imul(h, 33) ^ text.charCodeAt(i); return (h >>> 0).toString(36); };
export const puzzleKey = (n, cells) => n.toString(36) + hash(Array.from(cells).join(''));

const between = ([a, b], x = Math.random()) => a + Math.floor(x * (b - a + 1));
const shuffle = list => { for (let i = list.length - 1; i > 0; i--) { const j = between([0, i]); [list[i], list[j]] = [list[j], list[i]]; } return list; };
const now = () => performance.now();

// `slice` is how long to search before letting other things happen (ms).
export function createPuzzler({ judge = null, slice = 40 } = {}) {
  const boards = new Map();    // size → { S: searcher, F: finisher, R: reader }; one is kept, as they are large
  const boardFor = n => {
    if (!boards.has(n)) { boards.clear(); boards.set(n, { S: createSearcher(n), F: createFinisher(n), R: createReader(n) }); }
    return boards.get(n);
  };

  // One search at a time, the most pressing first: a player waiting (NOW), what they are likely to need next
  // (SOON), then the next puzzle.
  const queue = [];
  let busy = false;
  // Called now and then on the way through a long piece of work: once a slice is up, other things get their turn.
  let rested = 0;
  const breathe = async () => { if (now() - rested > slice) { await new Promise(r => setTimeout(r, 0)); rested = now(); } };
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
        const job = boardFor(q.n).S.start({ judge, ...q.setup });
        while (!job.done && job.iterations < q.looks) {
          job.run(q.watch || q.looks <= FIRST ? 0 : Math.min(slice, 12));        // 0: as few looks as it can
          if (q.watch && !job.done) q.watch(job.leader());
          await breathe();
        }
        q.resolve(q.setup.study ? (job.done ? job.result : job.stop().result) : job.result);
      } catch (err) { q.reject(err); }
      await breathe();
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

  // A position on the way to a win proved from further back. Every move that is proved to keep it, in no more
  // moves than the quickest, is as good as any; one that takes a move longer is strong, where the grade is
  // lenient. `left` is how many moves are to find: with the last one nothing can stop it, and there is no
  // reply. `rivals` are other moves to try, so as to know how they would be answered. `drill`: it is about a ladder.
  async function lookAhead(n, cells, p, grade, { rank = 0, rivals = null, drill = false } = {}) {
    const { F, R } = boardFor(n), { near } = GRADES[grade], home = F.finish(cells, p), moves = [];
    let best, left = 1;
    if (home) { best = home.move; for (const move of home.sure) moves.push({ move, w: 0.99, reply: -1 }); }
    else {
      const w = drill ? wayHome(R, cells, p) : R.wins(cells, p, GRADES[8].deep[1], READ_ON);
      if (!w) return null;
      best = w.move; left = w.depth;
      const eyes = hunches(n, cells, p), eyed = eyes ? eyes.open.slice(0, 14) : [];
      for (const move of new Set([best, ...R.likely(cells, p), ...eyed])) {
        const h = drill ? keeps(R, cells, p, move, left - 1 + near) : R.after(cells, p, move, left - 1 + near, move === best ? READ_ON : READ);
        if (h) moves.push({ move, w: h.depth < left ? 0.99 : 0.94, reply: resist(n, cells, p, move, h) });
        if (rank === 0) await breathe();
      }
      rivals ||= eyed.slice(0, 5);
    }
    let spare = 3;
    for (const move of rivals || []) {
      if (moves.some(m => m.move === move) || spare-- <= 0) continue;
      const m = await attempt(n, cells, p, move, rank);
      moves.push({ ...m, w: Math.min(m.w, LONGER) });
    }
    moves.sort((a, b) => b.w - a.w || (b.move === best) - (a.move === best));
    return { value: 0.99, best, line: 0.92, moves, left };
  }

  // How the other side holds out longest once p's `move` is made: an answer that leaves p the most moves to
  // find, and rather not one that p only has to fill in for.
  function resist(n, cells, p, move, { answers }) {
    const { R, F } = boardFor(n), after = Int8Array.from(cells), q = 3 - p;
    after[move] = p;
    if (F.gaps(after, p) >= 0) return answer(n, after, p, -1);
    const eyes = hunches(n, after, q), keen = x => (eyes ? eyes.keen[x] : 0) + Math.random();
    if (answers.length) {
      const worth = ([x, then, took]) => { after[x] = q; const easy = F.gaps(after, p) < 0 && SMALL.includes(explain(after, n, p, then).kind); after[x] = EMPTY; return took * 100 - (easy ? 60 : 0) + keen(x); };
      return answers.map(a => [worth(a), a[0]]).sort((a, b) => b[0] - a[0])[0][1];
    }
    // more than one way through: whichever it closes, there is another
    const on = new Set(R.threats(after, p).flatMap(t => R.cellsOf(t.on)));
    return [...on].map(x => [keen(x), x]).sort((a, b) => b[0] - a[0])[0][1];
  }

  // Look a position over for the player to move: { value, best, line, moves: [{ move, w, reply }] (strongest
  // first), left }. A move counts if it is worth `line` or more, and `left` is how many moves from the win
  // they are, if it can be proved. With `most`, gives up (null) if there is no clear line with at most that
  // many moves above it.
  async function look(n, cells, p, grade, { rank = 0, most = 0, drill = false } = {}) {
    if (GRADES[grade].deep) { const seen = await lookAhead(n, cells, p, grade, { rank, drill }); if (seen) return seen; }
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

  // What the judge would play: { value, open: the open cells, the likeliest first, keen: how much it fancies each }.
  const board = (n, from, q) => { const v = new Uint8Array(n * n); for (let i = 0; i < v.length; i++) if (from[i]) v[q === WOOD ? i : (i % n) * n + Math.floor(i / n)] = from[i] === q ? 1 : 2; return v; };   // as the judge sees it
  function hunches(n, cells, p) {
    if (!judge) return null;
    const S = n * n, out = new Float32Array(S), keen = new Float32Array(S), open = [], value = judge.run(n, board(n, cells, p), out);
    for (let i = 0; i < S; i++) if (cells[i] === EMPTY) { open.push(i); keen[i] = out[p === WOOD ? i : (i % n) * n + Math.floor(i / n)]; }
    return { value, keen, open: open.sort((a, b) => keen[b] - keen[a]) };
  }

  // How a position does as a win for p that has to be seen from `from` to `to` moves back: { best, depth, on (the
  // cells it leans on), off (by how many moves it misses that), small (the answer is a mere reflex), next (how
  // good the next best move looks), rival (which that is), eyed (the likely moves), seen }. Null if there is no
  // win to prove, or if it does no better than `bar`, another of these.
  function weigh(n, cells, p, [from, to], beyond, bar = null) {
    const { F, R } = boardFor(n);
    if (F.gaps(cells, 3 - p) >= 0 || F.gaps(cells, p) >= 0) return null;
    const w = R.wins(cells, p, Math.max(to, 4), READ);
    if (!w) return null;
    const off = Math.max(0, from - w.depth, w.depth - to), small = beyond.includes(explain(cells, n, p, w.move).kind) ? 1 : 0, on = R.cellsOf(w.on);
    if (bar && (off > bar.off || (off === bar.off && small > bar.small))) return null;
    const s = { best: w.move, depth: w.depth, on, off, small, next: 2, rival: on[between([0, on.length - 1])], eyed: [], seen: 1 };
    if (off || small) return s;
    // what else catches the eye, and how good that looks
    s.eyed = (hunches(n, cells, p)?.open || R.likely(cells, p)).slice(0, 14).filter(i => i !== w.move);
    s.next = 0; s.rival = s.eyed[0] ?? s.rival;
    const top = bar && !bar.off && !bar.small ? Math.max(bar.next, TIGHT) : 2, unused = new Float32Array(n * n);
    if (judge) for (const i of s.eyed) {
      cells[i] = p;
      const worth = 1 - judge.run(n, board(n, cells, 3 - p), unused);
      cells[i] = EMPTY;
      if (worth > s.next) { s.next = worth; s.rival = i; }
      if (s.next > top) return null;
    }
    return s;
  }

  // A game in a moment: each side plays what the judge fancies, loosely.
  function sketch(n) {
    const g = new HexGame({ n, swap: false });
    g.play(between([0, n * n - 1]));
    while (!g.over) {
      const { open, keen } = hunches(n, g.cells, g.toMove), top = open.slice(0, 8), odds = top.map(i => (keen[i] + 1e-6) ** 0.8);
      let x = Math.random() * odds.reduce((a, b) => a + b, 0), k = 0;
      while (k < top.length - 1 && (x -= odds[k]) > 0) k++;
      g.play(top[k]);
    }
    return g;
  }

  // A win that has to be seen from further back, composed: from about where the winner of a game got through, one
  // piece at a time is shifted, lifted or added, and the change kept if the win can still be proved and has come
  // closer to what the grade asks for: seen from as far back, no reflex, one move that wins and none that looks
  // nearly as good, and not what a first look hits on. { cells, p, best, eyed } or null. `flawed`: one composed
  // before in which `rival` turned out to be too good a move, to be mended.
  async function compose(g, G, off, flawed = null) {
    const { n } = g, { F } = boardFor(n), { deep, beyond, hidden, thin = THIN } = G, p = g.winner, lead = p === WOOD ? 0 : -1, pick = list => list[between([0, list.length - 1])];
    const around = (a, b) => { const r = Math.floor(a / n) - Math.floor(b / n), c = a % n - b % n; return Math.max(Math.abs(r), Math.abs(c), Math.abs(r + c)); };
    const count = cells => { const mine = [], theirs = [], open = []; cells.forEach((c, i) => (c === p ? mine : c ? theirs : open).push(i)); return { mine, theirs, open }; };
    const take = (cells, list) => { cells[list.splice(between([0, list.length - 1]), 1)[0]] = EMPTY; };
    let through = 4, cells = null, s = null;
    while (through < g.moves.length && F.gaps(g.cellsAt(through), p) < 0) through++;
    if (flawed) for (let k = 0; k < 12 && !s; k++) {
      const c = Int8Array.from(flawed.cells), { mine, theirs, open } = count(c), spot = pick(open.filter(i => i !== flawed.best && around(i, flawed.rival) <= (k < 4 ? 0 : 2)));
      if (Math.random() < 0.5) take(c, theirs); else c[pick(open.filter(i => i !== spot && i !== flawed.best && around(i, flawed.best) > 2))] = p;
      c[spot] = 3 - p;
      s = weigh(n, c, p, deep, beyond);
      if (s) cells = c;
      await breathe();
      if (off()) return null;
    }
    else for (let k = 0; k < 6; k++) {
      const c = Int8Array.from(g.cellsAt(Math.max(4, through - between([1, 4])))), { mine, theirs } = count(c);
      while (mine.length - theirs.length < lead) take(c, theirs);
      while (mine.length - theirs.length > lead) take(c, mine);
      const t = weigh(n, c, p, deep, beyond);
      if (t && (!s || t.off < s.off || (t.off === s.off && t.next < s.next))) { cells = c; s = t; }
      await breathe();
      if (off()) return null;
    }
    if (!s) return null;
    const there = (t = s) => !t.off && !t.small && t.next <= TIGHT && t.seen <= hidden;
    for (let k = 0, stuck = 0; k < STEPS && stuck < STUCK && !there(); k++, stuck++) {
      const c = Int8Array.from(cells), { mine, theirs, open } = count(c), way = Math.random(), lean = s.on.filter(i => c[i] === EMPTY && i !== s.best);
      const by = s.small && theirs.filter(i => around(i, s.best) <= 2);
      if (by && by.length && way < 0.6) { c[pick(by)] = EMPTY; c[pick(open)] = 3 - p; }     // a mere reflex: what calls for it goes elsewhere
      else if (way < 0.5) {       // one of theirs to where it hurts
        const to = way < 0.2 ? s.rival : way < 0.4 && lean.length ? pick(lean) : pick(open);
        if (c[to] !== EMPTY) continue;
        take(c, theirs); c[to] = 3 - p;
      } else if (way < 0.75) { take(c, mine); c[s.depth > deep[1] && lean.length ? pick(lean) : pick(open)] = p; }
      else if (way < 0.9) { take(c, mine); take(c, theirs); }
      else { const a = pick(open), b = pick(open); if (a === b) continue; c[a] = p; c[b] = 3 - p; }
      const t = weigh(n, c, p, deep, beyond, s);
      await breathe();
      if (off()) return null;
      if (!t) continue;
      const nearer = t.off < s.off || (t.off === s.off && t.small < s.small);
      let keep = nearer || t.off > 0 || t.small > 0 || t.next < s.next;
      if (!t.off && !t.small && t.next <= TIGHT && hidden < 1) {
        t.seen = await obvious(n, c, p, [t.best]);
        keep = t.seen <= s.seen;
        if (t.seen < s.seen) stuck = 0;
      }
      if (!keep) continue;
      if (nearer || t.next < s.next - 0.03) stuck = 0;
      cells = c; s = t;
    }
    if (!there()) return null;
    // then whatever it can do without comes off, down to a board that can be taken in
    for (let k = 0; k < thin && cells.reduce((sum, c) => sum + (c !== EMPTY), 0) > CROWDED * n * n; k++) {
      const c = Int8Array.from(cells), { mine, theirs } = count(c);
      take(c, mine); take(c, theirs);
      const t = weigh(n, c, p, deep, beyond, s);
      await breathe();
      if (off()) return null;
      if (t && hidden < 1) t.seen = await obvious(n, c, p, [t.best]);
      if (t && there(t)) { cells = c; s = t; }
    }
    return { cells, p, best: s.best, eyed: s.eyed };
  }

  // The pieces on a board as a game would have put them there, the ones it did in its order.
  function inOrder(g, cells) {
    const rank = new Map(g.moves.map((m, i) => [m.cell, i])), list = q => Array.from(cells, (c, i) => i).filter(i => cells[i] === q).sort((a, b) => (rank.get(a) ?? 999) - (rank.get(b) ?? 999)), stone = list(STONE);
    return list(WOOD).flatMap((c, i) => (i < stone.length ? [c, stone[i]] : [c]));
  }

  // How often a first look, short and without the judge's trained eye, hits on one of `right`.
  async function obvious(n, cells, p, right) {
    let hits = 0;
    for (let k = 0; k < LOOKS; k++) if (right.includes((await search(n, { cells, toMove: p, level: 'coach', study: true, prove: false, judge: null }, { looks: FIRST })).best)) hits++;
    return hits / LOOKS;
  }

  // A quick opinion of a position, with no search to speak of: how each likely move leaves things in the
  // judge's eyes. { value, moves: [[move, w]] (strongest first), first: the move that comes to mind }.
  async function glance(n, cells, p) {
    const S = n * n;
    if (!judge) {
      const s = await search(n, { cells, toMove: p, level: 'coach', study: true }, { looks: 250 });
      return { value: s.value, moves: s.moves.filter(m => m.n > s.visits * 0.02).map(m => [m.move, m.w]), first: s.best };
    }
    const { value, open } = hunches(n, cells, p), after = Int8Array.from(cells), unused = new Float32Array(S);
    const moves = open.slice(0, 30).map(i => { after[i] = p; const w = 1 - judge.run(n, board(n, after, 3 - p), unused); after[i] = EMPTY; return [i, w]; });
    return { value, moves: moves.sort((a, b) => b[1] - a[1]), first: open[0] };
  }

  // Places in a game worth a closer look: the board as full as the grade asks, the game still open, few moves
  // that would do, and the answer more than a reflex. The best come first, and those where it isn't the
  // first move that comes to mind before the rest.
  async function likely(g, [from, to], grade, fits, off) {
    const { n } = g, { F } = boardFor(n), G = GRADES[grade], plies = [], out = [];
    for (let k = from; k <= Math.min(to, g.moves.length - 1); k++) plies.push(k);
    for (const k of shuffle(plies).slice(0, judge && !judge.slow ? 16 : 4)) {
      if (off()) return [];
      await breathe();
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
  async function judgeMove(n, cells, p, move, look, grade, drill = false) {
    if (look.left && GRADES[grade]?.deep) {          // on the way to a win proved from further back: does this keep it?
      const { near } = GRADES[grade], { R } = boardFor(n), h = drill ? keeps(R, cells, p, move, look.left - 1 + near) : R.after(cells, p, move, look.left - 1 + near, READ_ON);
      if (h) return { move, w: h.depth < look.left ? 0.99 : 0.94, reply: resist(n, cells, p, move, h) };
    }
    const m = await attempt(n, cells, p, move, NOW);
    if (look.left && m.reply >= 0) return { ...m, w: Math.min(m.w, LONGER) };      // the sure ones are all known
    return measure(m.w, look) === 'weak' || m.reply < 0 ? m : attempt(n, cells, p, move, NOW, SURER);
  }

  // A ladder set up (drills.js) as a puzzle, or null if it won't do. Turned another way, one may be over sooner than
  // its stage asks: that one won't.
  async function drilled(n, grade, { cells, moves, toMove }, key = puzzleKey(n, cells)) {
    const seen = await lookAhead(n, cells, toMove, grade, { drill: true });
    return seen && seen.left >= (GRADES[grade].deep || [2])[0] && seen.moves.filter(m => measure(m.w, seen) !== 'weak').length === 1 ? { n, grade, moves, toMove, toEnd: true, find: seen.left, look: seen, key, drill: true } : null;
  }

  // A puzzle about a ladder, or null: one not yet known, and rather one that isn't known turned about either.
  async function drill(n, grade, had, off) {
    const fresh = shuffle(drillsFor(n, grade)).map(text => {
      const all = shuffle(Array.from({ length: WAYS }, (_, way) => setUp(n, text, way))).map(q => ({ ...q, key: puzzleKey(n, q.cells) }));
      return all.filter(q => !had.has(q.key));
    }).sort((a, b) => b.length - a.length);
    for (const [q] of fresh) {
      if (!q) continue;
      const made = await drilled(n, grade, q, q.key);
      if (off()) return null;
      if (made) return made;
    }
    return null;
  }

  // How hard a position is, for those who compose them: { best, left, rights (moves that win), others ([[move,
  // how good it looks]], the best first), seen (how often a first look hits on it) }, or null if it can't be proved.
  async function gauge(n, cells, p) {
    const seen = await lookAhead(n, cells, p, 8, { drill: true });
    if (!seen) return null;
    const rights = seen.moves.filter(m => measure(m.w, seen) !== 'weak').map(m => m.move);
    return { best: seen.best, left: seen.left, rights, others: seen.moves.filter(m => !rights.includes(m.move)).map(m => [m.move, m.w]), seen: await obvious(n, cells, p, [seen.best]) };
  }

  let turn = 0;
  // Make a puzzle: { n, grade, moves (cells, in the order they were built), toMove, find, toEnd, look, key }.
  // `known` are the keys of puzzles not to make again. `patient`: nobody is waiting (tools/positions), so it
  // never settles for less than the grade asks. Resolves to null if cancelled.
  async function make({ n, grade, known = [], patient = false }) {
    const mine = ++turn, off = () => mine !== turn, G = GRADES[grade], S = n * n, had = new Set(known), room = G.fits + (G.full && n >= 11 ? 1 : 0);
    if (!patient && Math.random() < DRILLS) { const q = await drill(n, grade, had, off).catch(() => null); if (q || off()) return q; }
    const pieces = G.full && [Math.max(3, Math.round(G.full[0] * S)), Math.max(5, Math.round(G.full[1] * S))];
    for (let tries = 1; !off(); tries++) {
      const tired = patient ? 0 : tries;
      const fits = room + Math.floor(tired / 25);     // hard to please at first; after a good many tries, less so
      const g = G.deep && judge ? sketch(n) : await play(n, pieces ? pieces[1] + 1 : S, off);
      if (off()) return null;
      if (!g) continue;
      if (G.deep) {
        // five moves deep takes too long to make on the big boards: there it is four, but better hidden. And after
        // many a try, what is to be had: that on any board, or a little less hidden.
        const loose = Math.floor(tired / 50), less = !patient && G.deep[0] > 4 && (loose > 0 || n > 9), deep = less ? [4, G.deep[1]] : G.deep, hidden = Math.min(1, less ? 0.15 + 0.15 * loose : G.hidden + 0.15 * loose);
        // the search has the last word on whether the other moves really are no good: one that is gets mended
        const { R } = boardFor(n);
        let c = null, rivals = null;
        for (let mends = 0; !rivals && mends < 5; mends++) {
          c = await compose(g, { ...G, deep, hidden, thin: patient ? THINNER : THIN }, off, c);
          if (off()) return null;
          if (!c) break;
          rivals = [];
          for (const move of c.eyed.slice(0, TRIED - 1)) {
            const m = await attempt(n, c.cells, c.p, move, 0);
            if (off()) return null;
            if (m.w > BEATEN && !R.after(c.cells, c.p, move, deep[1] - 1, READ)) { c.rival = move; rivals = null; break; }
            rivals.push(m);
          }
        }
        if (!rivals) continue;
        const { cells, p, best, eyed } = c, key = puzzleKey(n, cells);
        if (had.has(key) || (hidden < 1 && await obvious(n, cells, p, [best]) > hidden + 0.1)) continue;       // looked at afresh: it may have been luck
        const seen = await lookAhead(n, cells, p, grade, { rivals: [] });
        if (off()) return null;
        if (!seen || seen.left < deep[0] || seen.left > deep[1] || !seen.moves.length || seen.moves.length > fits || G.beyond.includes(explain(cells, n, p, seen.best).kind)) continue;
        // where one move is to win, no other may, not even a move or two later
        if (G.fits === 1 && [...new Set([...eyed, ...R.likely(cells, p)])].some(move => move !== seen.best && R.after(cells, p, move, seen.left + 1, 4 * READ))) continue;
        for (const m of rivals) if (!seen.moves.some(x => x.move === m.move)) seen.moves.push(m);
        return { n, grade, moves: inOrder(g, cells), toMove: p, toEnd: true, find: seen.left, look: seen, key, tries };
      }
      for (const { moves, unseen } of G.to ? wins(g, G, fits) : await likely(g, pieces, grade, fits, off)) {
        if (G.unseen && !unseen && tired < 5) continue;
        const cells = new Int8Array(S), p = moves.length % 2 ? STONE : WOOD;
        moves.forEach((c, i) => { cells[c] = i % 2 ? STONE : WOOD; });
        const key = puzzleKey(n, cells);
        if (off()) return null;
        if (had.has(key)) continue;
        const seen = await look(n, cells, p, grade, { most: fits });
        if (off()) return null;
        if (!seen || seen.value < 0.42 || G.beyond.includes(explain(cells, n, p, seen.best).kind)) continue;
        if (G.hidden && await obvious(n, cells, p, seen.moves.filter(m => measure(m.w, seen) !== 'weak').map(m => m.move)) > G.hidden + 0.1 * Math.floor(tired / 8)) continue;
        return { n, grade, moves, toMove: p, toEnd: !!G.to, find: G.to ? seen.left : between(G.find), look: seen, key, tries };
      }
    }
    return null;
  }

  return {
    make, drilled,
    cancel() { turn++; },
    look: (n, cells, p, grade, soon, drill) => look(n, Int8Array.from(cells), p, grade, { rank: soon ? SOON : NOW, drill }),
    attempt: (n, cells, p, move, look, grade, drill) => judgeMove(n, Int8Array.from(cells), p, move, look, grade, drill),
    gauge: (n, cells, p) => gauge(n, Int8Array.from(cells), p),
  };
}
