// Hand-made pixel art: the two portraits, the toolbar icons and the title emblem.

import { tradeOf, stepOf } from './levels.js';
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
  solo: [
    '............',
    '....####....',
    '...######...',
    '...######...',
    '...######...',
    '....####....',
    '............',
    '..########..',
    '.##########.',
    '.##########.',
    '.##########.',
    '............'],
  duo: [
    '............',
    '..###..++...',
    '.#####.+++..',
    '.#####.+++..',
    '.#####.+++..',
    '..###..++...',
    '............',
    '.#####.+++..',
    '#######.+++.',
    '#######.+++.',
    '#######.+++.',
    '............'],
  globe: [
    '....####....',
    '..##.##.##..',
    '.#..#..#..#.',
    '.#..#..#..#.',
    '############',
    '#...#..#...#',
    '#...#..#...#',
    '############',
    '.#..#..#..#.',
    '.#..#..#..#.',
    '..##.##.##..',
    '....####....'],
  die: [
    '............',
    '.##########.',
    '.#..####..#.',
    '.#..####..#.',
    '.##########.',
    '.####..####.',
    '.####..####.',
    '.##########.',
    '.#..####..#.',
    '.#..####..#.',
    '.##########.',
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
  puzzle: [
    '............',
    '....###.....',
    '....###.....',
    '.#########..',
    '.#########..',
    '.##########.',
    '...#########',
    '.##########.',
    '.#########..',
    '.#########..',
    '.#########..',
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

// a finished game: keep it (down into a tray), send it (one point joined to two), open one (a folder)
ICONS.save = [
  '............',
  '.....##.....',
  '.....##.....',
  '.....##.....',
  '...######...',
  '....####....',
  '.....##.....',
  '.#........#.',
  '.#........#.',
  '.##########.',
  '.##########.',
  '............'];
ICONS.share = [
  '............',
  '........##..',
  '.......####.',
  '......+####.',
  '..##.++.##..',
  '.####+......',
  '.####+......',
  '..##.++.##..',
  '......+####.',
  '.......####.',
  '........##..',
  '............'];
ICONS.open = [
  '............',
  '.####.......',
  '.######.....',
  '.##########.',
  '.####oo####.',
  '.###oooo###.',
  '.##oooooo##.',
  '.####oo####.',
  '.####oo####.',
  '.####oo####.',
  '.##########.',
  '............'];
ICONS.check = [
  '............',
  '............',
  '..........#.',
  '.........##.',
  '........##..',
  '.#.....##...',
  '.##...##....',
  '..##.##.....',
  '...###......',
  '....#.......',
  '............',
  '............'];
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

// The tip jar in the menu: an enamel camp mug of coffee. Its steam is two wisps, seen through a window
// STEAM_H rows high, that repeat every STEAM.length rows: style.css lifts them a pixel at a time, for ever.
const MUG = [
  '..kkkkkkkkk.....',
  '.kccccccccck....',
  '.kcbbBBBbbckkk..',
  '.kLcccccccDkRRk.',
  '.kLRRRRRRRDkkkRk',
  '.kLRRRRRRRDk.kRk',
  '.kLRRRRRRRDk.kDk',
  '.kRRRRRRRRDkkDDk',
  '.kRRRRRRRDDkDDk.',
  '.kRRRRRRDDDkkk..',
  '..kkkkkkkkk.....',
];
const MUG_PAL = { k: '#24150c', c: '#f8ecd2', b: '#3b1f10', B: '#6e4021', L: '#e8735a', R: '#c23b25', D: '#8c2417' };
const STEAM = ['.#..', '##..', '#...', '##..', '.##.', '..#.', '.##.', '....'], STEAM_H = 11;
export function mug() {
  const paths = {}, n = STEAM.length;
  MUG.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '.') (paths[ch] ||= []).push(`M${x} ${y}h1v1h-1z`); }));
  const body = Object.entries(paths).map(([ch, d]) => `<path d="${d.join('')}" fill="${MUG_PAL[ch]}"/>`).join('');
  let steam = '';
  for (let y = 0; y < n + STEAM_H; y++) for (const [at, late] of [[2, 0], [6, 3]])
    [...STEAM[(y + late) % n]].forEach((ch, x) => { if (ch === '#') steam += `M${at + x} ${y}h1v1h-1z`; });
  const svg = (cls, h, inner) => `<svg class="${cls}" viewBox="0 0 16 ${h}" aria-hidden="true" focusable="false" shape-rendering="crispEdges">${inner}</svg>`;
  return svg('steam', STEAM_H, `<path d="${steam}" fill="currentColor"/>`) + svg('mug', MUG.length, body);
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
// Read it from across the table. Its form is the trade of the toughest computer beaten: a plain wooden
// token for an Apprentice, copper over crossed axe and mason's hammer for a Journeyman, silver with the
// tools raised over a sprig of pine for a Foreman, gold in a full pine wreath for the Master. One, two or
// three gems tell the step within the trade; the Master's is a single great one. Their colour is the
// largest board that computer was beaten on: amber for 7×7, emerald for 9×9, aquamarine for 11×11 and
// amethyst for 13×13, where the Master's also gets a star.
const METAL = [null,
  { L: '#c98f56', M: '#9a6536', D: '#6b3f1c', S: '#43260f' },
  { L: '#f7b98a', M: '#c4683a', D: '#84391c', S: '#4c1e0d' },
  { L: '#f7f9fb', M: '#b9c4cc', D: '#7d8991', S: '#46515a' },
  { L: '#fff2ad', M: '#e9b83a', D: '#a9771a', S: '#6a450a' },
];
// Light, base, deep, shadow. None is either side's red or blue, and neighbours differ in tone as well as
// colour (the emerald dark, the aquamarine pale), so they can be told apart on a dim or warm screen.
const GEM = [
  ['#fff0c4', '#ffb347', '#e8862c', '#a9551a'],     // amber
  ['#8fe8b0', '#12934f', '#0a6438', '#053d24'],     // emerald
  ['#e4fbff', '#92dfff', '#3fa6ec', '#175a90'],     // aquamarine
  ['#f3e0ff', '#b46fee', '#8440c4', '#4f2183'],     // amethyst
];
// Hexagons as half-widths, row by row: the seal, and the gem for each board.
const SEAL = [1, 3, 5, 6, 6, 6, 6, 6, 6, 6, 6, 5, 3, 1];
// How the gems are cut and set for each step, as rows of pixels: light, base, deep and shadow.
const GEMS = [
  ['..0011..', '.001111.', '00111112', '00111112', '01111122', '01111122', '11111222', '11112222', '.112223.', '..2233..'],
  ['..00..', '.0011.', '001112', '011112', '011122', '111223', '.1223.', '..23..'],
  ['.0....0.', '001..001', '011..011', '012..012', '112..112', '123..123', '.2....2.'],
  ['...00...', '..0011..', '..0112..', '...12...', '.0....0.', '001..001', '012..012', '122..122', '.2....2.'],
];
const AXE = ['.aa..', 'aaaA.', 'aaAA.', '.AAhH', '...hh'];
const HAMMER = ['..iiI', '.iiII', '.iIII', 'HhII.', 'hh...'];
const HAFT = ['...hH', '..hH.', '.hH..', 'hH...'];
const BOUGH = ['.g.', 'gG.', '.Gg', 'g.G', 'gGG', '.GG', 'g.G', 'gGGG', '.GGGG', 'g..GGG', '.gGGGGGGtT', '...g.g.t'];   // the left one
const SPRIG = BOUGH.slice(6);       // its lower half
const STAR = ['..yy..', 'yyYYyy', '.yYYy.', '.y..y.'];
const FRAME_PAL = { k: '#24150c', a: '#eef2f5', A: '#9aa8b2', i: '#b4bdc3', I: '#69737a', h: '#b07a48', H: '#6e4524', g: '#86c65c', G: '#3f7f38', t: '#d09a5c', T: '#7a4c26', y: '#fff2ad', Y: '#e9b83a' };
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// The emblem as pixels: { w, h, px, gem } with a colour (or null) for each pixel, row by row, cropped
// to what is drawn, and the middle of the gem. `level` is 1 to 10, `size` 0 to 3 (see tierOf); `bare`
// leaves out what frames the seal.
export function markArt({ level, size }, bare = false) {
  const trade = tradeOf(level), half = 6, sh = SEAL.length, ox = 4, oy = 5, W = 2 * (half + ox), H = sh + 8, cx = ox + half;
  const px = new Array(W * H).fill(null);
  const set = (x, y, c) => { if (x >= 0 && y >= 0 && x < W && y < H && c) px[y * W + x] = c; };
  const stamp = (rows, x0, y0, flip) => rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '.') set(flip ? W - 1 - x0 - x : x0 + x, y0 + y, FRAME_PAL[ch]); }));
  const seal = (x, y) => { const r = SEAL[y - oy]; return r !== undefined && Math.abs(x + 0.5 - cx) < r; };
  const inside = (x, y) => seal(x, y) && N4.every(([a, b]) => seal(x + a, y + b));      // within its dark outline
  // what frames the seal, then a dark outline round all of it
  if (trade >= 2 && !bare) { stamp(AXE, 1, oy - 3); stamp(HAMMER, W - 6, oy - 3); }
  if (trade === 2 && !bare) { stamp(HAFT, 2, oy + 11); stamp(HAFT, 2, oy + 11, true); }
  if (trade === 3 && !bare) { stamp(SPRIG, 0, oy + 10); stamp(SPRIG, 0, oy + 10, true); }
  if (trade === 4 && !bare) { stamp(BOUGH, 0, oy + 4); stamp(BOUGH, 0, oy + 4, true); }
  if (trade === 4 && size === 3 && !bare) stamp(STAR, cx - 3, 0);
  const framed = px.slice();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (framed[y * W + x] || seal(x, y)) continue;
    if (N4.some(([a, b]) => { const X = x + a, Y = y + b; return X >= 0 && Y >= 0 && X < W && Y < H && framed[Y * W + X]; })) set(x, y, FRAME_PAL.k);
  }
  // the seal: its outline, a rim lit from the top left, a plain face, and the gem sunk into it
  const m = METAL[trade], rows = GEMS[stepOf(level)], gx = cx - rows[0].length / 2, gy = oy + Math.floor((sh - rows.length) / 2);
  const gem = (x, y) => GEM[size][rows[y - gy]?.[x - gx]];
  for (let y = oy; y < oy + sh; y++) for (let x = ox; x < ox + 2 * half; x++) {
    if (!seal(x, y)) continue;
    const lit = (x + 0.5 - cx) * 0.6 + (y + 0.5 - oy - sh / 2);
    set(x, y, !inside(x, y) ? FRAME_PAL.k
      : gem(x, y) ? gem(x, y)
      : !N4.every(([a, b]) => inside(x + a, y + b)) ? (lit < -0.6 ? m.L : lit > 0.6 ? m.D : m.M)
      : N4.some(([a, b]) => gem(x + a, y + b)) ? m.S : m.M);
  }
  // crop to what was drawn
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  px.forEach((c, i) => { if (!c) return; const x = i % W, y = (i - x) / W; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); });
  const w = x1 - x0 + 1, h = y1 - y0 + 1, out = new Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y * w + x] = px[(y + y0) * W + x + x0];
  return { w, h, px: out, gem: [cx - x0, oy + sh / 2 - y0] };
}

// A peg for the menu's rails, the shape of a crest's seal, with a number cut into it ('0' is no limit):
// parchment, or timber once chosen. The number is part of the picture, so a browser that recolours the
// page's words leaves the two in step.
const WIDE = { 0: ['.##..##.', '#..##..#', '#..##..#', '.##..##.'], 5: ['####', '#...', '###.', '...#', '...#', '###.'], 7: ['####', '...#', '..#.', '..#.', '.#..', '.#..'], 9: ['.##.', '#..#', '#..#', '.###', '...#', '.##.'] };
const NARROW = { 0: ['.#.', '#.#', '#.#', '#.#', '#.#', '.#.'], 1: ['.#.', '##.', '.#.', '.#.', '.#.', '###'], 2: ['##.', '..#', '..#', '.#.', '#..', '###'], 3: ['##.', '..#', '.#.', '..#', '..#', '##.'] };
const PEG = { off: { k: '#8a6b42', L: '#fff6de', M: '#ecdcb6', D: '#cdb383', t: '#5a3820' }, on: { k: '#24150c', L: '#a9743f', M: '#6b4326', D: '#43280f', t: '#f6ead0' } };
export function pegArt(on, number) {
  const c = PEG[on ? 'on' : 'off'], w = 12, h = SEAL.length, px = new Array(w * h).fill(null);
  const seal = (x, y) => SEAL[y] !== undefined && Math.abs(x + 0.5 - 6) < SEAL[y];
  const inside = (x, y) => seal(x, y) && N4.every(([a, b]) => seal(x + a, y + b));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!seal(x, y)) continue;
    const lit = (x + 0.5 - 6) * 0.6 + (y + 0.5 - h / 2);
    px[y * w + x] = !inside(x, y) ? c.k : N4.every(([a, b]) => inside(x + a, y + b)) ? c.M : lit < -0.6 ? c.L : lit > 0.6 ? c.D : c.M;
  }
  const face = WIDE[number] || NARROW[number[0]].map((row, y) => `${row}..${NARROW[number[1]][y]}`);
  face.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '#') px[(y + (h - face.length) / 2) * w + x + (w - row.length) / 2] = c.t; }));
  return { w, h, px };
}

// ---- training: the trail up the gorge, and Roman numerals cut into its pegs --------------------------

const NUMERALS = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
const numeral = grade => NUMERALS[grade] || '';
const NICK = { I: ['#', '#', '#', '#', '#'], V: ['#.#', '#.#', '#.#', '#.#', '.#.'], X: ['#.#', '#.#', '.#.', '#.#', '#.#'] };
const spell = (face, grade) => face.I.map((_, y) => [...numeral(grade)].map(c => face[c][y]).join('.'));

// The trail: ten stops from the river to the summit, trodden as far as the one chosen, where a flag flies.
const STOPS = [[4, 23], [11, 22], [18, 21], [25, 20], [23, 17], [17, 16], [11, 15], [14, 12], [20, 10], [17, 6]];
export function climbArt(grade) {
  const w = 32, h = 26, px = new Array(w * h).fill(null), set = (x, y, c) => { if (x >= 0 && y >= 0 && x < w && y < h) px[y * w + x] = c; };
  // the hill, wider and wider down to the river, with a shoulder on its left
  const CRAG = [0, 0, 1, 0, 0, -1, 0, 1, 1, 0, -1, 0, 0], jut = y => (y > 5 && y < 18 ? CRAG[y % CRAG.length] : 0);
  const left = y => Math.round(16 - (y - 4) * 0.68) + jut(y), right = y => Math.round(18 + (y - 4) * 0.64) + jut(y + 4);
  const hill = (x, y) => y >= 4 && y < 25 && x >= left(y) && x <= right(y);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!hill(x, y)) continue;
    const rim = !N4.every(([a, b]) => hill(x + a, y + b)), lit = (x - left(y)) / (right(y) - left(y)), speck = (x * 7 + y * 5 + (x * y) % 5) % 9 === 0;
    const grass = y > 17 + ((x * 3) % 5 < 2 ? 1 : 0);
    set(x, y, rim ? '#24150c' : y > 22 && x < 9 ? (speck ? '#7fd0d8' : '#3f97a8')
      : grass ? (lit < 0.3 ? '#a3bd58' : lit < 0.7 ? '#86a544' : '#66853a') : lit < 0.34 ? (speck ? '#cdbf9f' : '#dccfae') : lit < 0.68 ? (speck ? '#a89878' : '#bfae8b') : speck ? '#8a7a5e' : '#9b8a69');
  }
  // the way up: what is walked in white, the rest a dotted line
  for (let k = 1; k < STOPS.length; k++) {
    const [x0, y0] = STOPS[k - 1], [x1, y1] = STOPS[k], m = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)), walked = k < grade;
    for (let i = 0; i <= m; i++) if (walked || i % 3 === 1) set(Math.round(x0 + (x1 - x0) * i / m), Math.round(y0 + (y1 - y0) * i / m), walked ? '#fff6dc' : '#5a4a34');
  }
  const [fx, fy] = STOPS[grade - 1], gold = grade === STOPS.length;
  for (let i = 0; i < 7; i++) set(fx, fy - i, '#24150c');
  for (let j = 0; j < 4; j++) for (let i = 1; i <= 6 - Math.abs(1.5 - j) * 1.4; i++) set(fx + i, fy - 6 + j, gold ? (j < 2 ? '#ffe08a' : '#f0a92e') : j < 2 ? '#e2573f' : '#a8301f');
  return { w, h, px };
}
export function numeralPeg(on, grade) {
  const c = PEG[on ? 'on' : 'off'], cut = [2, 4, 6, 7, 7, 7, 7, 7, 7, 7, 6, 4, 2], w = 14, h = cut.length, px = new Array(w * h).fill(null), rows = spell(NICK, grade);
  const seal = (x, y) => cut[y] !== undefined && Math.abs(x + 0.5 - 7) < cut[y];
  const x0 = Math.ceil((w - rows[0].length) / 2);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!seal(x, y)) continue;
    const rim = !N4.every(([a, b]) => seal(x + a, y + b)), lit = (x + 0.5 - 7) * 0.6 + (y + 0.5 - h / 2);
    px[y * w + x] = rim ? c.k : rows[y - 4]?.[x - x0] === '#' ? c.t : N4.every(([a, b]) => seal(x + 2 * a, y + 2 * b)) ? c.M : lit < -0.6 ? c.L : lit > 0.6 ? c.D : c.M;
  }
  return { w, h, px };
}

// A move to find in a puzzle: a hollow in the plank, filled once it is found. 'best' in gold, 'strong' in
// silver, 'late' (found after a miss or a nudge) in plain wood, and 'shown' keeps its hollow round a stud.
const PIP = {
  open: ['#24150c', '#3b2414', '#3b2414', '#4a2e1a'], best: ['#24150c', '#fff0b0', '#ffc94a', '#c98a1e'], strong: ['#24150c', '#ffffff', '#c9d3da', '#8795a0'],
  late: ['#24150c', '#dca46c', '#b07a48', '#7a4f2c'], shown: ['#24150c', '#3b2414', '#3b2414', '#4a2e1a'],
};
export function pipArt(state) {
  const cut = [1, 3, 4, 4, 4, 4, 4, 3, 1], w = 8, h = cut.length, [k, L, M, D] = PIP[state], px = [];
  const on = (x, y) => cut[y] !== undefined && Math.abs(x + 0.5 - 4) < cut[y];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const rim = !N4.every(([a, b]) => on(x + a, y + b)), lit = (x + 0.5 - 4) * 0.6 + (y + 0.5 - h / 2);
    px.push(!on(x, y) ? null : rim ? k : state === 'shown' && Math.abs(x - 3.5) < 1 && Math.abs(y - 4) < 1.5 ? '#dca46c' : lit < -1.4 ? L : lit > 1.6 ? D : M);
  }
  return { w, h, px };
}

// A level of the computer's not chosen on the menu's rail: a stud of its trade's metal, the Master's larger.
export function studArt(level) {
  const m = METAL[tradeOf(level)], cut = tradeOf(level) === 4 ? [2, 4, 5, 5, 5, 5, 5, 5, 4, 2] : [1, 3, 4, 4, 4, 4, 3, 1], w = 2 * Math.max(...cut), h = cut.length, px = [];
  const on = (x, y) => cut[y] !== undefined && Math.abs(x + 0.5 - w / 2) < cut[y];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const lit = (x + 0.5 - w / 2) * 0.6 + (y + 0.5 - h / 2);
    px.push(!on(x, y) ? null : !N4.every(([a, b]) => on(x + a, y + b)) ? m.S : lit < -1.2 ? m.L : lit > 1.6 ? m.D : m.M);
  }
  return { w, h, px };
}

// Draw it crisply: `k` device pixels for each of its pixels.
export function drawArt(canvas, art, k = 2) {
  canvas.width = art.w * k; canvas.height = art.h * k;
  const g = canvas.getContext('2d');
  art.px.forEach((c, i) => { if (c) { g.fillStyle = c; g.fillRect((i % art.w) * k, Math.floor(i / art.w) * k, k, k); } });
  return art;
}

// Draw art onto a canvas in whole device pixels, close to `u` css pixels for each of its own.
export function paintArt(canvas, art, u) {
  const dpr = window.devicePixelRatio || 1, k = Math.max(1, Math.round(u * dpr));
  drawArt(canvas, art, k);
  canvas.style.width = `${art.w * k / dpr}px`;
  canvas.style.height = `${art.h * k / dpr}px`;
  return { ...art, css: k / dpr };
}
