// What the old man's notebook remembers: the games this player has finished, the crests won and when, the stages
// of the training trail cleared, when each of the gorge's rarer sights first turned up, and the photos inside the
// cover (album.js). It is kept in this browser and nowhere else. book.js draws it; notebook-words.js has what he
// writes about a game.
//
// A game is kept as a shared link carries it (record.js): short, and read back through the rules, so it
// can be opened again and gone over. Only the last MOST_GAMES are kept whole; the totals go on counting.
//
// One player may have a notebook on each of several devices, and carry one to another by a file (below) or a
// link (carry.js), again and again. So that the totals add up however they go to and fro, each notebook has an
// `id`, and knows what part of its totals (`sum`) was counted in others, by their ids (`tally`).

import { WOOD, STONE } from './hex.js';
import { toLink, fromLink } from './record.js';
import { cleanName } from './netplay.js';
import { TOP } from './levels.js';
import { GRADES } from './puzzles.js';
import { SIZES, readMark, rankOf, award } from './marks.js';

export const KEY = 'farbank.notebook.v1';
export const MOST_GAMES = 240;
// The photos, in the order they are in on the page. New ones go at the end: a progress link goes by their places.
export const PHOTO_IDS = ['home', 'knock', 'woodsman', 'mason', 'dark', 'two'];
const HOW = ['cpu', 'two', 'net'];                 // against the computer, two at one board, online
const WHY = ['connect', 'resign', 'time', 'left'];
const SUMS = ['games', 'won', 'lost', 'moves', 'ms', 'solved'];
const DAY = 86400000;

const isTime = t => Number.isFinite(t) && t > 0 && t < 1e14;
const count = v => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
const within = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;

const none = () => Object.fromEntries(SUMS.map(k => [k, 0]));
export const blank = () => ({ v: 1, id: '', since: 0, read: 0, kept: 0, sum: none(), tally: {}, games: [], best: {}, stages: {}, seen: {}, photos: {} });

export const isId = id => typeof id === 'string' && /^[0-9A-Za-z]{4}$/.test(id);
const newId = () => [...crypto.getRandomValues(new Uint32Array(4))].map(x => '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'[x % 62]).join('');
const MOST_OTHERS = 24;

// ---- reading ---------------------------------------------------------------------------------------
// The page may come from an older FarBank, a file, or someone's hand: whatever doesn't make sense is left out.

function readGame(g) {
  if (!g || typeof g !== 'object' || !isTime(g.t) || !HOW.includes(g.how) || !WHY.includes(g.why) || typeof g.m !== 'string' || !/^\d{1,2}[sn]\/[0-9a-z]+(\/[12][rtl])?$/.test(g.m)) return null;
  if ((g.w !== WOOD && g.w !== STONE) || !within(g.k, 1, 400)) return null;
  const out = { t: g.t, how: g.how, m: g.m, n: Number(/^\d+/.exec(g.m)[0]), k: g.k, w: g.w, why: g.why, ms: count(g.ms) };
  if (g.how !== 'two') { if (g.me !== WOOD && g.me !== STONE) return null; out.me = g.me; }
  if (g.how === 'cpu') { if (!within(g.lv, 1, TOP)) return null; out.lv = g.lv; if (g.aid) out.aid = 1; if (g.up) out.up = 1; }
  if (g.how === 'net') { const foe = cleanName(g.foe); if (foe) out.foe = foe; }
  return out;
}

export function readBook(d) {
  const b = blank();
  if (!d || typeof d !== 'object' || d.v !== 1) return b;
  if (isTime(d.since)) b.since = d.since;
  if (isTime(d.read)) b.read = d.read;
  if (isTime(d.kept)) b.kept = d.kept;
  if (isId(d.id)) b.id = d.id;
  if (Array.isArray(d.games)) b.games = d.games.map(readGame).filter(Boolean).sort((x, y) => x.t - y.t).slice(-MOST_GAMES);
  for (const k of SUMS) b.sum[k] = count(d.sum?.[k]);
  b.sum.games = Math.max(b.sum.games, b.games.length);
  if (b.id && d.tally && typeof d.tally === 'object') for (const [id, e] of Object.entries(d.tally).slice(0, MOST_OTHERS)) {
    if (!isId(id) || id === b.id || !e || typeof e !== 'object') continue;
    const t = Object.fromEntries(SUMS.map(k => [k, count(e[k])]));
    if (SUMS.some(k => t[k])) b.tally[id] = t;
  }
  for (const k of SUMS) b.sum[k] = Math.max(b.sum[k], Object.values(b.tally).reduce((s, e) => s + e[k], 0));
  for (const n of SIZES) { const e = d.best?.[n]; if (e && within(e.rank, 1, TOP) && isTime(e.t)) b.best[n] = { rank: e.rank, t: e.t }; }
  for (let s = 1; s < GRADES.length; s++) {
    const e = d.stages?.[s];
    if (!e || !isTime(e.t)) continue;
    const by = {};
    for (const n of SIZES) if (count(e.by?.[n])) by[n] = count(e.by[n]);
    if (Object.keys(by).length) b.stages[s] = { t: e.t, by };
  }
  for (const k of ['seen', 'photos']) if (d[k] && typeof d[k] === 'object') for (const [id, t] of Object.entries(d[k])) if (/^[a-z-]{2,30}$/.test(id) && isTime(t)) b[k][id] = t;
  return b;
}

// What each notebook counted, this one's own part among them.
export function tallies(b) {
  if (!b.id) return {};
  const own = none();
  for (const k of SUMS) own[k] = Math.max(0, b.sum[k] - Object.values(b.tally).reduce((s, e) => s + e[k], 0));
  return { ...b.tally, [b.id]: own };
}

// Has it anything in it that would be a pity to lose?
export const worthKeeping = b => b.sum.games > 0 || b.sum.solved > 0 || Object.keys(b.best).length > 0 || Object.keys(b.stages).length > 0 || Object.keys(b.seen).length > 0 || Object.keys(b.photos).length > 0;

// A photo's picture is a small PNG, as the browser makes one. Each is kept beside the book, not in it, so that
// writing in the book stays a small matter. One that couldn't be kept, or is known only from a link, is missing;
// book.js has another of the same scene for it.
const PICTURE = 'farbank.photo.';
export const isPicture = url => typeof url === 'string' && url.length < 3e5 && /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(url);

// The game an entry is about, as a record to open: { game, names }, or null.
export const gameOf = (e, names) => { const rec = fromLink(`#game=${e.m}`); return rec && { game: rec.game, names: { ...rec.names, ...names } }; };

// ---- writing ---------------------------------------------------------------------------------------

export class Notebook {
  constructor({ store = null, now = () => Date.now() } = {}) {
    this.store = store || globalThis.localStorage || { getItem: () => null, setItem() {} };
    this.now = now;
    this.last = null;            // what was read last, for when nothing can be kept (a private window)
    this.heard = null;           // called when something was written down
  }

  // Always as it is kept now: another tab may have written in it.
  read() {
    try { const raw = this.store.getItem(KEY); if (raw) return this.last = readBook(JSON.parse(raw)); } catch { /* not ours, or blocked */ }
    return this.last ||= blank();
  }

  write(change) {
    const b = this.read();
    if (!b.since) b.since = this.now();
    if (!b.id) b.id = newId();
    if (change(b) === false) return false;
    this.last = b;
    for (;;) {
      try { this.store.setItem(KEY, JSON.stringify(b)); break; }
      catch { if (b.games.length < 20) break; b.games = b.games.slice(Math.ceil(b.games.length / 4)); }      // no room: the oldest games go first
    }
    if (this.heard) this.heard();
    return true;
  }

  // A finished game. `again`: it may be one that was finished before a reload, and is in the book already.
  game(g, { how, me = 0, level = 0, foe = '', ms = 0, aid = false, up = false, again = false }) {
    if (!g || !g.over || !g.moves.length) return false;
    const m = toLink('', g).replace('#game=', ''), t = this.now();
    const entry = readGame({ t, how, m, k: g.moves.length, w: g.winner, why: g.reason, ms, me, lv: level, foe, aid, up });
    if (!entry) return false;
    return this.write(b => {
      if (again && b.games.slice(-6).some(e => e.m === m && t - e.t < DAY)) return false;
      b.games.push(entry);
      b.games = b.games.slice(-MOST_GAMES);
      b.sum.games++; b.sum.moves += entry.k; b.sum.ms += Math.min(entry.ms, DAY);
      if (me) b.sum[entry.w === me ? 'won' : 'lost']++;
      return true;
    });
  }

  // A crest that went up a rank.
  crest(n, rank) { return this.write(b => { b.best[n] = { rank, t: this.now() }; }); }

  // A Training position solved, at stage `s` on an n×n board.
  solved(n, s) {
    if (!SIZES.includes(n) || !within(s, 1, GRADES.length - 1)) return false;
    let first = false;
    this.write(b => {
      const e = b.stages[s] ||= { t: this.now(), by: {} };
      first = !e.by[n];
      e.by[n] = (e.by[n] || 0) + 1;
      b.sum.solved++;
    });
    return first;
  }

  // One of the gorge's rarer sights, for the first time.
  saw(id) { return this.write(b => { if (b.seen[id]) return false; b.seen[id] = this.now(); return true; }); }

  // A photo for the inside of the cover: each is taken once.
  photo(id, url) {
    return this.write(b => {
      if (b.photos[id] || !PHOTO_IDS.includes(id)) return false;
      b.photos[id] = this.now();
      this.paste(id, url);
      return true;
    });
  }
  paste(id, url) { if (isPicture(url)) try { this.store.setItem(PICTURE + id, url); } catch { /* no room for it */ } }
  picture(id) { try { const url = this.store.getItem(PICTURE + id); return isPicture(url) ? url : null; } catch { return null; } }
  // All there are, for a copy; and those of another book taken into this one, which had the days `had` before: the
  // picture goes with the day that is kept.
  get pictures() { const out = {}; for (const id of PHOTO_IDS) { const url = this.picture(id); if (url) out[id] = url; } return out; }
  pasteAll(pics, theirs, had) { for (const [id, url] of Object.entries(pics || {})) if (theirs[id] && (!had[id] || theirs[id] < had[id] || !this.picture(id))) this.paste(id, url); }

  // The book was opened and looked through.
  opened() { return this.write(b => { b.read = this.now(); }); }

  // A copy of it was put somewhere safe.
  copied() { return this.write(b => { b.kept = this.now(); }); }

  // Is there anything in it since it was last opened? A book never opened has something once anything is.
  get fresh() { return isFresh(this.read()); }
}

export function isFresh(b) {
  const after = t => t > b.read;
  return b.games.some(e => after(e.t)) || Object.values(b.best).some(e => after(e.t)) || Object.values(b.stages).some(e => after(e.t)) || Object.values(b.seen).some(after) || Object.values(b.photos).some(after);
}

// ---- keeping a copy --------------------------------------------------------------------------------
// The whole book as a file, with the photos, the crests and the tally of sights, and one taken into the other:
// nothing already in this browser is lost by opening an older copy.

export const toFile = (book, { mark = '', sights = {}, pics = {} } = {}) => JSON.stringify({ farbank: 'notebook', book, mark: readMark(mark), sights, pics });

export function fromFile(text) {
  let d = null;
  try { d = JSON.parse(text); } catch { return null; }
  if (!d || d.farbank !== 'notebook' || !d.book || d.book.v !== 1) return null;
  const sights = {};
  if (d.sights && typeof d.sights === 'object') for (const [id, v] of Object.entries(d.sights)) if (/^[a-z-]{2,30}$/.test(id) && count(v)) sights[id] = Math.min(count(v), 1e6);
  const pics = {};
  for (const id of PHOTO_IDS) if (isPicture(d.pics?.[id])) pics[id] = d.pics[id];
  return { book: readBook(d.book), mark: readMark(d.mark), sights, pics };
}

// The totals of two books where one is from before they had ids: those of the fuller one, and whatever games of
// the other it hasn't got.
function sumOf(a, b, games) {
  const big = a.sum.games >= b.sum.games ? a : b, had = new Set(big.games.map(e => `${e.t} ${e.m}`)), start = big.games.length ? big.games[0].t : Infinity;
  const sum = { ...big.sum, solved: Math.max(a.sum.solved, b.sum.solved) };
  for (const e of games) if (!had.has(`${e.t} ${e.m}`) && (e.t >= start || big.sum.games === big.games.length)) {
    sum.games++; sum.moves += e.k; sum.ms += Math.min(e.ms, DAY);
    if (e.me) sum[e.w === e.me ? 'won' : 'lost']++;
  }
  return sum;
}

const earliest = (a, b) => (!a ? b : !b ? a : Math.min(a, b));

// `b` taken into `a`.
export function together(a, b) {
  const out = blank();
  out.id = a.id || b.id; out.kept = a.kept;
  out.since = earliest(a.since, b.since);
  out.read = Math.max(a.read, b.read);
  const all = new Map();
  for (const e of [...a.games, ...b.games]) all.set(`${e.t} ${e.m}`, e);
  const games = [...all.values()].sort((x, y) => x.t - y.t);
  out.games = games.slice(-MOST_GAMES);
  if (a.id && b.id) {
    // what each device has counted, wherever that was last heard: the later word is the larger
    const A = tallies(a), B = tallies(b), of = {};
    for (const id of new Set([...Object.keys(A), ...Object.keys(B)])) of[id] = Object.fromEntries(SUMS.map(k => [k, Math.max(A[id]?.[k] || 0, B[id]?.[k] || 0)]));
    for (const e of Object.values(of)) for (const k of SUMS) out.sum[k] += e[k];
    delete of[a.id];
    out.tally = Object.fromEntries(Object.entries(of).sort((x, y) => y[1].games - x[1].games).slice(0, MOST_OTHERS));
  } else { out.sum = sumOf(a, b, games); out.tally = { ...(a.id ? a : b).tally }; }
  for (const n of SIZES) { const x = a.best[n], y = b.best[n], e = !x ? y : !y ? x : x.rank !== y.rank ? (x.rank > y.rank ? x : y) : x.t <= y.t ? x : y; if (e) out.best[n] = { ...e }; }
  for (let s = 1; s < GRADES.length; s++) {
    const x = a.stages[s], y = b.stages[s];
    if (!x && !y) continue;
    const by = {};
    for (const n of SIZES) { const c = Math.max(x?.by[n] || 0, y?.by[n] || 0); if (c) by[n] = c; }
    out.stages[s] = { t: earliest(x?.t, y?.t), by };
  }
  for (const k of ['seen', 'photos']) for (const id of new Set([...Object.keys(a[k]), ...Object.keys(b[k])])) out[k][id] = earliest(a[k][id], b[k][id]);
  return out;
}

// Two marks (marks.js), the better rank on each board.
export const bothMarks = (a, b) => SIZES.reduce((m, n) => award(m, n, rankOf(b, n)).mark, readMark(a));
