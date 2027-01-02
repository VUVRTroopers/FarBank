// A player's progress as a link, to take from one device to another:
//
//   https://…/FarBank/#progress=1kLm90…
//
// It carries the crests, the stages of the trail, the sights, which photos there are and the totals, each with its
// date, packed small: a couple of hundred letters, so that it can also be shown as a square to scan (qr.js). The
// games themselves and the photos' pictures don't fit; those go in the file (notebook.js). What follows a # stays in the browser: no web server is told
// it, and nothing is kept online. The link is the copy.
//
// Taking one in only ever adds: the better of each crest, the earlier of each date, and every device's own
// count of games once (`together` in notebook.js).

import { SIZES, readMark, rankOf } from './marks.js';
import { GRADES } from './puzzles.js';
import { sha256 } from './invite.js';
import { blank, readBook, tallies, together, bothMarks, isId, PHOTO_IDS } from './notebook.js';

const VERSION = 1;
// The sights by number. New ones go at the end; none is ever moved or taken out, or older links would tell of
// the wrong animals.
export const SIGHT_IDS = ['deer', 'fawn', 'rabbit', 'rabbit-pair', 'fox', 'squirrel', 'squirrel-chase', 'squirrel-lamp', 'squirrel-scold', 'marmot', 'marmot-bask',
  'heron', 'ducks', 'ducklings', 'frog', 'vole', 'otter', 'owl', 'owl-flushed', 'woodpecker', 'magpie', 'chicks', 'salmon-run', 'white-stag', 'daisies',
  'dandelion', 'dandelion-blown', 'foxfire', 'lichen', 'stonecrop', 'houseleek', 'sapling', 'snail', 'rainbow', 'moonbow'];
const SUMS = ['games', 'won', 'lost', 'moves', 'min', 'solved'];
const MOST = 2 ** 31;

// ---- days ------------------------------------------------------------------------------------------
// A date travels as the day on the player's own calendar, counted from 1 December 2026 (1 is that day, 0 none).
const DAY = 86400000, FROM = Date.UTC(2026, 11, 1) / DAY;
const toDay = t => { if (!t) return 0; const d = new Date(t); return Math.max(1, Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY - FROM + 1); };
const fromDay = d => (d ? new Date(2026, 11, d, 12).getTime() : 0);

// ---- letters ---------------------------------------------------------------------------------------
// Only letters and digits: nothing a messaging app might take for markup, or for the end of the link. The bytes
// are one long number, and the letters are its digits (the first byte is never 0).
const LETTERS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz', BASE = 62n;
function toLetters(bytes) {
  let v = bytes.reduce((x, b) => x << 8n | BigInt(b), 0n), s = '';
  for (; v; v /= BASE) s = LETTERS[Number(v % BASE)] + s;
  return s;
}
function fromLetters(s) {
  let v = 0n;
  const out = [];
  for (const ch of s) { const k = LETTERS.indexOf(ch); if (k < 0) return null; v = v * BASE + BigInt(k); }
  for (; v; v >>= 8n) out.unshift(Number(v & 255n));
  return out;
}
// A notebook's id is four of them: three bytes.
const idBytes = id => { const v = [...id].reduce((x, ch) => x * 62 + LETTERS.indexOf(ch), 0); return [v >> 16, v >> 8, v]; };
const idFrom = (a, b, c) => { let v = a << 16 | b << 8 | c, s = ''; for (let i = 0; i < 4; i++) { s = LETTERS[v % 62] + s; v = Math.floor(v / 62); } return s; };
const seal = bytes => { const h = sha256(`farbank progress ${bytes.join()}`); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16)]; };

// ---- packing ---------------------------------------------------------------------------------------

export function pack({ book, mark = '', sights = {} }) {
  const out = [VERSION], byte = b => out.push(b & 255);
  const num = v => { let x = Math.min(MOST, Math.max(0, Math.floor(v || 0))); while (x > 127) { byte(x % 128 | 128); x = Math.floor(x / 128); } byte(x); };      // seven bits at a time
  const flags = list => { for (let i = 0; i < list.length; i += 8) byte(list.slice(i, i + 8).reduce((b, on, k) => b | (on ? 1 << k : 0), 0)); };
  const mk = readMark(mark), ranks = SIZES.map(n => rankOf(mk, n));
  byte(ranks[0] << 4 | ranks[1]); byte(ranks[2] << 4 | ranks[3]);
  SIZES.forEach((n, i) => { if (ranks[i]) num(book.best[n]?.rank === ranks[i] ? toDay(book.best[n].t) : 0); });
  num(toDay(book.since));
  // the stages, up to the last one cleared: on which boards, and each with its day and how often
  const last = Math.max(0, ...Object.keys(book.stages).map(Number));
  byte(last);
  const at = Array.from({ length: last }, (_, i) => book.stages[i + 1]);
  flags(at.flatMap(e => SIZES.map(n => !!e?.by[n])));
  for (const e of at) if (e) { num(toDay(e.t)); for (const n of SIZES) if (e.by[n]) num(e.by[n]); }
  // the sights: which of them, and each with its day and how often
  const had = SIGHT_IDS.map(id => !!(book.seen[id] || sights[id])), many = had.lastIndexOf(true) + 1;
  byte(many);
  flags(had.slice(0, many));
  SIGHT_IDS.forEach((id, i) => { if (had[i]) { num(toDay(book.seen[id])); num(sights[id]); } });
  // what each device has counted
  const all = Object.entries(tallies(book)).filter(([, e]) => Object.values(e).some(Boolean)).slice(0, 25);
  byte(all.length);
  for (const [id, e] of all) { idBytes(id).forEach(byte); for (const k of SUMS) num(k === 'min' ? e.ms / 60000 : e[k]); }
  // the photos: which of them, and the day of each. Last, and only if there are any: a FarBank from before there
  // were photos reads the rest and leaves this be
  const shot = PHOTO_IDS.map(id => !!book.photos[id]), upTo = shot.lastIndexOf(true) + 1;
  if (upTo) { byte(upTo); flags(shot.slice(0, upTo)); for (const id of PHOTO_IDS) if (book.photos[id]) num(toDay(book.photos[id])); }
  return toLetters([...out, ...seal(out)]);
}

// What such a link carries, as fromFile in notebook.js gives it: { book, mark, sights }, or null if it isn't
// one, or isn't whole.
export function unpack(s) {
  if (typeof s !== 'string' || s.length < 8 || s.length > 4000) return null;
  const bytes = fromLetters(s);
  if (!bytes || bytes[0] !== VERSION || String(seal(bytes.slice(0, -2))) !== String(bytes.slice(-2))) return null;
  let i = 1;
  const end = bytes.length - 2, byte = () => { if (i >= end) throw new Error('short'); return bytes[i++]; };
  const num = () => { let v = 0; for (let k = 1; ; k *= 128) { const b = byte(); v += (b & 127) * k; if (b < 128) return Math.min(v, MOST); if (k > 2 ** 28) throw new Error('long'); } };
  const flags = n => { const list = []; while (list.length < n) { const b = byte(); for (let k = 0; k < 8; k++) list.push(!!(b >> k & 1)); } return list; };
  try {
    const book = blank(), sights = {};
    const two = [byte(), byte()], ranks = two.flatMap(b => [b >> 4, b & 15]), mark = ranks.map(r => '0123456789A'[r] ?? '?').join('');
    SIZES.forEach((n, k) => { if (ranks[k]) { const t = fromDay(num()); if (t) book.best[n] = { rank: ranks[k], t }; } });
    book.since = fromDay(num());
    const last = byte(), on = flags(last * SIZES.length);
    for (let g = 1; g <= last; g++) {
      const boards = SIZES.filter((n, k) => on[(g - 1) * SIZES.length + k]);
      if (boards.length) { const t = fromDay(num()); book.stages[g] = { t, by: Object.fromEntries(boards.map(n => [n, num()])) }; }
    }
    const many = byte(), had = flags(many);
    for (let k = 0; k < many; k++) if (had[k]) { const t = fromDay(num()), c = num(), id = SIGHT_IDS[k]; if (id) { if (t) book.seen[id] = t; if (c) sights[id] = c; } }      // from a newer FarBank: one this one doesn't know
    for (let left = byte(); left > 0; left--) {
      const id = idFrom(byte(), byte(), byte()), e = {};
      for (const k of SUMS) { const v = num(); e[k === 'min' ? 'ms' : k] = k === 'min' ? v * 60000 : v; }
      if (!isId(id)) continue;
      if (!book.id) book.id = id; else book.tally[id] = e;             // one of them has to be its own
      for (const k of Object.keys(book.sum)) book.sum[k] += e[k];
    }
    if (i < end) { const n = byte(), shot = flags(n); for (let k = 0; k < n; k++) if (shot[k]) { const t = fromDay(num()); if (PHOTO_IDS[k] && t) book.photos[PHOTO_IDS[k]] = t; } }
    return { book: readBook(book), mark: readMark(mark), sights };
  } catch { return null; }
}

// ---- the link -------------------------------------------------------------------------------------

export const toProgress = (home, mine) => `${home.replace(/[?#].*$/, '')}#progress=${pack(mine)}`;
// Progress in a link, or in an address, or in a text with the link somewhere in it; null if there is none.
export const fromProgress = text => { const m = /#progress=([0-9A-Za-z]+)/.exec(String(text ?? '').slice(0, 20000)); return m && unpack(m[1]); };

// ---- what there is in it ----------------------------------------------------------------------------

// `theirs` taken into `mine`: both are { book, mark, sights }.
export function joined(mine, theirs) {
  const sights = { ...mine.sights };
  for (const [id, c] of Object.entries(theirs.sights)) sights[id] = Math.max(sights[id] || 0, c);
  return { book: together(mine.book, theirs.book), mark: bothMarks(mine.mark, theirs.mark), sights };
}
// Is there anything in it that isn't here already?
export function brings(mine, theirs) {
  const all = joined(mine, theirs), sum = x => Object.values(x).reduce((a, b) => a + b, 0), a = all.book, b = mine.book;
  const boards = x => Object.values(x.stages).reduce((n, e) => n + Object.keys(e.by).length, 0);
  return all.mark !== readMark(mine.mark) || a.games.length > b.games.length || a.sum.games > b.sum.games || a.sum.solved > b.sum.solved
    || Object.keys(a.best).length > Object.keys(b.best).length || boards(a) > boards(b) || Object.keys(a.seen).length > Object.keys(b.seen).length || Object.keys(a.photos).length > Object.keys(b.photos).length || sum(all.sights) > sum(mine.sights);
}
