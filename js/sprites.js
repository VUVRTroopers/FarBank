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
    ".....ksBBsssssBBssk.khk.",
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
    if (name === 'wood') { g.fillRect(6, 12, 2, 1); g.fillRect(15, 12, 2, 1); }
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
