// Marks: what a player has beaten the computer at, unaided. One rank for each board size, the best
// only: 0 none, 1 the Apprentice, 2 the Journeyman, 3 the Master. A win counts when no coach, hint or
// take-back was used in that game. The four ranks travel as one short string, smallest board first
// ("0302": the Journeyman on 9×9 and the Master on 11×11). It is kept in this browser and shown to
// online opponents through the page's presence; it is purely for show, so nothing checks it.

export const SIZES = [7, 9, 11, 13];
export const LEVELS = ['apprentice', 'journeyman', 'master'];          // rank 1, 2, 3
export const RANK_NAME = ['', 'Apprentice', 'Journeyman', 'Master'];
const KEY = 'farbank.marks.v1';
const NONE = '0000';

// A mark from anywhere (this browser, another player's page): four ranks, or '' if it isn't one.
// '' also stands for "nothing earned yet".
export function readMark(v) {
  return typeof v === 'string' && /^[0-3]{4}$/.test(v) && v !== NONE ? v : '';
}

export const rankOf = (mark, n) => {
  const i = SIZES.indexOf(n), m = readMark(mark);
  return i < 0 || !m ? 0 : Number(m[i]);
};

// What a clean win against the computer at `level` on an n×n board does to a mark: the new mark, and
// whether it went up. A win below the best already held on that board changes nothing.
export function award(mark, n, level) {
  const i = SIZES.indexOf(n), r = LEVELS.indexOf(level) + 1;
  const m = readMark(mark) || NONE;
  if (i < 0 || r < 1 || Number(m[i]) >= r) return { mark: readMark(m), up: false };
  const next = m.slice(0, i) + r + m.slice(i + 1);
  return { mark: next, up: true, n, rank: r, was: Number(m[i]) };
}

// What the emblem shows of a mark, for a player's standing at a glance: `level`, the toughest computer
// beaten on any board (its whole form), and `size`, the largest board that one was beaten on (its gem),
// as a place in SIZES. A tougher computer always outranks a bigger board, so no win ever makes an
// emblem humbler; what it leaves out is in describe().
export function tierOf(mark) {
  const m = readMark(mark);
  if (!m) return null;
  const level = Math.max(...[...m].map(Number));
  return { level, size: m.lastIndexOf(String(level)) };
}

// The best win on each board, the proudest first (so the first is the one the emblem shows), for the
// words beside it.
export function describe(mark) {
  const m = readMark(mark);
  if (!m) return [];
  return SIZES.map((n, i) => ({ n, rank: Number(m[i]) })).filter(e => e.rank).sort((a, b) => b.rank - a.rank || b.n - a.n);
}

export const rankLine = ({ n, rank }) => `${RANK_NAME[rank]} beaten on ${n}×${n}`;

export function loadMark() {
  try { return readMark(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch { return ''; }
}
export function saveMark(mark) {
  try { localStorage.setItem(KEY, JSON.stringify(readMark(mark))); } catch { /* private mode: it lasts the visit */ }
}
