// Positions for Training made ahead of time (tools/positions), for the two big boards: there one can take a minute to
// make, and a phone longer still, and the steepest stages have to settle for less than they ask when somebody is
// waiting. These were made with nobody waiting, and looked at harder. setter.js hands them out, each one once,
// and once more turned half round; when they are used up the game makes its own again.
//
// Each is written as a string of numbers, two characters each: how good the position is, where the line falls,
// how many moves were looked at and how far it is from the win, then those moves, each with its answer and what it
// is worth, then the pieces in the order they were built.

import { puzzleKey, GRADES } from './puzzles.js';

const LADDERS = 0.25;          // how many are about ladders, where there are any: as many as in those the game makes
const NONE = 1295, PARTS = 1000;
const put = x => { if (!(Number.isInteger(x) && x >= 0 && x <= NONE)) throw new Error(`${x} can't be written`); return x.toString(36).padStart(2, '0'); };
const share = w => put(Math.round(w * PARTS));

export function write({ look, moves }) {
  return [share(look.value), share(look.line), put(look.moves.length), put(look.left),
    ...look.moves.flatMap(m => [put(m.move), put(m.reply < 0 ? NONE : m.reply), share(m.w)]), ...moves.map(put)].join('');
}

// A puzzle as puzzles.js makes them. `turned`: with the board turned half round.
export function read(n, grade, text, { turned = false, drill = false } = {}) {
  const all = text.match(/../g).map(x => parseInt(x, 36)), to = c => (c === NONE ? -1 : turned ? n * n - 1 - c : c), [value, line, count, left] = all;
  const pieces = all.slice(4 + 3 * count).map(to), cells = new Int8Array(n * n), { find = [0, 0] } = GRADES[grade];
  pieces.forEach((c, i) => { cells[c] = 1 + i % 2; });
  const moves = Array.from({ length: count }, (_, i) => { const [move, reply, w] = all.slice(4 + 3 * i); return { move: to(move), w: w / PARTS, reply: to(reply) }; });
  return {
    n, grade, moves: pieces, toMove: 1 + pieces.length % 2, toEnd: left > 0, find: left || find[0] + Math.floor(Math.random() * (find[1] - find[0] + 1)),
    look: { value: value / PARTS, best: moves[0].move, line: line / PARTS, moves, left }, key: puzzleKey(n, cells), ...(drill ? { drill } : {}),
  };
}

// The stock itself is a file of its own, fetched when it is first wanted.
let stock = null;
const fetchStock = () => (stock ||= import('./stock-set.js' + new URL(import.meta.url).search).then(m => m.STOCK, () => { stock = null; return {}; }));

const any = list => list[Math.floor(Math.random() * list.length)];
// One whose key isn't in `known`, or null if there is none: first those that haven't come up either way round.
export async function pick(n, grade, known, from = null) {
  const kept = (from || await fetchStock())[n]?.[grade];
  if (!kept) return null;
  const had = new Set(known), fresh = kept.map((texts, drill) => {
    const pairs = texts.split(' ').filter(Boolean).map(text => [false, true].map(turned => read(n, grade, text, { turned, drill: !!drill })).filter(q => !had.has(q.key)));
    const whole = pairs.filter(p => p.length === 2);
    return whole.length ? whole : pairs.filter(p => p.length);
  });
  const [plain, ladders = []] = fresh, list = ladders.length && (!plain.length || Math.random() < LADDERS) ? ladders : plain;
  return list.length ? any(any(list)) : null;
}
