// Ladder puzzles for Training, composed ahead of time (tools/ladders): the ones made up on the spot
// (puzzles.js) hardly ever turn on a ladder, and one that does takes too long to find while somebody waits.
//
// Each is kept once, for the Woodsman, and comes up in four ways: as it is, with the board turned half round,
// and both again with the sides changed over. It is written as its pieces, two characters a cell, a deck and a
// tower in turn, and one more tower, which only stands there when the sides are changed over: it is a deck then,
// and the Woodsman, who builds first, has to have one more.

import { LADDERS } from './ladder-set.js';
import { WOOD, STONE } from './hex.js';

export const WAYS = 4;
export const drillsFor = (n, grade) => (LADDERS[n] && LADDERS[n][grade] || '').split(' ').filter(Boolean);

const shuffle = list => { for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } return list; };

// One of them set up one of the four ways: { cells, moves (in an order they could have been built), toMove }.
export function setUp(n, text, turn = 0) {
  const all = text.match(/../g).map(c => parseInt(c, 36)), spare = all.pop(), over = turn >= 2, S = n * n;
  const to = c => { const t = turn % 2 ? S - 1 - c : c; return over ? (t % n) * n + Math.floor(t / n) : t; };
  const decks = all.filter((_, i) => i % 2 === 0), towers = all.filter((_, i) => i % 2);
  if (over) towers.push(spare);
  const [wood, stone] = (over ? [towers, decks] : [decks, towers]).map(list => shuffle(list.map(to)));
  const cells = new Int8Array(S);
  wood.forEach(c => { cells[c] = WOOD; }); stone.forEach(c => { cells[c] = STONE; });
  return { cells, moves: wood.flatMap((c, i) => (i < stone.length ? [c, stone[i]] : [c])), toMove: over ? STONE : WOOD };
}

// Reading them, with a reader from ahead.js. On a ladder every step is one more move ahead: with the chain behind it
// taken as whole there is little to look at, however far it runs. Without, now and then, a shorter way shows.
const DEEP = 8, READ = 1000;
// p's way home: { move, depth, on }, or null
export function way(R, cells, p) {
  const t = R.tied.wins(cells, p, DEEP, 5 * READ);
  return R.wins(cells, p, t ? t.depth - 1 : DEEP, t ? READ : 20 * READ) || t;
}
// is it won after p's `move`, within `depth` more? { depth, answers }, or null
export const keeps = (R, cells, p, move, depth) => R.after(cells, p, move, depth, READ) || R.tied.after(cells, p, move, depth, 5 * READ);
