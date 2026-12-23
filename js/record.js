// FarBank: game records, for keeping a game, sharing it and going back over it.
//
// A saved game is an SGF file (Smart Game Format, FF[4]), the format most tools for board games read,
// with GM[11], its number for Hex. By convention Black moves first and joins the top edge to the
// bottom one, White joins left to right, and a cell is its column's letter and its row's number. The
// Woodsman moves first but joins left to right, so he is written as Black with the board turned over
// its long diagonal, and turned back when it is read. The game is exactly the same either way.
//
// A shared game is a link: the moves travel in the part of the address after the #, which browsers
// never send to a server:
//
//   #game=11s/<moves>/1r/<Woodsman>/<Mason>
//         the size, and s with the swap rule on (n without); the moves as online play writes them (two
//         base-36 characters each, zz for the swap); who won and how, if the board alone doesn't say
//         (r resigned, t out of time, l left); and the players' names, if they go by any
//
// Everything read here may come from anyone: it is replayed move by move through the rules, and a
// record that doesn't make a legal game is turned away (null).

import { HexGame, WOOD, STONE, letters } from './hex.js';
import { encodeMoves, buildGame, cleanName } from './netplay.js';

export const MIN_N = 3, MAX_N = 19;
const MAX_TEXT = 200000;          // characters: far more than any game needs
const REASONS = { r: 'resign', t: 'time', l: 'left' };
const noNames = () => ({ [WOOD]: '', [STONE]: '' });

const isSize = n => Number.isInteger(n) && n >= MIN_N && n <= MAX_N;

// Settle how a game ended when the board alone doesn't say.
function settle(g, winner, reason) {
  if (g.over || (winner !== WOOD && winner !== STONE)) return;
  g.winner = winner; g.reason = reason; g.path = null;
}

// ---- SGF ---------------------------------------------------------------------------------------

const quote = s => String(s).replace(/[\\\]]/g, '\\$&');

export function toSgf(game, { names = {}, date = new Date() } = {}) {
  const n = game.n;
  const at = i => letters(Math.floor(i / n)) + (i % n + 1);   // turned over: our row is the column's letter
  const day = [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(v => String(v).padStart(2, '0')).join('-');
  let head = `(;FF[4]GM[11]CA[UTF-8]AP[FarBank]SZ[${n}]RU[${game.swapRule ? 'Swap' : 'No swap'}]DT[${day}]`;
  for (const [tag, p] of [['PB', WOOD], ['PW', STONE]]) { const name = cleanName(names[p]); if (name) head += `${tag}[${quote(name)}]`; }
  if (game.over) head += `RE[${game.winner === WOOD ? 'B' : 'W'}+${{ resign: 'Resign', time: 'Time', left: 'Forfeit' }[game.reason] || ''}]`;
  const lines = [head];
  for (let k = 0; k < game.moves.length; k += 10) {
    lines.push(game.moves.slice(k, k + 10).map(m => `;${m.player === WOOD ? 'B' : 'W'}[${m.kind === 'swap' ? 'swap-pieces' : at(m.cell)}]`).join(''));
  }
  return lines.join('\n') + ')\n';
}

// The main line of the first game in an SGF text, as a list of nodes ({ ID: [values] }), or null.
// Going into the first variation at every fork and stopping at the first one to close is that line.
function mainLine(text) {
  const start = text.search(/\(\s*;/);
  if (start < 0) return null;
  const nodes = [];
  let i = start, node = null;
  while (i < text.length) {
    const ch = text[i];
    if (ch === ')') return nodes;
    if (ch === ';') { node = Object.create(null); nodes.push(node); i++; continue; }
    if (!/[A-Za-z]/.test(ch)) { if (ch === '[') return null; i++; continue; }
    let id = '';
    while (i < text.length && /[A-Za-z]/.test(text[i])) id += text[i++];
    id = id.replace(/[a-z]/g, '');                 // older files may spell a property out: Black, BlackName
    const values = [];
    for (;;) {
      while (i < text.length && /\s/.test(text[i])) i++;
      if (text[i] !== '[') break;
      let v = '';
      for (i++; i < text.length && text[i] !== ']'; i++) { if (text[i] === '\\') i++; v += text[i] ?? ''; }
      if (i >= text.length) return null;           // never closed
      i++;
      values.push(v);
    }
    if (!values.length || !node) return null;
    node[id] = (node[id] || []).concat(values);
  }
  return null;
}

export function fromSgf(text) {
  if (typeof text !== 'string' || text.length > MAX_TEXT) return null;
  const nodes = mainLine(text);
  if (!nodes || !nodes.length) return null;
  const root = nodes[0], one = id => String(root[id]?.[0] ?? '').trim();
  if (one('GM') !== '11') return null;                             // some other game
  const size = /^(\d+)(?::(\d+))?$/.exec(one('SZ') || '11');       // the format's own default for Hex
  if (!size || (size[2] && size[2] !== size[1]) || !isSize(Number(size[1]))) return null;
  const n = Number(size[1]);
  const moves = [];
  for (const node of nodes) {
    if (node.AB || node.AW || node.AE) return null;                // a position set up, not a game played
    for (const color of ['B', 'W']) if (node[color]) moves.push({ color, at: node[color][0].trim().toLowerCase() });
  }
  if (!moves.length) return null;
  // Whoever moves first is the Woodsman. As Black they join top to bottom, so the board turns over; a
  // first player who is White already joins left to right.
  const first = moves[0].color === 'W' ? 'W' : 'B', turned = first === 'B';
  const side = color => (color === first ? WOOD : STONE);
  const cell = s => {
    const m = /^([a-z])(\d{1,2})$/.exec(s), go = /^([a-z])([a-z])$/.exec(s);   // c4, or cd as in Go
    const x = m || go ? (m || go)[1].charCodeAt(0) - 97 : -1, y = m ? Number(m[2]) - 1 : go ? go[2].charCodeAt(0) - 97 : -1;
    return x >= 0 && x < n && y >= 0 && y < n ? (turned ? x * n + y : y * n + x) : -1;
  };
  const g = new HexGame({ n, swap: !/no.?swap|without.?swap/i.test(one('RU')) });
  let end = null;
  for (let k = 0; k < moves.length && !g.over; k++) {
    const { color, at } = moves[k];
    if (at === 'resign' || at === 'forfeit') { end = [side(color) === WOOD ? STONE : WOOD, at === 'resign' ? 'resign' : 'left']; break; }
    if (/^swap(-pieces|-sides)?$/.test(at)) {
      if (g.moves.length !== 1 || side(color) !== STONE) return null;
      // Usually the stone changes hands, across the diagonal, and the first player builds again. Some
      // tools leave it where it is and change the players over instead: then the same colour moves next,
      // and on the board nothing has happened yet.
      if (moves[k + 1]?.color === color) continue;
      g.swapRule = true;
      if (!g.swap()) return null;
      continue;
    }
    if (side(color) !== g.toMove || !g.play(cell(at))) return null;
  }
  const re = /^([BW])\+\s*([A-Za-z]?)/i.exec(one('RE'));
  if (end) settle(g, ...end);
  else if (re) settle(g, side(re[1].toUpperCase()), { t: 'time', f: 'left' }[re[2].toLowerCase()] || 'resign');
  return { game: g, names: { [side('B')]: cleanName(one('PB')), [side('W')]: cleanName(one('PW')) } };
}

export function fileName(game, date = new Date()) {
  const p = v => String(v).padStart(2, '0');
  return `farbank-${game.n}x${game.n}-${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}-${p(date.getHours())}${p(date.getMinutes())}.sgf`;
}

// ---- links -------------------------------------------------------------------------------------

export function toLink(page, game, { names = {} } = {}) {
  const how = Object.keys(REASONS).find(k => REASONS[k] === game.reason);
  const parts = [`${game.n}${game.swapRule ? 's' : 'n'}`, encodeMoves(game.moves), game.over && how ? game.winner + how : '',
    ...[WOOD, STONE].map(p => encodeURIComponent(cleanName(names[p])))];
  while (parts[parts.length - 1] === '') parts.pop();
  return `${String(page).replace(/#.*$/, '')}#game=${parts.join('/')}`;
}

export function fromLink(text) {
  const m = /#game=([^\s"'<>\\]{1,2000})/.exec(typeof text === 'string' ? text.slice(0, MAX_TEXT) : '');
  if (!m) return null;
  const [size, moves = '', how = '', ...who] = m[1].split('/');
  const s = /^(\d{1,2})([sn])$/.exec(size);
  if (!s || !isSize(Number(s[1])) || !moves) return null;
  const game = buildGame({ n: Number(s[1]), swap: s[2] === 's' }, moves);
  if (!game) return null;
  const h = /^([12])([rtl])/.exec(how);
  if (h) settle(game, Number(h[1]), REASONS[h[2]]);
  const names = noNames();
  [WOOD, STONE].forEach((p, k) => { try { names[p] = cleanName(decodeURIComponent(who[k] || '')); } catch { /* cut short on the way: no name */ } });
  return { game, names };
}

// Whatever was opened, dropped or pasted: a link to a game or an SGF text. Null if it is neither.
export const readRecord = text => fromLink(text) || fromSgf(text);
