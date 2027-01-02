// Everything the old man writes in his notebook. This file is only words: change any line you like, add
// more, or take some out. Where there are several lines in [ ], one is picked for each game, and that game
// keeps it. Words in { } are filled in:
//
//   {moves}   how long it was, such as "31 moves"
//   {goal}    what you were building: bridge or wall       {theirGoal}  what the other side was
//   {foe}     who you played: Foreman II, the Master, or a name    ({Foe}, {Goal}, {Moves} to begin a sentence)
//
// In a game with two at one board, {goal} is the winner's and {loser} is the Woodsman or the Mason.
// After a change, run `npm run stamp` so players get the new words, and `npm test`, which catches a
// misspelled { }.

export const DIARY = {
  won: {
    // the first time this level was beaten on this size of board, without help: a new crest
    crest: [
      'Beat {foe} fair and square, and no help from me. That\'s one for the crest page.',
      'No hints, nothing taken back. {Foe} has been beaten properly.',
      'First {goal} to get past {foe} on a board that size. I got the good ink out.',
    ],
    quick: [
      '{Goal} up in {moves}. I\'d hardly filled my pipe.',
      'Over before the kettle sang.',
      '{Moves} and done. I\'ve seen a {goal} take all day.',
    ],
    long: [
      'A long one. The {goal} took {moves}, and I wouldn\'t have bet on either side.',
      'They fought over every gap on the board. The {goal} got there.',
      '{Moves}. My tea went cold watching.',
    ],
    helped: [
      'A word or two from me, and the {goal} went up.',
      'I gave a nudge here and there. The building was none of mine.',
    ],
    plain: [
      'The {goal} got across in {moves}. Tidy work.',
      'Saw the last gap close from my window.',
      'Good strong {goal}. I walked out for a look at it.',
      '{Goal} stands. {Foe} won\'t care for the view.',
    ],
    resign: ['{Foe} saw how it would end and put the tools down.', '{Foe} gave it up after {moves}. Sensible.'],
    time: ['{Foe} ran out of daylight.', 'The clock beat {foe} to it.'],
    left: ['{Foe} went home early. It counts.'],
  },
  lost: {
    quick: ['Over in {moves}. Best not dwelt on.', '{Foe} was across before I\'d sat down.'],
    long: [
      '{Moves}, and so close. I\'ve seen worse games won.',
      'Every gap fought for. {Foe} got there first, just.',
    ],
    plain: [
      '{Foe} got the {theirGoal} across. There\'ll be other days.',
      'The {theirGoal} stands tonight. Worth a look back over.',
      '{Foe} had the better of it. The gorge will still be here tomorrow.',
    ],
    resign: ['Tools down after {moves}. No shame in it.', 'Called it a day. Knowing when is half the craft.'],
    time: ['Ran out of daylight with the {goal} half built.', 'The clock won that one.'],
    left: ['Left half built. It happens.'],
  },
  two: {
    connect: [
      'Two of them at one board. The {goal} won it in {moves}.',
      'Good company on the bank. The {goal} got across.',
      'Heard the two of them from here. {Goal} up in {moves}.',
    ],
    resign: ['Two at one board. {Loser} gave it up after {moves}.'],
    time: ['Two at one board, and the clock settled it.'],
    left: ['Two at one board. It was left at {moves}.'],
  },
  // now and then instead of the lines above, for a game that ended in the small hours
  late: ['A late one. The lamp was nearly out by the end.', 'Ought to have been asleep, the pair of us.'],
};

export const PAGES = {
  title: 'Notebook',
  place: 'The cabin, far bank',
  since: 'Kept since {date}',
  games: 'Games',
  noGames: ['Nothing down here yet.', 'I\'ve ruled the page. It wants a game.'],
  crests: 'Crests',
  trail: 'The trail',
  sketches: 'Seen from here',
  more: 'Room for whatever turns up next.',
};

// What is written under the photos inside the cover (album.js takes them).
export const PHOTOS = {
  home: 'Home across it',
  knock: 'Somebody knocked',
  woodsman: 'The Woodsman',
  mason: 'The Mason',
  dark: 'After dark',
  two: 'The two of us',
};

// What he draws, in the order he draws them. `ids` are the sightings (sightings.js) that count; `not` is what
// he has pencilled in the space until then: each is true of when and where it comes.
export const SIGHTS = [
  { pic: 'deer', name: 'Deer', ids: ['deer'], not: 'Comes down to graze when the sun is low.' },
  { pic: 'fawn', name: 'Fawn', ids: ['fawn'], not: 'Smaller tracks, beside the deer\'s.' },
  { pic: 'rabbit', name: 'Rabbits', ids: ['rabbit', 'rabbit-pair'], not: 'Something lives in the bushes.' },
  { pic: 'fox', name: 'Fox', ids: ['fox'], not: 'Hunts at dusk, and after dark.' },
  { pic: 'squirrel', name: 'Squirrel', ids: ['squirrel'], more: ['squirrel-chase', 'squirrel-lamp', 'squirrel-scold'], not: 'Something runs along the decks by day.' },
  { pic: 'marmot', name: 'Marmot', ids: ['marmot'], more: ['marmot-bask'], not: 'Something suns itself on the towers.' },
  { pic: 'heron', name: 'Heron', ids: ['heron'], not: 'Stands in the shallows, still as a post.' },
  { pic: 'ducks', name: 'Ducks', ids: ['ducks'], not: 'They come in to land on the pool.' },
  { pic: 'ducklings', name: 'Ducklings', ids: ['ducklings'], not: 'Small ones, all in a line.' },
  { pic: 'frog', name: 'Frog', ids: ['frog'], not: 'Plops in when the reeds stir.' },
  { pic: 'vole', name: 'Water vole', ids: ['vole'], not: 'A small wake across the pool.' },
  { pic: 'otter', name: 'Otter', ids: ['otter'], not: 'Something has been at the fish.' },
  { pic: 'owl', name: 'Owl', ids: ['owl', 'owl-flushed'], not: 'I only ever hear it, after dark.' },
  { pic: 'woodpecker', name: 'Woodpecker', ids: ['woodpecker'], not: 'Something drums on the lantern posts.' },
  { pic: 'magpie', name: 'Magpie', ids: ['magpie'], not: 'Something has its eye on the lanterns.' },
  { pic: 'chicks', name: 'Nest', ids: ['chicks'], not: 'A crane that stands long enough gets one.' },
  { pic: 'salmon', name: 'Salmon', ids: ['salmon-run'], not: 'Some days they try the upper falls.' },
  { pic: 'white-stag', name: 'White stag', ids: ['white-stag'], not: 'I\'ve only heard the stories.' },
  { pic: 'daisies', name: 'Daisies', ids: ['daisies'], not: 'On old decks, in a kind spring.' },
  { pic: 'dandelion', name: 'Dandelion', ids: ['dandelion'], more: ['dandelion-blown'], not: 'Build beside one and off it goes.' },
  { pic: 'foxfire', name: 'Foxfire', ids: ['foxfire'], not: 'Old timber that glows at night.' },
  { pic: 'lichen', name: 'Lichen', ids: ['lichen'], not: 'Old stone wears it well.' },
  { pic: 'stonecrop', name: 'Stonecrop', ids: ['stonecrop'], not: 'Yellow, and it asks for nothing but wall.' },
  { pic: 'houseleek', name: 'Houseleek', ids: ['houseleek'], not: 'Keeps lightning off a roof, they say.' },
  { pic: 'sapling', name: 'Sapling', ids: ['sapling'], not: 'Even a wall can start a tree.' },
  { pic: 'snail', name: 'Snail', ids: ['snail'], not: 'Damp days, old pieces. Slowly.' },
  { pic: 'rainbow', name: 'Rainbow', ids: ['rainbow'], not: 'Where the sun meets the spray.' },
  { pic: 'moonbow', name: 'Moonbow', ids: ['moonbow'], not: 'The same, by moonlight. I doubted it too.' },
];

// ---- putting them together --------------------------------------------------------------------------

const GOAL = { 1: 'bridge', 2: 'wall' }, SIDE = { 1: 'the Woodsman', 2: 'the Mason' };
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
export const pour = (line, words) => line.replace(/\{(\w+)\}/g, (all, key) => {
  if (key in words) return words[key];
  const low = key.charAt(0).toLowerCase() + key.slice(1);
  return low in words ? cap(String(words[low])) : all;
});

// Who an entry was played against, by name: `level` turns a computer's level into words.
export const foeOf = (e, level) => (e.how === 'cpu' ? (level(e.lv) === 'Master' ? 'the Master' : level(e.lv)) : e.foe || SIDE[3 - e.me]);

// The heading of an entry: who won.
export function heading(e, level) {
  if (e.how === 'two') return `${cap(SIDE[e.w])} won`;
  return `${e.w === e.me ? 'Beat' : 'Lost to'} ${foeOf(e, level).replace(/ (?=[IVX]+$)/, '\u00a0')}`;       // a level's numeral stays beside its name
}

// Which lines suit it.
export function linesFor(e, hour = 12) {
  const luck = Math.floor(e.t / 1000) % 97;
  if ((hour >= 23 || hour < 5) && !e.up && luck % 3 === 0) return DIARY.late;
  if (e.how === 'two') return DIARY.two[e.why];
  const D = e.w === e.me ? DIARY.won : DIARY.lost;
  if (e.up && e.w === e.me) return D.crest;
  if (e.why !== 'connect') return D[e.why];
  if (e.w === e.me && e.aid && luck % 2) return D.helped;
  return e.k <= 2.6 * e.n ? D.quick : e.k >= 0.5 * e.n * e.n ? D.long : D.plain;
}

export function remark(e, level, hour) {
  const lines = linesFor(e, hour), me = e.me || e.w;
  return pour(lines[Math.floor(e.t / 1000) % lines.length], {
    moves: `${e.k} move${e.k === 1 ? '' : 's'}`, goal: GOAL[me], theirGoal: GOAL[3 - me], foe: e.how === 'two' ? '' : foeOf(e, level), loser: SIDE[3 - e.w],
  });
}
