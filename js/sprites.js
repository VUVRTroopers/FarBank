// Hand-made pixel art: the two portraits, the toolbar icons and the title emblem.

const PAL = {
  k: '#24150c', W: '#f1e3c6', r: '#c8382c', R: '#8f2219', w: '#e8604a', s: '#f2bd8d', S: '#d48e62', e: '#1a0f08',
  b: '#7a4422', B: '#55301a', h: '#a87445', H: '#6e4524', a: '#c9d2d8', A: '#7e8a93',
  u: '#3a6db5', U: '#234a85', v: '#5b8fd6', g: '#ece8e0', G: '#b9b3a8', c: '#34425e', C: '#222b3d', l: '#7a5a3a',
  m: '#9aa4ab', M: '#5f686e',
};

const plaid = (x, y) => {
  const a = x % 4 === 0, b = y % 4 === 0;
  if (a && b) return '#2a1414';
  if (a || b) return '#62201b';
  return (x + y) % 4 === 2 ? '#d9544a' : '#c0392b';
};

export const PORTRAITS = {
  wood: [
    "........................",
    "..........kkkk..........",
    ".........kWWWWk.........",
    "........kkkWWkkk........",
    ".......krrrrrrrrk...kkk.",
    "......krrrrrrrrrrk.kaaak",
    ".....krrrrrrrrrrrrkaaaAk",
    ".....kwwwwwwwwwwwwkAaAAk",
    ".....kRRRRRRRRRRRRk.kHk.",
    ".....kssssssssssssk.khk.",
    ".....kssBBssssBBssk.khk.",
    ".....ksseksssseksSk.khk.",
    "....kSsssssSSssssSk.khk.",
    "....kSbbssBBBBssbbk.khk.",
    ".....kbbbBBssBBbbbk.khk.",
    ".....kbbbbbbbbbbbbk.khk.",
    "......kbbbBbbBbbbk..khk.",
    ".......kbbbbbbbbk...khk.",
    "...kkkkkkbbbbbbkkkkkkhkk",
    "..kPPPPPPkkbbkkPPPPPshsk",
    ".kPPPPPPPPPkkPPPPPPPshsk",
    ".kPPPPPPPPPPPPPPPPPPkhkk",
    ".kPPPPPPPPPPPPPPPPPPPkhk",
    ".kPPPPPPPPPPPPPPPPPPPkhk",
  ],
  stone: [
    "........................",
    "..........kkkk..........",
    ".........kWWWWk.........",
    "........kkkWWkkk........",
    ".kkk...kuuuuuuuuk.......",
    "kmmmk.kuuuuuuuuuuk......",
    "kmmmmkuuuuuuuuuuuuk.....",
    "kMmmMkvvvvvvvvvvvvk.....",
    ".kkhk.kUUUUUUUUUUUUk....",
    "..khk.kgggsssssssggk....",
    "..khk.kggggssssggggk....",
    "..khk.kseksssssseksk....",
    "..khk.kSsssSSSsssSsk....",
    "..khk.kggsssssssssgk....",
    "..khk.kggggggggggggk....",
    "..khk.kgggGGggGGgggk....",
    "..khk.kggggggggggggk....",
    "..khk..kgggGggGgggk.....",
    "..khkk..kggggggggk......",
    "kkhhkkkkkkggggggkkkkkk..",
    "kshhkCCCcckggggkccCCCCk.",
    "kshkkccccclkggklcccccccC",
    "kkhkcccccclllllcccccccck",
    ".khkcccccccclccccccccccC",
  ],
};

// Draw a portrait into a canvas, one canvas pixel per art pixel (CSS scales it up crisply).
export function drawPortrait(canvas, name, { flush = false } = {}) {
  const rows = PORTRAITS[name];
  canvas.width = 24; canvas.height = 24;
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, 24, 24);
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === '.') return;
    g.fillStyle = ch === 'P' ? plaid(x, y) : PAL[ch];
    g.fillRect(x, y, 1, 1);
  }));
  if (flush) {   // rosy cheeks after a win
    g.fillStyle = 'rgba(232,96,74,0.6)';
    if (name === 'wood') { g.fillRect(6, 12, 2, 1); g.fillRect(16, 12, 2, 1); }
    else { g.fillRect(8, 12, 2, 1); g.fillRect(16, 12, 2, 1); }
  }
  return canvas;
}

// Icons on a 12×12 grid: '#' is currentColor, '+' a translucent accent, 'o' a dark outline.
const ICONS = {
  home: [
    '............',
    '.....##.....',
    '....####....',
    '...######...',
    '..########..',
    '.##########.',
    '..########..',
    '..###..###..',
    '..###..###..',
    '..###..###..',
    '..###..###..',
    '............'],
  menu: [
    '............',
    '............',
    '.##########.',
    '.##########.',
    '............',
    '.##########.',
    '.##########.',
    '............',
    '.##########.',
    '.##########.',
    '............',
    '............'],
  swap: [
    '............',
    '.......#....',
    '.......##...',
    '..########..',
    '.......##...',
    '.......#....',
    '....#.......',
    '...##.......',
    '..########..',
    '...##.......',
    '....#.......',
    '............'],
  undo: [
    '............',
    '...#........',
    '..##........',
    '.########...',
    '..##....##..',
    '...#.....##.',
    '..........#.',
    '..........#.',
    '.........##.',
    '...#######..',
    '............',
    '............'],
  hint: [
    '....####....',
    '.....##.....',
    '...######...',
    '..#......#..',
    '..#.++++.#..',
    '..#.++++.#..',
    '..#.++++.#..',
    '..#......#..',
    '...######...',
    '....####....',
    '............',
    '............'],
  heat: [
    '............',
    '....++++....',
    '...++++++...',
    '..+++##+++..',
    '.+++####+++.',
    '.++######++.',
    '.++######++.',
    '.+++####+++.',
    '..+++##+++..',
    '...++++++...',
    '....++++....',
    '............'],
  flag: [
    '............',
    '.##.........',
    '.########...',
    '.#########..',
    '.##########.',
    '.#########..',
    '.########...',
    '.##.........',
    '.##.........',
    '.##.........',
    '.##.........',
    '............'],
  ledger: [
    '............',
    '.####..####.',
    '.#+++##+++#.',
    '.#+##++##+#.',
    '.#+++##+++#.',
    '.#+##++##+#.',
    '.#+++##+++#.',
    '.#+##++##+#.',
    '.#+++##+++#.',
    '.####..####.',
    '............',
    '............'],
  eye: [
    '............',
    '............',
    '....####....',
    '..##++++##..',
    '.#++####++#.',
    '#++##..##++#',
    '.#++####++#.',
    '..##++++##..',
    '....####....',
    '............',
    '............',
    '............'],
  sound: [
    '............',
    '....#.......',
    '...##....#..',
    '####+..#..#.',
    '####+...#.#.',
    '####+...#.#.',
    '####+..#..#.',
    '...##....#..',
    '....#.......',
    '............',
    '............',
    '............'],
  mute: [
    '............',
    '....#.......',
    '...##.......',
    '####+.#...#.',
    '####+..#.#..',
    '####+...#...',
    '####+..#.#..',
    '...##.#...#.',
    '....#.......',
    '............',
    '............',
    '............'],
  close: [
    '............',
    '.##......##.',
    '.###....###.',
    '..###..###..',
    '...######...',
    '....####....',
    '....####....',
    '...######...',
    '..###..###..',
    '.###....###.',
    '.##......##.',
    '............'],
  first: [
    '............',
    '............',
    '.##....#..#.',
    '.##...##.##.',
    '.##..######.',
    '.##.#######.',
    '.##..######.',
    '.##...##.##.',
    '.##....#..#.',
    '............',
    '............',
    '............'],
  prev: [
    '............',
    '............',
    '.......##...',
    '......###...',
    '.....####...',
    '....#####...',
    '.....####...',
    '......###...',
    '.......##...',
    '............',
    '............',
    '............'],
  next: [
    '............',
    '............',
    '...##.......',
    '...###......',
    '...####.....',
    '...#####....',
    '...####.....',
    '...###......',
    '...##.......',
    '............',
    '............',
    '............'],
  last: [
    '............',
    '............',
    '.#..#....##.',
    '.##.##...##.',
    '.######..##.',
    '.#######.##.',
    '.######..##.',
    '.##.##...##.',
    '.#..#....##.',
    '............',
    '............',
    '............'],
  play: [
    '............',
    '............',
    '...##.......',
    '...####.....',
    '...######...',
    '...#######..',
    '...######...',
    '...####.....',
    '...##.......',
    '............',
    '............',
    '............'],
  book: [
    '............',
    '............',
    '.####..####.',
    '.#+++##+++#.',
    '.#+++##+++#.',
    '.#+++##+++#.',
    '.#+++##+++#.',
    '.#+++##+++#.',
    '.####..####.',
    '.....##.....',
    '............',
    '............'],
  glass: [
    '............',
    '.##########.',
    '..#++++++#..',
    '..#++++++#..',
    '...#++++#...',
    '....#++#....',
    '....#..#....',
    '...#.++.#...',
    '..#.++++.#..',
    '.##########.',
    '............',
    '............'],
  gear: [
    '............',
    '.....##.....',
    '..#.####.#..',
    '..########..',
    '...##++##...',
    '.###+..+###.',
    '.###+..+###.',
    '...##++##...',
    '..########..',
    '..#.####.#..',
    '.....##.....',
    '............'],
};

ICONS.pause = [
  '............',
  '............',
  '..###..###..',
  '..###..###..',
  '..###..###..',
  '..###..###..',
  '..###..###..',
  '..###..###..',
  '..###..###..',
  '..###..###..',
  '............',
  '............'];
ICONS['zoom-in'] = [
  '............',
  '...####.....',
  '..#....#....',
  '.#..##..#...',
  '.#.####.#...',
  '.#.####.#...',
  '.#..##..#...',
  '..#....#....',
  '...####.##..',
  '........###.',
  '.........###',
  '..........#.'];
ICONS['zoom-out'] = [
  '............',
  '...####.....',
  '..#....#....',
  '.#......#...',
  '.#.####.#...',
  '.#.####.#...',
  '.#......#...',
  '..#....#....',
  '...####.##..',
  '........###.',
  '.........###',
  '..........#.'];
ICONS.fit = [
  '............',
  '.###....###.',
  '.#........#.',
  '.#........#.',
  '.....++.....',
  '....++++....',
  '....++++....',
  '.....++.....',
  '.#........#.',
  '.#........#.',
  '.###....###.',
  '............'];
ICONS['pace-slow'] = [
  '............',
  '............',
  '....#.......',
  '....##......',
  '.....##.....',
  '......##....',
  '......##....',
  '.....##.....',
  '....##......',
  '....#.......',
  '............',
  '............'];
ICONS['pace-fast'] = [
  '............',
  '............',
  '#...#...#...',
  '##..##..##..',
  '.##..##..##.',
  '..##..##..##',
  '..##..##..##',
  '.##..##..##.',
  '##..##..##..',
  '#...#...#...',
  '............',
  '............'];
// a crown: claiming a game the other player walked away from
ICONS.crown = [
  '............',
  '............',
  '.#...##...#.',
  '.##..##..##.',
  '.###.##.###.',
  '.##########.',
  '.##########.',
  '.#+##++##+#.',
  '.##########.',
  '..########..',
  '............',
  '............'];
ICONS['pace-normal'] = [
  '............',
  '............',
  '.#....#.....',
  '.##...##....',
  '..##...##...',
  '...##...##..',
  '...##...##..',
  '..##...##...',
  '.##...##....',
  '.#....#.....',
  '............',
  '............'];

// An icon as inline SVG: crisp pixels that scale with the font size.
export function icon(name) {
  const rows = ICONS[name];
  if (!rows) return '';
  let main = '', accent = '', dark = '';
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    const r = `M${x} ${y}h1v1h-1z`;
    if (ch === '#') main += r;
    else if (ch === '+') accent += r;
    else if (ch === 'o') dark += r;
  }));
  return `<svg class="px-icon" viewBox="0 0 12 12" aria-hidden="true" focusable="false" shape-rendering="crispEdges">` +
    `<path d="${main}" fill="currentColor"/>` +
    (accent ? `<path d="${accent}" fill="currentColor" fill-opacity="0.4"/>` : '') +
    (dark ? `<path d="${dark}" fill="#24150c"/>` : '') + `</svg>`;
}

// Small inline marks for text: a log end and a dressed stone.
const MARKS = {
  wood: [
    '..kkkkkk..',
    '.khhhhhhk.',
    'khHHHHHHhk',
    'khHhhhhHhk',
    'khHhHHhHhk',
    'khHhhhhHhk',
    'khHHHHHHhk',
    '.khhhhhhk.',
    '..kkkkkk..',
  ],
  stone: [
    'kkkkkkkkkk',
    'kvvvvvvvuk',
    'kvuuuuuuUk',
    'kvuuuuuuUk',
    'kvuuuuuuUk',
    'kvuuuuuuUk',
    'kvuuuuuuUk',
    'kuUUUUUUUk',
    'kkkkkkkkkk',
  ],
};
export function mark(name) {
  const rows = MARKS[name];
  let paths = {};
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === '.') return;
    (paths[ch] ||= []).push(`M${x} ${y}h1v1h-1z`);
  }));
  const body = Object.entries(paths).map(([ch, d]) => `<path d="${d.join('')}" fill="${PAL[ch]}"/>`).join('');
  return `<svg class="px-mark" viewBox="0 0 10 9" aria-hidden="true" focusable="false" shape-rendering="crispEdges">${body}</svg>`;
}

// Crossed axe and mason's hammer, for the title board.
const EMBLEM = [
  '......kMk.............',
  '.....kMMmk............',
  '....kMMmmmk....k......',
  '...kMMmmmk....kAkk....',
  '..kMMmmmk....kAAAAk...',
  '.kMMmmmHHk..kAAAAAAk..',
  '..kmmmkHhHkkHhAAAAAak.',
  '...kmk.kHHhhhHkAAAaak.',
  '....k...khhHhkkAAaak..',
  '........kHhhHk.kaak...',
  '.......khhHHHhk.kk....',
  '......khHhkkhHHk......',
  '.....kHhhk..kHhHk.....',
  '....khhHk....kHHhk....',
  '...khHhk......khHHk...',
  '..kHhhk........kHhHk..',
  '..khHk..........kHHk..',
  '...kk............kk...',
];
export function drawEmblem(canvas) {
  canvas.width = EMBLEM[0].length; canvas.height = EMBLEM.length;
  const g = canvas.getContext('2d');
  const pal = { ...PAL, a: '#e9eef2', A: '#9aa8b2' };
  EMBLEM.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === '.') return;
    g.fillStyle = pal[ch];
    g.fillRect(x, y, 1, 1);
  }));
  return canvas;
}

// ---- marks: the emblem for beating the computer unaided (marks.js keeps the ranks) -------------
// A hex seal. Its metal is the best rank held anywhere: bronze for the Apprentice, silver for the
// Journeyman, gold for the Master. It grows with the largest board won on: a plain token (7×7), a
// rimmed seal (9×9), crossed axe and mason's hammer behind it (11×11), and a pine wreath (13×13).
// Across its face runs a band of gems, one for each board up to the largest, smallest first, each in
// its own rank's colour (amber, moonstone, topaz), or an empty setting for a board not yet won.
const METAL = [null,
  { L: '#f3c08e', M: '#c98448', D: '#8a4f24', e: '#5f3416' },
  { L: '#f7f9fb', M: '#c3cdd3', D: '#7d8991', e: '#535e66' },
  { L: '#fff2ad', M: '#e9bb3c', D: '#a9771a', e: '#6e4b0d' },
];
export const GEM = [
  { b: '#4c3422', h: '#5e4430', s: '#2c1b10' },     // an empty setting: a board not yet won
  { b: '#e8893f', h: '#ffd3a2', s: '#9c4c1a' },     // amber
  { b: '#d6e4ee', h: '#ffffff', s: '#8193a1' },     // moonstone
  { b: '#ffc629', h: '#fff8cf', s: '#b8840a' },     // topaz
];
const SETTING = '#26160c';
const SEAL = [   // by the largest board won on: width (3, 7, 11 or 15: a three-pixel point) and rows at full width
  { w: 7, full: 5 },
  { w: 11, full: 6 },
  { w: 11, full: 6 },
  { w: 15, full: 7 },
];
// The frame, behind the seal: an axe's head (top left) and a mason's hammer's (top right) on crossed
// handles, and from 13×13 two pine boughs round the seal's lower half, tied below it. Outlined after.
const AXE = ['.aa.', 'aaAA', '.aAA', '..Ah'];
const HAMMER = ['.iiI', 'iiII', 'hIII', '.II.'];
const FRAME_PAL = { k: '#24150c', a: '#eef2f5', A: '#9aa8b2', i: '#b4bdc3', I: '#69737a', h: '#b07a48', H: '#6e4524', g: '#76b553', G: '#3f7330', t: '#c08a52', T: '#7a4c26' };

// The emblem as pixels: { w, h, px, gems } with a colour (or null) for each pixel, row by row,
// cropped to what is drawn, and where each gem sits.
export function markArt(tier) {
  const S = SEAL[tier.size], P = 5;
  const half = (S.w - 1) / 2, slope = Math.floor(half / 2), sh = slope * 2 + S.full;
  const W = S.w + 2 * P, H = sh + 2 * P, cx = P + half, top = P, mid = top + (sh - 1) / 2;
  let px = new Array(W * H).fill(null);
  const set = (x, y, c) => { if (x >= 0 && y >= 0 && x < W && y < H && c) px[y * W + x] = c; };
  const stamp = (rows, x0, y0) => rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '.') set(x0 + x, y0 + y, FRAME_PAL[ch]); }));
  // the seal's outline: its half-width on each row, 2 across for each 1 down on the slopes
  const hw = [];
  for (let i = 0; i < slope; i++) hw.push(half % 2 + 2 * i);
  for (let i = 0; i < S.full; i++) hw.push(half);
  for (let i = slope - 1; i >= 0; i--) hw.push(hw[i]);
  const inSeal = (x, y) => { const r = y - top; return r >= 0 && r < sh && Math.abs(x - cx) <= hw[r]; };
  // the frame behind, then a dark outline round all of it
  if (tier.size >= 2) {
    const m0 = Math.round(mid);
    for (let t = tier.size >= 3 ? 1 : -(half - 1); t <= half; t++) {   // under the wreath, only their tops
      set(cx - t, m0 - t, FRAME_PAL.h); set(cx - t + 1, m0 - t, FRAME_PAL.H);
      set(cx + t, m0 - t, FRAME_PAL.h); set(cx + t - 1, m0 - t, FRAME_PAL.H);
    }
    stamp(AXE, cx - half - 3, m0 - half - 3);
    stamp(HAMMER, cx + half, m0 - half - 3);
  }
  if (tier.size >= 3) {
    const rx = half + 1.7, ry = sh / 2 + 1.1;
    for (const sd of [-1, 1]) {
      let k = 0;
      for (let a = -0.25; a <= 1.38; a += 0.13, k++) {   // from beside the seal's middle round to below it
        const c = Math.cos(a), sn = Math.sin(a);
        set(Math.round(cx + sd * c * rx), Math.round(mid + sn * ry), FRAME_PAL.G);
        set(Math.round(cx + sd * c * (rx + 1.2)), Math.round(mid + sn * (ry + 1.2) - (k % 2)), k % 2 ? FRAME_PAL.g : FRAME_PAL.G);
        if (k % 2 === 0) set(Math.round(cx + sd * c * (rx + 0.6)), Math.round(mid + sn * (ry + 0.6) - 1), FRAME_PAL.g);
      }
    }
    const by = top + sh;
    set(cx - 1, by, FRAME_PAL.t); set(cx, by, FRAME_PAL.T); set(cx + 1, by, FRAME_PAL.t);
    set(cx - 1, by + 1, FRAME_PAL.T); set(cx + 1, by + 1, FRAME_PAL.T);
  }
  const framed = px.slice();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (framed[y * W + x] || inSeal(x, y)) continue;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const X = x + dx, Y = y + dy; return X >= 0 && Y >= 0 && X < W && Y < H && framed[Y * W + X]; })) px[y * W + x] = FRAME_PAL.k;
  }
  // the seal: outline, a bevel lit from the top left, an engraved line inside the rim, the face
  const m = METAL[tier.metal], depth = new Map();
  const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
  for (let y = top; y < top + sh; y++) for (let x = cx - half; x <= cx + half; x++) {
    if (!inSeal(x, y)) continue;
    let d = 0;
    while (d < 4 && N8.every(([dx, dy]) => inSeal(x + dx * (d + 1), y + dy * (d + 1)))) d++;
    depth.set(y * W + x, d);
  }
  for (const [i, d] of depth) {
    const x = i % W, y = (i - x) / W, lit = (x - cx) * 0.5 + (y - mid);
    let c;
    if (d === 0) c = FRAME_PAL.k;
    else if (d === 1) c = lit < -0.5 ? m.L : lit > 0.5 ? m.D : m.M;
    else if (d === 2 && tier.size >= 1) c = lit < -0.5 ? m.D : lit > 0.5 ? m.L : m.e;
    else c = m.M;
    px[i] = c;
  }
  // the band of gems, two pixels square, across the middle of the face, in a dark setting
  const n = tier.gems.length, gx = cx - Math.floor((n * 3 - 1) / 2), gy = Math.floor(mid);
  if (n > 1) tier.gems.forEach((r, k) => {   // (a lone gem sits straight in the metal)
    const x = gx + k * 3;
    for (let dy = -1; dy <= 2; dy++) for (let dx = -1; dx <= 2; dx++) if (depth.get((gy + dy) * W + x + dx) >= 1 && (Math.abs(dx - 0.5) < 1 || Math.abs(dy - 0.5) < 1)) set(x + dx, gy + dy, SETTING);
  });
  tier.gems.forEach((r, k) => {
    const g = GEM[r], x = gx + k * 3;
    set(x, gy, g.h); set(x + 1, gy, g.b); set(x, gy + 1, g.b); set(x + 1, gy + 1, g.s);
  });
  // crop to what was drawn
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  px.forEach((c, i) => { if (!c) return; const x = i % W, y = (i - x) / W; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); });
  const w = x1 - x0 + 1, h = y1 - y0 + 1, out = new Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y * w + x] = px[(y + y0) * W + x + x0];
  return { w, h, px: out, gems: tier.gems.map((r, k) => [gx + k * 3 - x0, gy - y0]) };   // each gem's top-left pixel
}

// Draw the emblem crisply: `k` device pixels for each of its pixels.
export function drawMark(canvas, tier, k = 2) {
  const art = markArt(tier);
  canvas.width = art.w * k; canvas.height = art.h * k;
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, canvas.width, canvas.height);
  art.px.forEach((c, i) => { if (c) { g.fillStyle = c; g.fillRect((i % art.w) * k, Math.floor(i / art.w) * k, k, k); } });
  return art;
}
