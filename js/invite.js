// An invitation to a private match, as a link to send to a friend:
//
//   https://…/FarBank/join/9x9-mason/#BX7Q2MKD4TRW.10s.Alice
//
// The address before the # is one of a dozen small pages, one for each board and seat, which exist to give
// the link its own picture and words wherever it is sent (tools/postcards makes them). They hand over to the
// game, which reads the rest:
//
//   the seat the friend is offered (none named: the sides are drawn), and the board
//   the key, a dozen letters only the two of them know
//   the clock in minutes, and s or n: with the swap rule or without
//   the name the sender goes by, if any
//
// What follows a # stays in the browser: no web server is told it. The match goes ahead among everyone's
// presence like any other (online.js), but without the key nobody can sit down at it: each side shows a seal
// made from the key and its own player id, which only a holder of the key can make or check.

import { WOOD, STONE } from './hex.js';
import { SIZES, CLOCKS, cleanName } from './netplay.js';

const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ23456789';        // as in game codes: no vowels, no look-alikes
const KEY = 12;
const KEY_RE = new RegExp(`^[${LETTERS}]{${KEY}}$`);
const SEATS = { [WOOD]: 'mason', [STONE]: 'woodsman' };   // the host's side → the seat that leaves

const chance = n => crypto.getRandomValues(new Uint8Array(n));

export function makeKey(bytes = chance) {
  let s = '';
  // the highest multiple of 28 that fits a byte is 252: anything above is drawn again, so every letter is as likely
  while (s.length < KEY) for (const b of bytes(16)) if (b < 252 && s.length < KEY) s += LETTERS[b % LETTERS.length];
  return s;
}
export const isKey = k => typeof k === 'string' && KEY_RE.test(k);

// ---- the link ----------------------------------------------------------------------------------

// The page that stands for this board and seat. `hs` is the host's side, or 0 where the sides are drawn.
export const joinPage = (n, hs) => `join/${n}x${n}${hs ? `-${SEATS[hs]}` : ''}/`;

// A name goes in with everything escaped that a messaging app might take for markup or the end of the link.
const escaped = s => encodeURIComponent(s).replace(/[!'()*~_.-]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

// `home` is where the game itself opens, whatever comes after its folder.
export function toInvite(home, { n, hs = 0, key, clock = 0, swap = false, name = '' }) {
  const base = home.replace(/[?#].*$/, '').replace(/[^/]*$/, ''), who = cleanName(name);
  return `${base}${joinPage(n, hs)}#${key}.${clock}${swap ? 's' : 'n'}${who ? `.${escaped(who)}` : ''}`;
}

// An invitation read from its link, or from the address the game itself is opened with (#join=9x9-mason.…):
// { n, hs, key, clock, swap, name }, or null if there is none in it.
export function readInvite(text) {
  const m = /(?:\/join\/|#join=)(\d+)x(\d+)(?:-([a-z]+))?(?:\/(?:index\.html)?#|\.)([A-Z0-9]+)\.(\d+)([sn])(?:\.([^\s.]*))?/.exec(String(text ?? '').slice(0, 2000));
  if (!m || m[1] !== m[2]) return null;
  const n = Number(m[1]), clock = Number(m[5]), hs = m[3] === undefined ? 0 : m[3] === SEATS[WOOD] ? WOOD : m[3] === SEATS[STONE] ? STONE : -1;
  if (!SIZES.includes(n) || !CLOCKS.includes(clock) || hs < 0 || !isKey(m[4])) return null;
  let name = '';
  try { name = cleanName(decodeURIComponent(m[7] || '')); } catch { /* cut short on its way: go without */ }
  return { n, hs, key: m[4], clock, swap: m[6] === 's', name };
}

// ---- the key's two uses ------------------------------------------------------------------------

// The public game code of the match the key is for.
export function codeOf(key) {
  const h = sha256(`farbank code ${key}`);
  let s = '';
  for (let k = 0; k < 4; k++) s += LETTERS[parseInt(h.slice(k * 8, k * 8 + 8), 16) % LETTERS.length];
  return s;
}

// What a player (by the id the service knows them by) shows to prove they hold the key, as host or guest.
export const sealOf = (key, role, by) => sha256(`farbank seal ${key} ${role} ${by}`).slice(0, 24);

// SHA-256 of a string, in hex. The browser's own is only to be had with a wait, which the match has no room for.
export function sha256(text) {
  const bytes = new TextEncoder().encode(text), len = bytes.length, words = new Uint32Array(((len + 8 >> 6) + 1) * 16);
  for (let i = 0; i < len; i++) words[i >> 2] |= bytes[i] << 24 - i % 4 * 8;
  words[len >> 2] |= 0x80 << 24 - len % 4 * 8;
  words[words.length - 1] = len * 8;
  const H = Uint32Array.from(ROOTS2), w = new Uint32Array(64), ror = (x, k) => x >>> k | x << 32 - k;
  for (let at = 0; at < words.length; at += 16) {
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      if (i < 16) w[i] = words[at + i];
      else {
        const p = w[i - 15], q = w[i - 2];
        w[i] = w[i - 16] + (ror(p, 7) ^ ror(p, 18) ^ p >>> 3) + w[i - 7] + (ror(q, 17) ^ ror(q, 19) ^ q >>> 10);
      }
      const t1 = h + (ror(e, 6) ^ ror(e, 11) ^ ror(e, 25)) + (e & f ^ ~e & g) + ROOTS3[i] + w[i] | 0;
      const t2 = (ror(a, 2) ^ ror(a, 13) ^ ror(a, 22)) + (a & b ^ a & c ^ b & c) | 0;
      h = g; g = f; f = e; e = d + t1 | 0; d = c; c = b; b = a; a = t1 + t2 | 0;
    }
    [a, b, c, d, e, f, g, h].forEach((v, i) => { H[i] += v; });
  }
  return [...H].map(v => v.toString(16).padStart(8, '0')).join('');
}
const PRIMES = [];
for (let p = 2; PRIMES.length < 64; p++) if (PRIMES.every(q => p % q)) PRIMES.push(p);
const part = x => (x - Math.floor(x)) * 2 ** 32 >>> 0;                  // the first 32 bits after the point
const ROOTS2 = PRIMES.slice(0, 8).map(p => part(Math.sqrt(p))), ROOTS3 = PRIMES.map(p => part(Math.cbrt(p)));
