// FarBank online: the match state each player shares, checked and reconciled.
//
// Online play rides on the page's shared presence: every player publishes their whole copy of the match
// (settings, which game of the match, the moves so far) and reads the other player's. Nothing is a
// delta, so a dropped message, a reload or a reconnect simply means reading the other copy again.
// Both copies are checked move by move with the rules engine; this module decides, from two copies,
// which moves stand. It knows nothing of the network or the page.
//
//   g   which game of the match (0, 1, …: a rematch starts the next one, with sides swapped)
//   e   epoch within a game: raised by the player who allows a takeback, so the shortened list wins
//   mv  the moves, two base-36 characters each ("zz" is the swap)
//   hi  how often this player has waved to the other
//   sl  in a match by invitation, the player's seal (invite.js); bz: its host has their hands full

import { HexGame, WOOD, STONE, other } from './hex.js';

export const PROTOCOL = 1;
export const SIZES = [7, 9, 11, 13];
export const CLOCKS = [0, 5, 10, 20];
export const SWAP_TOKEN = 'zz';
// Game codes avoid vowels (no accidental words) and look-alikes (0/O, 1/I).
const CODE_CHARS = 'BCDFGHJKLMNPQRSTVWXZ23456789';
const CODE_RE = /^[BCDFGHJKLMNPQRSTVWXZ2-9]{4}$/;
const ID_RE = /^[a-z0-9]{6,16}$/;
const MOVES_RE = /^(?:[0-9a-z]{2})*$/;

export function makeCode(rand = Math.random) {
  let s = '';
  for (let k = 0; k < 4; k++) s += CODE_CHARS[Math.floor(rand() * CODE_CHARS.length)];
  return s;
}

export function makeId(rand = Math.random) {
  let s = '';
  for (let k = 0; k < 12; k++) s += '0123456789abcdefghijklmnopqrstuvwxyz'[Math.floor(rand() * 36)];
  return s;
}

export const isCode = c => typeof c === 'string' && CODE_RE.test(c);
export const isId = c => typeof c === 'string' && ID_RE.test(c);

// The player who makes move k (0-based): the Woodsman opens; a swap is the Mason's second-ply answer.
export const moverAt = k => (k % 2 === 0 ? WOOD : STONE);

// ---- moves -------------------------------------------------------------------------------------

export function encodeMoves(moves) {
  return moves.map(m => (m.kind === 'swap' ? SWAP_TOKEN : m.cell.toString(36).padStart(2, '0'))).join('');
}

// The tokens of a move string (cell numbers, or 'swap'), or null if it is not one.
export function decodeMoves(str, n) {
  if (typeof str !== 'string' || !MOVES_RE.test(str) || str.length > 2 * (n * n + 1)) return null;
  const out = [];
  for (let k = 0; k < str.length; k += 2) {
    const t = str.slice(k, k + 2);
    if (t === SWAP_TOKEN) { out.push('swap'); continue; }
    const cell = parseInt(t, 36);
    if (!(cell >= 0 && cell < n * n)) return null;
    out.push(cell);
  }
  return out;
}

// The game these moves make under these settings, or null if any move is not legal. Nothing may
// follow a winning move.
export function buildGame(settings, str) {
  const tokens = decodeMoves(str, settings.n);
  if (!tokens) return null;
  const g = new HexGame({ n: settings.n, swap: settings.swap });
  for (const t of tokens) {
    if (g.over) return null;
    if (!(t === 'swap' ? g.swap() : g.play(t))) return null;
  }
  return g;
}

// ---- settings and seats ------------------------------------------------------------------------

// A match's settings from what a player shared, or null. hs is the host's side in game 0.
export function readSettings(m) {
  if (!m || typeof m !== 'object') return null;
  const n = m.n, ck = m.ck, hs = m.hs;
  if (!SIZES.includes(n) || !CLOCKS.includes(ck) || (hs !== WOOD && hs !== STONE) || (m.sw !== 0 && m.sw !== 1)) return null;
  return { n, swap: m.sw === 1, clock: ck, hs };
}

// The host's side in game g: sides swap with each game of the match.
export const hostSeat = (hs, g) => (g % 2 === 0 ? hs : other(hs));
export const seatOf = (role, hs, g) => (role === 'h' ? hostSeat(hs, g) : other(hostSeat(hs, g)));

// ---- reading another player's copy -------------------------------------------------------------

const nat = v => (Number.isInteger(v) && v >= 0 && v < 1e6 ? v : null);
const triple = v => (Array.isArray(v) && v.length === 3 && v.every(x => nat(x) !== null) ? [v[0], v[1], v[2]] : null);

// A match as another player published it, checked field by field (anything odd is dropped), or null.
export function readMatch(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (!isCode(raw.c) || (raw.r !== 'h' && raw.r !== 'g')) return null;
  const settings = readSettings(raw);
  if (!settings) return null;
  const g = nat(raw.g), e = nat(raw.e);
  if (g === null || e === null) return null;
  const mv = typeof raw.mv === 'string' && decodeMoves(raw.mv, settings.n) ? raw.mv : null;
  if (mv === null) return null;
  const tm = Array.isArray(raw.tm) && raw.tm.length === 3 && raw.tm.every(x => Number.isFinite(x) && x >= 0 && x < 1e8) ? raw.tm.map(Math.round) : null;
  return {
    c: raw.c, r: raw.r, o: isId(raw.o) ? raw.o : '', ...settings,
    sw: raw.sw, ck: raw.ck,
    g, e, mv, tm,
    rq: triple(raw.rq), no: triple(raw.no),
    rs: nat(raw.rs), tf: Array.isArray(raw.tf) && raw.tf.length === 2 && nat(raw.tf[0]) !== null && (raw.tf[1] === WOOD || raw.tf[1] === STONE) ? [raw.tf[0], raw.tf[1]] : null,
    rm: nat(raw.rm), cl: nat(raw.cl),
    hi: nat(raw.hi) || 0, bz: raw.bz === 1, sl: typeof raw.sl === 'string' ? raw.sl.slice(0, 64) : '',
  };
}

// ---- reconciling two copies of one game --------------------------------------------------------

// Which moves stand, given our copy and the other player's copy of the same game (same g). Returns
//   { take: false }                 keep ours (theirs is behind, or not to be trusted)
//   { take: true, mv, e, game }     adopt theirs: the move list, its epoch and the game it makes
// Rules: a higher epoch wins outright (a takeback was allowed); at the same epoch a longer list that
// extends ours is adopted; two lists that disagree are settled by the host's copy.
export function reconcile({ settings, mine, theirs, iAmHost }) {
  if (theirs.e < mine.e) return { take: false };
  if (theirs.mv === mine.mv && theirs.e === mine.e) return { take: false };
  const game = buildGame(settings, theirs.mv);
  if (!game) return { take: false, bad: true };
  if (theirs.e > mine.e) return { take: true, mv: theirs.mv, e: theirs.e, game };
  if (theirs.mv.startsWith(mine.mv)) return { take: true, mv: theirs.mv, e: theirs.e, game };   // longer: they moved
  if (mine.mv.startsWith(theirs.mv)) return { take: false };                                    // shorter: they will catch up
  return iAmHost ? { take: false, conflict: true } : { take: true, mv: theirs.mv, e: theirs.e, game, conflict: true };
}

// ---- looking on --------------------------------------------------------------------------------

// A match as someone looking on sees it, from the two players' copies (as readMatch gives them; either
// may be missing for a moment): the game they are on, played out and settled as far as the copies say,
// and each side's clock as its own player last reported it (null where there is none). Null when there
// is nothing to show.
export function lookOn(host, guest) {
  const from = host || guest;
  if (!from) return null;
  const settings = { n: from.n, swap: from.swap, clock: from.clock, hs: from.hs };
  const g = Math.max(host ? host.g : 0, guest ? guest.g : 0);
  const H = host && host.g === g ? host : null, G = guest && guest.g === g ? guest : null;
  let copy = H || G;
  if (H && G && reconcile({ settings, mine: { e: H.e, mv: H.mv }, theirs: { e: G.e, mv: G.mv }, iAmHost: true }).take) copy = G;
  const game = buildGame(settings, copy.mv);
  if (!game) return null;
  const seat = hostSeat(settings.hs, g), clocks = { [WOOD]: null, [STONE]: null };
  for (const [c, p] of [[H, seat], [G, other(seat)]]) {
    if (!c) continue;
    if (c.tm) clocks[p] = c.tm[p - 1];
    if (c.rs === g) game.resign(p);                                    // each settles it only if nothing has yet
    else if (c.tf && c.tf[0] === g) game.timeout(c.tf[1]);
    else if (c.cl === g && game.resign(other(p))) game.reason = 'left';
  }
  return { settings, g, e: copy.e, mv: copy.mv, game, hostSeat: seat, clocks };
}

// Allowing a takeback asked for by `seat`: the list cut back to just before that player's last move
// (taking the other player's reply with it, if they had answered), or null if they have no move.
export function takebackLength(str, seat) {
  for (let k = str.length / 2 - 1; k >= 0; k--) if (moverAt(k) === seat) return k * 2;
  return null;
}

// A player's chosen name, made safe to show: no control or formatting characters, single spaces,
// at most 20 characters.
export function cleanName(s) {
  return String(s ?? '').replace(/\s+/g, ' ')
    .replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u180e\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '')
    .replace(/ +/g, ' ').trim().slice(0, 20).trim();
}
