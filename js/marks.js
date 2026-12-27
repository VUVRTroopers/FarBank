// Marks: what a player has beaten the computer at, unaided. One rank for each board size, the best
// only: the computer's level from 1 to 10 (see levels.js), or 0 for none. A win counts when no coach,
// hint or take-back was used in that game. The four ranks travel as one short string, smallest board
// first, with A for ten ("0A05": the Master on 9×9 and Journeyman II on 13×13). It is kept in this
// browser and shown to online opponents through the page's presence; it is purely for show, so nothing
// checks it.

import { TOP, FROM_FOUR, levelName, tradeOf } from './levels.js';

export const SIZES = [7, 9, 11, 13];
const KEY = 'farbank.marks.v3', KEY_OF_FOUR = 'farbank.marks.v2', KEY_OF_THREE = 'farbank.marks.v1';
const NONE = '0000', RANKS = '0123456789A';

// A mark from anywhere (this browser, another player's page): four ranks, or '' if it isn't one.
// '' also stands for "nothing earned yet".
export function readMark(v) {
  return typeof v === 'string' && /^[0-9A]{4}$/.test(v) && v !== NONE ? v : '';
}
const ranks = mark => [...(readMark(mark) || NONE)].map(ch => RANKS.indexOf(ch));

// Marks from when there were four levels (1 to 4), and from before that three (3 was the Master), as
// they read now. fromFour's other way round is for a page that still has the four.
export const fromFour = v => (typeof v === 'string' && /^[0-4]{4}$/.test(v) ? readMark([...v].map(ch => RANKS[FROM_FOUR[ch]]).join('')) : '');
export const fromThree = v => (typeof v === 'string' && /^[0-3]{4}$/.test(v) ? fromFour(v.replace(/3/g, '4')) : '');
export const toFour = mark => ranks(mark).map(r => (r ? tradeOf(r) : 0)).join('');

// The mark in another player's presence: `cl`, or `cr` or `mk` if their page is from an earlier time.
export const markOf = presence => (presence ? readMark(presence.cl) || fromFour(presence.cr) || fromThree(presence.mk) : '');

export const rankOf = (mark, n) => ranks(mark)[SIZES.indexOf(n)] || 0;

// What a clean win against the computer at `level` on an n×n board does to a mark: the new mark, and
// whether it went up. A win below the best already held on that board changes nothing.
export function award(mark, n, level) {
  const i = SIZES.indexOf(n), had = readMark(mark), was = rankOf(had, n);
  if (i < 0 || !Number.isInteger(level) || level < 1 || level > TOP || was >= level) return { mark: had, up: false };
  const m = had || NONE;
  return { mark: m.slice(0, i) + RANKS[level] + m.slice(i + 1), up: true, n, rank: level, was };
}

// What the emblem shows of a mark, for a player's standing at a glance: `level`, the toughest computer
// beaten on any board (its form and how many gems it has), and `size`, the largest board that one was
// beaten on (the gems' colour), as a place in SIZES. A tougher computer always outranks a bigger board,
// so no win ever makes an emblem humbler; what it leaves out is in describe().
export function tierOf(mark) {
  if (!readMark(mark)) return null;
  const all = ranks(mark), level = Math.max(...all);
  return { level, size: all.lastIndexOf(level) };
}

// The best win on each board, the proudest first (so the first is the one the emblem shows), for the
// words beside it.
export const describe = mark => ranks(mark).map((rank, i) => ({ n: SIZES[i], rank })).filter(e => e.rank).sort((a, b) => b.rank - a.rank || b.n - a.n);

export const rankLine = ({ n, rank }) => `${levelName(rank)} beaten on ${n}×${n}`;

// The crest a computer wears: the one a clean win against it, on this board, puts on your list.
export const markFor = (n, level) => award('', n, level).mark;
// Where a player's mark stands to that win: 'beaten' for this very level on this board, 'past' for a
// tougher one there, '' for neither yet.
export const standing = (mark, n, level) => { const r = rankOf(mark, n); return r > level ? 'past' : r === level ? 'beaten' : ''; };

export function loadMark() {
  try {
    const read = key => JSON.parse(localStorage.getItem(key) || 'null');
    for (const [key, as] of [[KEY, readMark], [KEY_OF_FOUR, fromFour], [KEY_OF_THREE, fromThree]]) if (localStorage.getItem(key) !== null) return as(read(key));
  } catch { /* private mode, or not ours */ }
  return '';
}
export function saveMark(mark) {
  try { localStorage.setItem(KEY, JSON.stringify(readMark(mark))); } catch { /* private mode: it lasts the visit */ }
}
