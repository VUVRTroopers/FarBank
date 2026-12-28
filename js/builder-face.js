// The two builders' portraits, in layers, so that a face can change and a cap, a head or an axe can move by a
// pixel or two: the Woodsman (red cap, brown beard, axe) and the Mason (blue cap, white beard, hammer). Each
// layer is a block of letters laid on the one before ('.' leaves what is there); COLOURS says what each letter
// is. LOOKS says which brows, eyes and mouth make up each expression. How they move is in builder-life.js.

export const SIZE = 24;

const COLOURS = {
  k: '#24150c', W: '#f1e3c6', r: '#c8382c', R: '#8f2219', w: '#e8604a', s: '#f2bd8d', S: '#d48e62', e: '#1a0f08',
  b: '#7a4422', B: '#55301a', h: '#a87445', H: '#6e4524', a: '#c9d2d8', A: '#7e8a93',
  u: '#3a6db5', U: '#234a85', v: '#5b8fd6', g: '#ece8e0', G: '#b9b3a8', c: '#34425e', C: '#222b3d', l: '#7a5a3a',
  m: '#9aa4ab', M: '#5f686e',
  E: '#fffaf0', d: '#6e2a20', f: '#e8785c', D: '#8f877b', i: '#5fb8e6',      // the white of an eye or a grin, a mouth, a flush, a deep fold, a drop of sweat
};

// The Woodsman's shirt.
const plaid = (x, y) => {
  const a = x % 4 === 0, b = y % 4 === 0;
  if (a && b) return '#2a1414';
  if (a || b) return '#62201b';
  return (x + y) % 4 === 2 ? '#d9544a' : '#c0392b';
};

const at = (x, y, ...rows) => [x, y, rows];
// The same thing on both sides of the face: `sum` is where a column and its mirror image add up to.
const pair = sum => (x, y, ...rows) => [at(x, y, ...rows), at(sum - x - rows[0].length + 1, y, ...rows.map(r => [...r].reverse().join('')))];

// ---- the Woodsman ---------------------------------------------------------------------------

const wp = pair(23);
const WOOD = {
  body: at(1, 18,
    '..kkkkkkkkkkkkkkkkkkk..',
    '.kPPPPPPPPPPPPPPPPPPPk.',
    'kPPPPPPPPPPPPPPPPPPPPPk',
    'kPPPPPPPPPPPPPPPPPPPkkk',
    'kPPPPPPPPPPPPPPPPPPPkkk',
    'kPPPPPPPPPPPPPPPPPPPkkk'),
  tool: at(18, 4,
    '..kkk.', '.kaaak', 'kaaaAk', 'kAaAAk', '..kHk.', ...Array(9).fill('..khk.'),
    '..khkk', '..shsk', '..shsk', '..khkk', ...Array(6).fill('...khk')),
  head: at(4, 7,
    '.kssssssssssssk',
    '.kssssssssssssk',
    '.kssssssssssssk',
    '.kssssssssssssk',
    '.ksssssssssssSk',
    'kSsssssSSssssSk',
    'kSbbssssssssbbk',
    '.kbbbbbssbbbbbk',
    '.kbbbbbbbbbbbbk',
    '..kbbbBbbBbbbk.',
    '...kbbbbbbbbk..',
    '....kbbbbbbk...',
    '.....kkbbkk....',
    '.......kk......'),
  cap: at(5, 1,
    '.....kkkk.....',
    '....kWWWWk....',
    '...kkkWWkkk...',
    '..krrrrrrrrk..',
    '.krrrrrrrrrrk.',
    'krrrrrrrrrrrrk',
    'kwwwwwwwwwwwwk',
    'kRRRRRRRRRRRRk'),
  brows: {
    rest: wp(8, 10, 'BB'),
    up: wp(8, 9, 'BB'),
    one: [at(8, 10, 'BB'), at(14, 9, 'BB')],
    firm: wp(7, 9, 'BB.', '.BB'),
    sad: [at(7, 9, '..B', 'BB.'), at(14, 9, 'B..', '.BB')],
  },
  eyes: {
    rest: [at(8, 11, 'ek'), at(14, 11, 'ek')],
    left: [at(8, 11, 'eE'), at(14, 11, 'eE')], right: [at(8, 11, 'Ee'), at(14, 11, 'Ee')],
    down: [...wp(8, 11, 'SS', 'ee')],
    shut: wp(8, 11, 'SS'),
    wide: [at(8, 10, 'EE', 'ee'), at(14, 10, 'EE', 'ee')],
    glad: wp(7, 10, '.e.', 'e.e'),
    wink: [at(8, 11, 'ek'), at(13, 10, '.e.', 'e.e')],
    hurt: wp(7, 10, 'ee.', '..e'),
  },
  mouth: {
    rest: [at(10, 13, 'BBBB'), at(9, 14, 'BBssBB')],
    smile: [at(8, 12, 'B......B'), at(8, 13, 'BBBBBBBB'), at(8, 14, 'bBssssBb'), at(10, 15, 'BBBB')],
    grin: [at(8, 13, 'BBBBBBBB'), at(8, 14, 'bdEEEEdb'), at(9, 15, 'bddddb')],
    open: [at(8, 13, 'BBBBBBBB'), at(8, 14, 'bddddddb'), at(9, 15, 'bdffdb')],
    flat: [at(9, 13, 'BBBBBB'), at(9, 14, 'bBssBb')],
    twitch: [at(11, 13, 'BBBB'), at(10, 14, 'BBssBB')],
    sad: [at(10, 13, 'BBBB'), at(9, 14, 'BddddB'), at(8, 15, 'BBbbbbBB')],
    oh: [at(10, 13, 'BBBB'), at(9, 14, 'BBddBB'), at(11, 15, 'dd')],
  },
  flush: wp(6, 12, 'ff'),
  drop: [at(17, 9, 'i', 'i')],
  hand: at(5, 16, '.kkkk.', 'kssSsk', 'ksSssk', '.kPPk.', '.kPPk.', '.kPPk.', '.kPPk.', '.kPPk.', '.kPPk.', '.kPPk.'),
};

// ---- the Mason ------------------------------------------------------------------------------

const sp = pair(25);
const STONE = {
  body: at(0, 19,
    '.kkkkkkkkkkkkkkkkkkkkk..',
    '.kcccCCCccccccccccCCCCk.',
    'kccccccccclcccclcccccccC',
    'kccccccccclllllcccccccck',
    '.kcccccccccclccccccccccC'),
  tool: at(0, 4,
    '.kkk..', 'kmmmk.', 'kmmmmk', 'kMmmMk', '.kkhk.', ...Array(9).fill('..khk.'),
    '..khkk', 'kkhhkk', 'kshhk.', 'kshkk.', 'kkhk..', ...Array(5).fill('.khk..')),
  head: at(6, 8,
    'kssssssssssssk',
    'kgggsssssssggk',
    'kssssssssssssk',
    'kssssssssssssk',
    'kSsssSSSsssSsk',
    'kggsssssssssgk',
    'kggggggggggggk',
    'kggggggggggggk',
    'kggggggggggggk',
    '.kgggGggGgggk.',
    '..kggggggggk..',
    '...kggggggk...',
    '....kggggk....',
    '.....kggk.....'),
  cap: at(5, 1,
    '.....kkkk......',
    '....kWWWWk.....',
    '...kkkWWkkk....',
    '..kuuuuuuuuk...',
    '.kuuuuuuuuuuk..',
    'kuuuuuuuuuuuuk.',
    'kvvvvvvvvvvvvk.',
    '.kUUUUUUUUUUUUk'),
  brows: {
    rest: sp(7, 10, 'gggg'),
    up: sp(7, 9, 'gggg'),
    one: [at(7, 10, 'gggg'), at(15, 9, 'gggg')],
    firm: sp(7, 10, 'ggg.', '..gg'),
    sad: sp(7, 9, '..gg', 'ggg.'),
  },
  eyes: {
    rest: [at(8, 11, 'ek'), at(16, 11, 'ek')],
    left: [at(8, 11, 'eE'), at(16, 11, 'eE')], right: [at(8, 11, 'Ee'), at(16, 11, 'Ee')],
    down: sp(8, 11, 'SS', 'ee'),
    shut: sp(8, 11, 'SS'),
    wide: sp(8, 10, 'EE', 'ee'),
    glad: sp(8, 11, '.e.', 'e.e'),
    wink: [at(8, 11, 'ek'), at(15, 11, '.e.', 'e.e')],
    hurt: sp(8, 11, 'ee.', '..e'),
  },
  mouth: {
    rest: [at(10, 15, 'GGggGG')],
    smile: [at(8, 13, 'G........G'), at(9, 14, 'GGGggGGG'), at(10, 15, 'GddddG')],
    grin: [at(9, 14, 'GGGggGGG'), at(10, 15, 'dEEEEd'), at(11, 16, 'dddd')],
    open: [at(9, 14, 'GGGggGGG'), at(10, 15, 'dddddd'), at(11, 16, 'dffd')],
    flat: [at(9, 15, 'GGGggGGG')],
    twitch: [at(11, 15, 'GGggGG')],
    sad: [at(10, 14, 'GG..GG'), at(9, 15, 'GGddddGG'), at(8, 16, 'GG......GG')],
    oh: [at(10, 14, 'GGggGG'), at(12, 15, 'dd', 'dd')],
  },
  flush: sp(7, 12, 'ff'),
  drop: [at(18, 10, 'i', 'i')],
  hand: at(14, 16, '.kkkk.', 'kssSsk', 'ksSssk', '.kcck.', '.kcck.', '.kcck.', '.kcck.', '.kcck.', '.kcck.', '.kcck.'),
};

export const BUILDERS = { wood: WOOD, stone: STONE };

// A portrait as art to paint. The look says what is where: `brows`, `eyes` and `mouth` by name, `flush` and
// `drop` (of sweat) by how far it has run, and how far each part has moved: the `head`, the `cap` on it and the
// free `hand`, if it is up at the beard, [across, down]; the `body` and the `tool` down.
export function builderArt(who, { brows = 'rest', eyes = 'rest', mouth = 'rest', flush = false, drop = -1, hand = null, head = [0, 0], cap = [0, 0], body = 0, tool = 0 } = {}) {
  const b = BUILDERS[who], px = new Array(SIZE * SIZE).fill(null);
  const lay = ([x0, y0, rows], dx = 0, dy = 0) => rows.forEach((row, y) => [...row].forEach((ch, x) => {
    const X = x0 + x + dx, Y = y0 + y + dy;
    if (ch !== '.' && X >= 0 && X < SIZE && Y >= 0 && Y < SIZE) px[Y * SIZE + X] = ch === 'P' ? plaid(X, Y - body) : COLOURS[ch];
  }));
  const [hx, hy] = [head[0], head[1] + body], face = l => lay(l, hx, hy);
  lay(b.body, 0, body);
  lay(b.tool, 0, body + tool);
  face(b.head);
  b.mouth[mouth].forEach(face);
  b.eyes[eyes].forEach(face);
  b.brows[brows].forEach(face);
  if (flush) b.flush.forEach(face);
  if (drop >= 0) b.drop.forEach(([x, y, rows]) => lay([x, y + drop, rows], hx, hy));
  lay(b.cap, hx + cap[0], hy + cap[1]);
  if (hand !== null) lay(b.hand, hand[0], hand[1]);
  return { w: SIZE, h: SIZE, px };
}
