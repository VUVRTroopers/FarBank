// A QR code: some text (a link) as a square of dark and light cells that a phone's camera reads. Made here
// rather than by a web service, so nobody is told what is in it, and it works without a connection.
//
// This makes just the kind FarBank needs: bytes, up to version 25 (about 1,270 letters). The numbers and the
// steps are those of the standard, ISO/IEC 18004.

const TOP = 25;
// For each version: how many check bytes a block has, and how many blocks there are. L mends 7% of the
// square, M 15%.
const CHECKS = {
  L: [0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26],
  M: [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28],
};
const BLOCKS = {
  L: [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12],
  M: [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21],
};
const LEVEL = { L: 1, M: 0 };                 // as the square itself names them

// The middles of the small marks that keep a large square straight.
function marksOf(v) {
  if (v < 2) return [];
  const many = Math.floor(v / 7) + 2, size = 17 + 4 * v, step = Math.ceil((size - 13) / (2 * many - 2)) * 2, at = [6];
  for (let p = size - 7; at.length < many; p -= step) at.splice(1, 0, p);
  return at;
}
// How many bytes fit in a square of this version, checks and all.
function roomOf(v) {
  const m = marksOf(v).length;
  let cells = (17 + 4 * v) ** 2 - 3 * 64 - 31 - 2 * (1 + 4 * v);
  if (m) cells -= 25 * (m * m - 3) - 10 * (m - 2);
  return Math.floor((cells - (v >= 7 ? 36 : 0)) / 8);
}
const saysOf = (v, level) => roomOf(v) - CHECKS[level][v] * BLOCKS[level][v];

// ---- the check bytes ---------------------------------------------------------------------------------
// Reed and Solomon's: sums in a field of 256, where multiplying is adding the logarithms.
const EXP = new Uint8Array(510), LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x = x << 1 ^ (x > 127 ? 0x11d : 0); }
const times = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

function checksOf(data, many) {
  let by = [1];
  for (let i = 0; i < many; i++) by = [...by, 0].map((c, k) => c ^ (k ? times(by[k - 1], EXP[i]) : 0));
  const rest = new Array(many).fill(0);
  for (const b of data) { const f = b ^ rest.shift(); rest.push(0); for (let k = 0; k < many; k++) rest[k] ^= times(by[k + 1], f); }
  return rest;
}

// ---- the square --------------------------------------------------------------------------------------

const MASKS = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, x => x % 3 === 0, (x, y) => (x + y) % 3 === 0, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => x * y % 2 + x * y % 3 === 0, (x, y) => (x * y % 2 + x * y % 3) % 2 === 0, (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0];

// How hard a square is to read: long runs, solid patches, look-alikes of the corners, too dark or too light.
function trouble(at, size) {
  let t = 0, dark = 0;
  const FAKE = [[1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0], [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1]];
  for (const cell of [(a, b) => at[a * size + b], (a, b) => at[b * size + a]]) for (let a = 0; a < size; a++) {
    let run = 0, was = -1;
    for (let b = 0; b < size; b++) {
      const c = cell(a, b);
      if (c === was) { run++; if (run === 5) t += 3; else if (run > 5) t++; } else { run = 1; was = c; }
      if (b + 11 <= size) for (const f of FAKE) if (f.every((v, k) => v === cell(a, b + k))) t += 40;
    }
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, c = at[i];
    dark += c;
    if (x + 1 < size && y + 1 < size && c === at[i + 1] && c === at[i + size] && c === at[i + size + 1]) t += 3;
  }
  return t + 10 * Math.floor(Math.abs(dark / size ** 2 - 0.5) * 20);
}

// `text` as a square: { size, dark(x, y) }, or null if it is too long.
export function square(text) {
  const bytes = [...new TextEncoder().encode(text)], needs = v => 4 + (v < 10 ? 8 : 16) + 8 * bytes.length;
  let v = 1;
  while (v <= TOP && needs(v) > 8 * saysOf(v, 'L')) v++;
  if (v > TOP) return null;
  const level = needs(v) <= 8 * saysOf(v, 'M') ? 'M' : 'L';                // mends more, where that makes it no larger

  // the words: what kind they are, how many, themselves, and filling
  const bits = [], put = (x, n) => { for (let i = n - 1; i >= 0; i--) bits.push(x >> i & 1); };
  put(4, 4); put(bytes.length, v < 10 ? 8 : 16);
  for (const b of bytes) put(b, 8);
  const room = saysOf(v, level);
  put(0, Math.min(4, 8 * room - bits.length)); while (bits.length % 8) bits.push(0);
  const says = [];
  for (let i = 0; i < bits.length; i += 8) says.push(bits.slice(i, i + 8).reduce((x, b) => x << 1 | b, 0));
  for (let pad = 0xec; says.length < room; pad ^= 0xec ^ 0x11) says.push(pad);

  // in blocks, each with its checks, dealt out like cards
  const many = BLOCKS[level][v], per = CHECKS[level][v], all = roomOf(v), small = many - all % many, len = Math.floor(all / many) - per, blocks = [];
  for (let k = 0, i = 0; k < many; k++) { const data = says.slice(i, i += len + (k < small ? 0 : 1)); blocks.push({ data, check: checksOf(data, per) }); }
  const dealt = [];
  for (let i = 0; i <= len; i++) for (const b of blocks) if (i < b.data.length) dealt.push(b.data[i]);
  for (let i = 0; i < per; i++) for (const b of blocks) dealt.push(b.check[i]);

  // the parts every square has
  const size = 17 + 4 * v, at = new Uint8Array(size * size), fixed = new Uint8Array(size * size);
  const set = (x, y, on) => { if (x >= 0 && y >= 0 && x < size && y < size) { at[y * size + x] = on ? 1 : 0; fixed[y * size + x] = 1; } };
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const d = Math.max(Math.abs(x), Math.abs(y)); set(cx + x, cy + y, d !== 2 && d !== 4); }
  const m = marksOf(v), last = m.length - 1;
  m.forEach((cx, i) => m.forEach((cy, j) => {
    if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) set(cx + x, cy + y, Math.max(Math.abs(x), Math.abs(y)) !== 1);
  }));
  const format = mask => {
    const d = LEVEL[level] << 3 | mask;
    let r = d;
    for (let i = 0; i < 10; i++) r = r << 1 ^ (r >> 9) * 0x537;
    const f = (d << 10 | r) ^ 0x5412, bit = i => f >> i & 1;
    for (let i = 0; i < 6; i++) set(8, i, bit(i));
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
    set(8, size - 8, true);
  };
  format(0);
  if (v >= 7) {
    let r = v;
    for (let i = 0; i < 12; i++) r = r << 1 ^ (r >> 11) * 0x1f25;
    for (let i = 0; i < 18; i++) { const on = (v << 12 | r) >> i & 1, a = size - 11 + i % 3, b = Math.floor(i / 3); set(a, b, on); set(b, a, on); }
  }

  // the words, up and down in pairs of columns from the right
  let i = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let k = 0; k < size; k++) for (const x of [right, right - 1]) {
      const y = (right + 1 & 2) === 0 ? size - 1 - k : k;
      if (!fixed[y * size + x] && i < dealt.length * 8) { at[y * size + x] = dealt[i >> 3] >> 7 - (i & 7) & 1; i++; }
    }
  }

  // whichever of the eight ways of breaking up its patches reads the easiest
  let best = null;
  const plain = at.slice();
  for (let mask = 0; mask < 8; mask++) {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const c = y * size + x; at[c] = plain[c] ^ (!fixed[c] && MASKS[mask](x, y) ? 1 : 0); }
    format(mask);
    const t = trouble(at, size);
    if (!best || t < best.t) best = { t, cells: at.slice() };
  }
  return { size, dark: (x, y) => best.cells[y * size + x] === 1 };
}
