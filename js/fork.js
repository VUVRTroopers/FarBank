// Playing on from a move of a finished game, against the computer: a try. The real game is put aside
// just as it was, and is always there to go back to, however many tries leave it from wherever.
//
//   { from, real }    the moves the try began with, and the real game: { game, used, seats, started,
//                     ended, aided, log, turns }, which main.js puts back on the board

import { HexGame, WOOD, STONE } from './hex.js';
import { TOP, levelName } from './levels.js';

// The game as it stood after its first k moves, ready to be played on; null if it was won by then.
export function gameAt(g, k) {
  const next = new HexGame({ n: g.n, swap: g.swapRule });
  for (const m of g.moves.slice(0, k)) if (!(m.kind === 'swap' ? next.swap() : next.play(m.cell))) return null;
  return next.over ? null : next;
}

// How many moves two games have in common before they part.
export function together(a, b) {
  const same = (x, y) => x.kind === y.kind && (x.kind === 'swap' || x.cell === y.cell);
  let k = 0;
  while (k < a.moves.length && k < b.moves.length && same(a.moves[k], b.moves[k])) k++;
  return k;
}

// Where in the real game a try goes back to: the position it was left from. A try can also begin from a
// later move of another try, which the real game never reached: then it is where the two part.
export const wayBack = (fork, g) => Math.min(fork.from, together(fork.real.game, g));

// The computer in a saved game that was played against one, as { side, level }, by the name its record
// gives it (recordNames in main.js); null if there was none, or two.
export const computerName = level => `Computer, ${levelName(level)}`;
export function computerIn(names) {
  const at = p => { for (let l = 1; l <= TOP; l++) if (names && names[p] === computerName(l)) return l; return 0; };
  const w = at(WOOD), s = at(STONE);
  return !w === !s ? null : w ? { side: WOOD, level: w } : { side: STONE, level: s };
}

// A try as it is kept with the game in progress, and read again. What the coach made of the real game
// isn't kept: it goes over it afresh when asked.
export function packFork(fork) {
  if (!fork) return null;
  const { game, used, seats, started, ended } = fork.real;
  return { from: fork.from, real: { game: game.toJSON(), used: { ...used }, seats: { ...seats }, started, ended } };
}
const SEATS = ['human', 'cpu', 'remote'], MODES = ['cpu', 'local', 'watch', 'record'];
export function unpackFork(data, g) {
  const r = data && data.real, game = r && HexGame.fromJSON(r.game);
  if (!game || game.n !== g.n || !Number.isInteger(data.from) || data.from < 0 || data.from > g.moves.length) return null;
  if (!r.used || !MODES.includes(r.used.mode) || !r.seats || ![WOOD, STONE].every(p => SEATS.includes(r.seats[p]))) return null;
  const name = (names, p) => (names && typeof names[p] === 'string' ? names[p] : '');
  const both = names => ({ [WOOD]: name(names, WOOD), [STONE]: name(names, STONE) });
  const used = r.used.mode === 'record' ? { ...r.used, names: both(r.used.names), ...(r.used.shown && { shown: both(r.used.shown) }) } : r.used;
  const time = v => (Number.isFinite(v) ? v : 0);
  return { from: data.from, real: { game, used, seats: { [WOOD]: r.seats[WOOD], [STONE]: r.seats[STONE] }, started: time(r.started), ended: time(r.ended), aided: new Set(), log: [], turns: null } };
}
