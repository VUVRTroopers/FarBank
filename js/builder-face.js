// The two builders' portraits, in layers, so that a face can change and a cap, a head or an axe can move by a
// pixel or two: the Woodsman (red cap, brown beard, axe) and the Mason (blue cap, silver moustache, short square beard, hammer). Each
// layer is a block of letters laid on the one before ('.' leaves what is there); COLOURS says what each letter
// is. LOOKS says which brows, eyes and mouth make up each expression. How they move is in builder-life.js.

export const SIZE = 24;

const COLOURS = {
  k: '#24150c', W: '#f1e3c6', r: '#c8382c', R: '#8f2219', w: '#e8604a', s: '#f2bd8d', S: '#d48e62', e: '#1a0f08',
  b: '#7a4422', B: '#55301a', h: '#a87445', H: '#6e4524', a: '#c9d2d8', A: '#7e8a93',
  u: '#3a6db5', U: '#234a85', v: '#5b8fd6', g: '#626a76', G: '#474d58', t: '#b6bec8', T: '#8a939e',      // cap; beard; moustache
  n: '#e6ad7c', N: '#c98553', q: '#d58a5c',                                    // a face out in the quarry all day
  c: '#34425e', C: '#222b3d', l: '#8a6440', L: '#6b4b2e', m: '#9aa4ab', M: '#5f686e',
  E: '#fffaf0', d: '#6e2a20', f: '#e8785c', i: '#5fb8e6',      // the white of an eye or a grin, a mouth, a flush, a drop of sweat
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
  palm: at(0, 9, '.k.k..', 'ksksk.', 'ksssSk', 'ksssSk', '.ksSk.', '.kPPk.', '.kPPk.', '.kPPk.', '.kPPk.', '.kPPk.', '.kPPk.'),
};

// ---- the Mason ------------------------------------------------------------------------------

const sp = pair(25);
const STONE = {
  body: at(0, 19,
    '.kkkkkkkkkkkkkkkkkkkkk..',
    '.kccccccLcccccccclccccCk',
    'kcccccccLcccccccclcccCCk',
    'kcccccccmllllllllmcccCCk',
    'kcccccccLlllllllllcccCCk'),
  tool: at(0, 4,
    '.kkk..', 'kmmmk.', 'kmmmmk', 'kMmmMk', '.kkhk.', ...Array(9).fill('..khk.'),
    '..khkk', 'kkhhkk', 'knhhk.', 'knhkk.', 'kkhk..', ...Array(5).fill('.khk..')),
  // the beard cut short and square, like a dressed block; the moustache goes with the mouth
  head: at(6, 8,
    'knnnnnnnnnnnnk.',
    'knnnnnnnnnnnnk.',
    'knnnnnnnnnnnnk.',
    'knnnnnnnnnnnnnk',
    'kgnnnNqqNnnngNk',
    'kggnnNqqNnnggk.',
    'kggggggggggggk.',
    'kggggggggggggk.',
    'kggggggggggggk.',
    'kggGggggggGggk.',
    '.kggggGGggggk..',
    '..kkkkkkkkkk...'),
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
    rest: sp(7, 10, 'GGG'),
    up: sp(7, 9, 'GGG'),
    one: [at(7, 10, 'GGG'), at(16, 9, 'GGG')],
    firm: sp(7, 9, 'GG..', '.GGG'),
    sad: sp(7, 9, '..GG', 'GGG.'),
  },
  eyes: {
    rest: [at(8, 11, 'ek'), at(16, 11, 'ek')],
    left: [at(8, 11, 'eE'), at(16, 11, 'eE')], right: [at(8, 11, 'Ee'), at(16, 11, 'Ee')],
    down: sp(8, 11, 'NN', 'ee'),
    shut: sp(8, 11, 'NN'),
    wide: sp(8, 10, 'EE', 'ee'),
    glad: sp(8, 11, '.e.', 'e.e'),
    wink: [at(8, 11, 'ek'), at(15, 11, '.e.', 'e.e')],
    hurt: sp(8, 11, 'ee.', '..e'),
  },
  mouth: {
    rest: [at(9, 14, 'tttttttt'), at(8, 15, 'tttGNNGttt'), at(8, 16, 'tTGGGGGGTt')],
    smile: [at(8, 13, 't........t'), at(8, 14, 'tttttttttt'), at(9, 15, 'TdNNNNdT'), at(11, 16, 'dddd')],
    grin: [at(8, 13, 't........t'), at(8, 14, 'tttttttttt'), at(9, 15, 'TdEEEEdT'), at(10, 16, 'GddddG')],
    open: [at(8, 13, 't........t'), at(8, 14, 'tttttttttt'), at(9, 15, 'TddddddT'), at(10, 16, 'GdffdG')],
    flat: [at(9, 14, 'tttttttt'), at(8, 15, 'tttttttttt'), at(8, 16, 'tTGGGGGGTt')],
    twitch: [at(10, 14, 'tttttttt'), at(9, 15, 'tttGNNGttt'), at(9, 16, 'tTGGGGGGTt')],
    sad: [at(9, 14, 'tttttttt'), at(8, 15, 'ttGddddGtt'), at(8, 16, 'ttdNNNNdtt'), at(8, 17, 'T........T')],
    oh: [at(9, 14, 'tttttttt'), at(8, 15, 'tttGddGttt'), at(8, 16, 'tTGGddGGTt')],
  },
  flush: sp(8, 12, 'ff'),
  drop: [at(18, 10, 'i', 'i')],
  hand: at(14, 15, '.kkkk.', 'knnNnk', 'knNnnk', ...Array(8).fill('.kcck.')),
  palm: at(18, 9, '..k.k.', '.knknk', 'kNnnnk', 'kNnnnk', '.kNnk.', ...Array(7).fill('.kcck.')),
};

export const BUILDERS = { wood: WOOD, stone: STONE };

// A portrait as art to paint. The look says what is where: `brows`, `eyes` and `mouth` by name, `flush` and
// `drop` (of sweat) by how far it has run, and how far each part has moved: the `head`, the `cap` on it and the
// free `hand`, if it is up at the beard, or `palm`, if it is up to wave, [across, down]; the `body` and the `tool` down.
export function builderArt(who, { brows = 'rest', eyes = 'rest', mouth = 'rest', flush = false, drop = -1, hand = null, palm = null, head = [0, 0], cap = [0, 0], body = 0, tool = 0 } = {}) {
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
  if (palm !== null) lay(b.palm, palm[0], palm[1]);
  return { w: SIZE, h: SIZE, px };
}
