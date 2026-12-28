// The coach's face: the old keeper of the cabin on the far bank (keeper.js), drawn to sit beside whatever the
// coach says. Brown felt hat, long white beard, moss-green coat, and a pipe that says as much as he does: it
// tips up when he is pleased and droops when he isn't.
//
// He is drawn in layers, each a block of letters laid on the one before ('.' leaves what is there). COLOURS
// says what each letter is, and FACES which layers make up each of his moods. His mouth opens as he talks, and
// he blinks and smokes in between.

export const SIZE = 20;

const COLOURS = {
  k: '#24150c',                                              // outlines
  h: '#94714a', H: '#71522f', l: '#b18d60', b: '#43301f',     // the hat: felt, its shaded side, its lit side, the band
  s: '#efc29a', S: '#d79a6c', n: '#dd9468', r: '#e2866a',     // skin, its shade, the nose, a flush on the cheeks
  g: '#f1eee7', G: '#cfc9bd', D: '#b3aca0',                   // hair and beard, their shade, and deeper in it
  e: '#1a0f08', w: '#fffaf0', m: '#6e2a20',                   // eyes, the white of them, the mouth
  c: '#6f8a48', C: '#526a36', t: '#3c4a26', y: '#d9b25c',     // the coat, its shade, its trim, a brass button
  p: '#4a2f1c', P: '#6f4a2c', f: '#ff9c42',                   // the pipe, its bowl, the glow in it
  z: 'rgba(250,246,236,0.95)', Z: 'rgba(250,246,236,0.55)',   // smoke
};

// ---- the layers: [x, y, rows] -------------------------------------------------------------------

const COAT = [0, 14, [
  '..kk............kk..',
  '.kcck..........kcck.',
  'kccctk........ktccck',
  'kccccttk....kttccccC',
  'kcccccttkkkkttcccccC',
  'kccccccttttttccccccC',
]];
const HEAD = [3, 7, [
  'kGSSSSSSSSSSGk',
  'kgssssssssssgk',
  'kgssssssssssgk',
  'kgsssSnnSsssgk',
  'kgSsssnnsssSgk',
  'kggggggggggggk',
  'kgggGggggGgggk',
  'kGgGgGDDGgGgGk',
  '.kGggggggggGk.',
  '.kGgggGgggGGk.',
  '..kGggggGgGk..',
  '...kGgGggGk...',
  '....kkGgkk....',
]];
const HAT = [1, 0, [
  '.....kkkk.kkk.....',
  '....kllhhkhhHk....',
  '....klhhhhhhHk....',
  '....klhhhhhhHk....',
  '....kbbbbbbbbk....',
  '.kkkkbbbbbbbbkkkk.',
  'kllhhhhhhhhhhhhHHk',
  '.kkHHHHHHHHHHHHkk.',
]];
// Bald on top, with a tuft over each ear: what is under the hat.
const CROWN = [3, 2, [
  '....kkkkkk....',
  '..kkssssssSk..',
  '.kswwssssssSk.',
  '.kswssssssssk.',
  'kgssssssssssgk',
  'kggssssssssggk',
]];
// The hat held up beside him, and the arm that holds it.
const WAVED = [11, 0, [
  '...kkkkk.',
  '..klhhhHk',
  '..khhhhHk',
  '.kkbbbbkk',
  'klhhhhhHk',
  '.kksSkkk.',
  '...ksSk..',
  '...kccCk.',
  '...kccCk.',
  '..kccCk..',
  '..kccCk..',
  '..kccCk..',
  '..kccCk..',
  '..kccCk..',
  '..kcccCk.',
  '..kccccCk',
]];

// One mood: what is drawn over the head, and his mouth, at rest and then a little and wide open as he talks.
const at = (x, y, ...rows) => [x, y, rows];
const both = (x, y, ...rows) => [at(x, y, ...rows), at(SIZE - x - rows[0].length, y, ...rows.map(r => [...r].reverse().join('')))];
const left = (layers, d) => layers.map(([x, y, rows]) => [x - d, y, rows]);
const PIPE = at(12, 12, '....kk.', '...kfPk', 'ppkkPPk', '.pppPk.', '...kk..');
const PIPE_UP = at(12, 10, '....kkk', '...kfPk', '...kPPk', '..ppPk.', 'ppp.k..');
const PIPE_DOWN = at(12, 14, 'pp.....', '.pp.kk.', '..pkHPk', '...kPPk', '....kk.');
const SHUT = both(6, 9, 'ss', 'ee');
const TALK = [null, at(8, 14, 'gmmg'), at(8, 14, 'mmmm', 'gmmg')];
const GRIN = at(7, 13, 'GmmmmG', 'gmwwmg', 'ggmmgg'), SMILE = at(7, 13, 'mggggm', 'gmmmmg');
const JOLLY = [...both(6, 7, 'gGg'), ...both(6, 9, '.e.', 'e.e'), ...both(5, 11, 'rr')];

export const FACES = {
  // an ordinary word: a level look, and the pipe going
  plain: { over: [...both(6, 8, 'gGg'), ...both(7, 9, 'e', 'e'), PIPE], mouth: TALK, blink: SHUT, smoke: [17, 11] },
  // working it out: eyes up and away, one brow raised, a finger to his cheek
  think: {
    over: [at(6, 8, 'gGg'), at(11, 7, 'gGg'), ...[6, 11].map(x => at(x, 9, 'wwe', 'sss')),
      at(3, 11, '.kk....', '.ksk...', '.ksk...', '.kskkk.', 'kssssSk', 'ksssSSk', 'kccccCk', 'kcccCk.')],
    mouth: [null, at(10, 14, 'mm'), at(10, 14, 'mm', 'mm')], blink: [6, 11].map(x => at(x, 9, 'sss', 'eee')),
  },
  // a good one, with a better beside it
  nod: { over: [...both(6, 7, 'gGg'), ...both(7, 9, 'e', 'e'), ...both(5, 11, 'rr'), PIPE_UP], mouth: [SMILE, TALK[1], TALK[2]], blink: SHUT, smoke: [17, 9] },
  // the very move: eyes creased shut, cheeks glowing, the pipe tipped up
  glad: { over: [...JOLLY, PIPE_UP], mouth: [GRIN, SMILE, GRIN], smoke: [17, 9] },
  // not that one: brows up in the middle, eyes aside, the pipe drooping
  oops: { over: [...both(5, 7, '..gg', 'gG..'), ...[6, 11].map(x => at(x, 9, 'ew', 'ew')), PIPE_DOWN], mouth: [at(8, 14, 'gmmg'), at(8, 14, 'gGGg'), TALK[2]], blink: [6, 11].map(x => at(x, 9, 'ss', 'ee')) },
  // that hurt: eyes screwed up, teeth together
  wince: { over: [...both(5, 7, 'gg..', '.gGg'), ...both(6, 9, 'ee.', '..e', 'ee.'), PIPE_DOWN], mouth: [at(7, 13, 'gmmmmg', 'mwwwwm', 'gmmmmg'), at(8, 14, 'mwwm'), at(8, 14, 'mmmm', 'gmmg')] },
  // nothing can stop it now: hat off
  proud: { base: [COAT, ...left([HEAD, CROWN], 2), WAVED], over: left(JOLLY, 2), mouth: [GRIN, SMILE, GRIN].map(m => left([m], 2)[0]) },
};
// The pipe's smoke, a wisp at a time: [across, up, how thick] from the bowl.
export const WISPS = [[[0, 0, 'z']], [[0, 1, 'z'], [1, 0, 'Z']], [[1, 2, 'z'], [1, 1, 'Z']], [[1, 3, 'Z'], [2, 2, 'Z']], [[2, 3, 'Z']]];

// His face as art to paint: `mouth` 0 at rest, 1 or 2 open; mid-blink; and which wisp of smoke, if any.
export function faceArt(name, { mouth = 0, blink = false, smoke = -1 } = {}) {
  const face = FACES[name] || FACES.plain, px = new Array(SIZE * SIZE).fill(null);
  const lay = ([x0, y0, rows]) => rows.forEach((row, y) => [...row].forEach((ch, x) => {
    const X = x0 + x, Y = y0 + y;
    if (ch !== '.' && X >= 0 && X < SIZE && Y >= 0 && Y < SIZE) px[Y * SIZE + X] = COLOURS[ch];
  }));
  for (const l of face.base || [COAT, HEAD, HAT]) lay(l);
  for (const l of face.over) lay(l);
  if (face.mouth[mouth]) lay(face.mouth[mouth]);
  if (blink && face.blink) for (const l of face.blink) lay(l);
  if (face.smoke && WISPS[smoke]) for (const [dx, up, ch] of WISPS[smoke]) lay([face.smoke[0] + dx, face.smoke[1] - up, [ch]]);
  return { w: SIZE, h: SIZE, px };
}
