// Everything the coach says. This file is only words: change any line you like, add more, or take some out.
//
// Where there are several lines in [ ], the coach picks one of them, so it doesn't repeat itself. One is
// enough. Words in { } are filled in from the board:
//
//   {here}        the cell it's talking about, such as d6
//   {piece}       your kind of piece: deck or tower            {theirPiece}  the other side's
//   {goal}        what you're building: bridge or wall         {theirGoal}
//   {edge}        your side of the board: bank or falls        {theirEdge}
//   {them}        the Mason, or the Woodsman ({Them} to begin a sentence)
//
// and those listed beside a line, which only that line can use. A line with an apostrophe needs a
// backslash before it, or double quotes round the line.
//
// The same lines serve for games saved by other people, where "your" turns into "the Woodsman's" and
// "you" into "the Woodsman". So after "you", write "can" or "will", which suit both.
//
// What he says as he shows a newcomer round is at the end of the file, under TOUR.
//
// After a change, run `npm run stamp` so players get the new words, and `npm test`, which catches a
// misspelled { }.

// ---- why a move is good -------------------------------------------------------------------------
// Each follows the cell's name, as in "Try d6. It bridges to…". reasons.js decides which one fits, trying
// them roughly in this order.
export const WHY = {
  // it wins the game
  win: [
    'It finishes your {goal}.',
    "That's the last gap: your {goal} is done.",
  ],
  // the other side would win there
  stop: [
    "It's the last gap in {them}'s {theirGoal}. Leave it open and the game is over.",
    '{Them} wins right there if it stays open.',
  ],
  // they cut into your bridge at {cut}; this keeps {a} and {b} joined
  save: [
    '{Them} cut in at {cut}, and this is the other half of that bridge: it keeps {a} and {b} joined.',
    'With {them} in at {cut}, this is what keeps {a} and {b} together.',
  ],
  // the same, between your piece on {a} and your edge
  saveEdge: [
    '{Them} cut in at {cut}, and this is the other way through: it keeps {a} joined to the {edge}.',
    'It keeps your {piece} on {a} joined to the {edge}, now that {them} is in at {cut}.',
  ],
  // it touches two of your groups, at {a} and {b}
  join: [
    'It joins {a} and {b} into one solid run, with no gap left to cut.',
    'It closes the gap between {a} and {b}, so {them} can\'t split them.',
  ],
  // one row from your edge, with both cells behind it, {c} and {d}, open; it also brings {a} home
  edgeFrom: [
    'It brings {a} home to the {edge}: {them} can block {c} or {d}, but not both.',
    'That side is settled: {a} now reaches the {edge} through {c} or {d}, whichever {them} leaves.',
  ],
  // the same, on its own
  edge: [
    "It's as good as on the {edge} already: {them} can block {c} or {d}, but not both.",
    'It\'s a safe start from the {edge}. If {them} takes {c}, {d} still gets there, and the other way round.',
  ],
  // ladders: a race along an edge, step by step, that runs until it meets a piece
  // it sets off along your edge, and your piece on {b} is waiting there to take it home
  ladderHome: [
    'It sets off along the {edge}. {Them} has to answer every step, and {b} is waiting at the end of it.',
    'This ladder wins: run along the {edge} as far as {b}, and that side is settled.',
  ],
  // it waits ahead of your ladder from {a}, which would have run out at {end}
  ladderAhead: [
    'It\'s waiting for your ladder: run along the {edge} from {a}, and {here} brings it home.',
    'It gives {a} somewhere to run to. Without it, a race along the {edge} would run out at {end}.',
  ],
  // their ladder from {a} would have run home to {b}
  ladderStop: [
    '{Them} was ready to run along the {theirEdge} from {a} to {b}. This spoils it.',
    'It stops a ladder: {a} could have run along the {theirEdge} all the way to {b}.',
  ],
  // it answers a step of their ladder, which goes no further than {end}
  ladderFollow: [
    'Keep pace with {a}, or it drops to the {theirEdge}. There\'s nothing ahead for it: the race runs out at {end}.',
    'It answers {a} along the {theirEdge}. Stay with it, step for step, and it runs out at {end}.',
  ],
  // it sets off along your edge, and won't get home that way, but each step has to be answered
  ladderRun: [
    'It runs along the {edge}, and {them} has to answer at {answer}. It won\'t get home that way, but each step is a free {piece}.',
    '{Them} has to answer this at {answer}. The race runs out at {end}, but every step on the way is a {piece} gained.',
  ],
  // it links two of your groups, at {a} and {b}, that weren't joined
  link: [
    'It pulls {a} and {b} into one line, and one cut can\'t break it.',
    'It\'s the missing piece between {a} and {b}: now they work together.',
  ],
  // a bridge to {a}, through {c} and {d}, that also stands in the other side's way
  bridgeBlock: [
    'Two jobs in one: it stands in {them}\'s way, and it\'s safely bridged to {a}.',
    'It gets in {them}\'s way without letting go of {a}: {c} and {d} both lead back.',
  ],
  // a bridge to {a}, through {c} and {d}
  bridge: [
    'It bridges to {a}: if {them} takes {c}, {d} still joins them, and the other way round.',
    'It\'s a long step from {a}, but a safe one: {them} can\'t block both {c} and {d}.',
    'It gains ground and stays joined to {a}, through {c} or {d}.',
  ],
  // it goes into the other side's bridge between {a} and {b}; they will want {answer}
  poke: [
    'It pokes into {them}\'s bridge between {a} and {b}. That needs an answer at {answer}, and leaves you a {piece} to build from.',
  ],
  // the same, between their piece on {a} and their edge
  pokeEdge: [
    'It pokes in between {a} and the {theirEdge}. That needs an answer at {answer}, and leaves you a {piece} to build from.',
  ],
  // early on, near the middle
  centre: [
    'The middle is the place to be this early: it helps whichever way the fight goes.',
    'It\'s central, so it can reach out to both sides.',
  ],
  // it blocks their piece on {a} from a little way off
  far: [
    'It heads off {a} from a distance, with room to answer whichever way {them} turns.',
    'It gets ahead of {a}. Right up against it, {them} could just step round.',
  ],
  // it's on their shortest way across, with none of their pieces near
  road: [
    'It takes a spot on {them}\'s shortest way across before {them} gets there.',
    'It blocks {them}\'s road early, while there\'s still room to choose how.',
  ],
  // it blocks right against their piece on {a}
  block: [
    'It stands in front of {a}, on {them}\'s shortest way across.',
    'It shuts the door on {a}, right where {them} wants to go.',
    'It takes the cell {a} was after: {them}\'s shortest way runs through here.',
  ],
  // the same, with your own piece on {b} right beside it
  blockBacked: [
    'With {b} behind it, it blocks {a} on {them}\'s shortest way across.',
    'It builds on {b} and shuts the door on {a}.',
    '{Them} wants this cell to get past {b}, so it\'s worth taking first.',
  ],
  // used with the four above when going round costs them {more}, such as "two more towers"
  detour: [
    'It\'s on {them}\'s shortest way across, and going round takes {more}.',
    'It costs {them} time: the next best way across takes {more}.',
  ],
  // it shortens your own way across; {left} is what remains, such as "three more decks"
  closer: [
    'It\'s on your shortest way across, which leaves as few as {left} to go.',
    'It keeps your {goal} moving: as few as {left} to go.',
  ],
  // none of the shapes above
  none: [
    'There\'s no single trick to it. Reading ahead, your chances are simply best here.',
    'It\'s a quiet move, but it comes out best when the game is played on from here.',
  ],
};

// ---- what was wrong with a move -----------------------------------------------------------------
// For the common slips. {here} is where the player built.
export const SLIPS = {
  // they had just cut into the bridge between {a} and {b}, which needed {answer}
  cut: ['{Them} had just cut between {a} and {b}, and {answer} would have kept them joined.'],
  // the same, between your piece on {a} and your edge
  cutEdge: ['{Them} had just cut between {a} and the {edge}, and {answer} would have kept them joined.'],
  // it filled in a bridge that was still whole
  wasted: ['{a} and {b} were already safely joined, so filling the gap gave away a turn.'],
  wastedEdge: ['{a} was already safe to the {edge}, so filling the gap gave away a turn.'],
  // it blocked right against their piece on {a}
  close: ['That\'s so close to {a} that {them} can just step round it.'],
  // it set off along your edge, in a ladder that runs out at {end}
  ladder: ['That starts a race along the {edge} with nothing waiting at the end of it: it runs out at {end}.'],
  // on the edge of the board, early
  rim: ['Out on the rim, a {piece} has little to do this early.'],
};

// ---- how the coach puts it ----------------------------------------------------------------------
// {why} is one of the lines under WHY. These have {here} and {why} to use, and no others but where noted.
export const SAY = {
  hint: ['Try {here}. {why}'],
  hintOpening: ['Try {here}.'],
  // with the swap rule on
  hintOpeningSwap: ['Try {here}: strong enough to be worth having, but not so strong the Mason will claim it.'],
  hintLeave: ['Try {here}. That opening is weak enough to leave the Woodsman.'],
  hintSwap: ['Claim the opening with Swap: it\'s too strong to leave.'],
  praise: ['Nice find. {why}', 'Well spotted. {why}'],
  better: ['The stronger spot was {here}. {why}'],         // in a slip note
  takenBack: ['The stronger spot is {here}. {why}'],       // after "take back and show me"
  // in a puzzle, once a move is found
  found: ['That\'s the strongest. {why}', 'Spot on. {why}', 'Nothing beats it. {why}'],
  foundStrong: ['Strong! {here} is stronger still. {why}', 'A good one. The strongest is {here}. {why}'],
  // and when after that move nothing can stop it any more: the rest builds itself
  home: ['That does it: nothing can stop you now. {why}', 'And that\'s the way across. {why}', 'Now there\'s no stopping you. {why}'],
  // and when it isn't the one: {reply} is how {them} would answer it (only those two here)
  notThat: ['Not that one: {them} answers at {reply}.', '{Them} has {reply} against that. Look again.', 'There\'s better: that lets {them} in at {reply}.'],
  // the same, where {reply} would give the puzzle away: it is the very cell to find
  notYet: ['Not that one. Look again.', 'There\'s a stronger move here. Look again.', 'Good try, but there\'s better.'],
  // and where it wins as well, only later
  longer: ['You\'d still win from there, but there\'s a shorter way.', 'That keeps the win, but something gets you there sooner.'],
  oneOfThese: ['It\'s one of these.'],
  // on the card at the end, for the first move of the puzzle
  key: ['{here} was the key. {why}'],
  slipped: ['Building on {here} let your chances slip'],   // a slip note's heading
  slippedBadly: ['Building on {here} cost you dearly'],
};

// ---- the lessons behind the shapes --------------------------------------------------------------
// Shown under a slip note, the first two times each comes up.
export const TIPS = {
  bridge: 'A bridge is two pieces with two open cells between them that touch both. If one is taken, take the other, and the pair stays joined.',
  save: 'When one cell of your bridge is taken, take the other at once, or the pair is cut apart.',
  edge: 'A piece one row from your edge is as good as joined to it while both cells between it and the edge are open.',
  far: 'Block from a distance: a piece right in front of the leading piece is easy to step around.',
  wasted: 'A bridge whose two cells are both open is already safe: filling it in spends a move for nothing.',
  ladder: "A ladder is a race along an edge. Every step has to be answered, so it goes on until it meets a piece: the runner's own takes it home, the other side's ends it. So set the piece first, then run.",
  rim: 'Early on, moves along the edge of the board do little: the fight is in the middle.',
};

// ---- showing a newcomer round -------------------------------------------------------------------
// The tutorial, card by card, in order (tour.js runs it). Where a part of the game has a name in front of the
// words for it, as in {banks:bank to bank}, those words are coloured and that part lights up as he says them.
// Change the words after the colon as you like, move them about or take them out; the names before it belong
// to tour.js. No { } from the lists above here.
//
// He has a card's worth of room each time, on a phone too: about 190 letters.
export const TOUR = {
  welcome: 'Well, look what the river brought in! Welcome to FarBank, friend. I keep the {cabin:cabin} yonder. Give me two minutes and I\'ll show you the lay of the land.',
  // what each builder is after
  wood: 'One gorge, and two builders after it. The {wood:Woodsman} lays timber, and wins with a {bridge:bridge} from {banks:bank to bank}, red logs to red logs.',
  stone: 'The {stone:Mason} stacks stone, and wins with a {wall:wall} from {falls:falls to falls}, blue stone to blue stone. One always gets through: there are no ties out here.',
  // the player's turn to try it: with a mouse, on a touch screen, and where a build always takes two clicks
  build: {
    click: 'Your turn! Take the Woodsman\'s axe. You each build on one column at a time, and {glow:the glowing one} will do nicely. Give it a click.',
    tap: 'Your turn! Take the Woodsman\'s axe. You each build on one column at a time. Tap {glow:the glowing one} to size it up, and again to build.',
    twice: 'Your turn! Take the Woodsman\'s axe. You each build on one column at a time. Click {glow:the glowing one} to size it up, and again to build.',
  },
  join: 'That\'s the way! Every column has {around:six neighbours}, and decks side by side join up on their own. Build on any of those.',
  look: {
    click: 'See them lock together? {zoom:Roll the wheel} to lean in close, and drag to look about.',
    tap: 'See them lock together? {zoom:Pinch the board} to lean in close, and drag to look about.',
  },
  looked: 'Mighty fine joinery, that. The {fit:corner button} takes you back out to the whole gorge.',
  finish: 'Let me hurry the day along. The Mason\'s been busy, but you\'re {gap:one deck} short of the {far:far bank}. Go on, finish it!',
  won: 'Ha! Now that\'s a bridge! And that\'s the whole game, friend: join your two sides before the other builder joins theirs.',
  tools: 'In a game, your tools hang down here. {undo:Undo} takes a build back, {hint:Hint} asks for my advice, {moves:Moves} keeps the tally, and there\'s no shame in the {resign:white flag}.',
  // round the menu, and the settings
  solo: 'This is the signboard, where every game begins. {solo:1 player} sets you against the computer. Pick {level:how tough}, {size:how big a board}, and a {clock:clock} if you like a hurry.',
  coach: 'Turn on the {coach:Coach} and I\'ll come along, to speak up when a move slips and show you a better one. The {swap:Swap rule} lets the Mason claim your first deck, so don\'t open too strong.',
  company: 'Got company? {duo:2 players} take turns on one screen, and {online:Online} finds folks from all over. Or put your feet up and {watch:Watch} two computers have at it.',
  training: 'And {training:Training} is my favourite. I set up a board, you find the strongest move, and we climb the {trail:trail} together, from Riverbank to Summit.',
  settings: 'Last stop, the settings. Hush the {music:music} or the {river:river}, hold the {light:light} at an hour you like, or turn down the {motion:motion} if you want things brisk.',
  bye: 'That\'s the lay of the land. If any of it slips your mind, the {rules:rules} are written up down here. The gorge is yours, friend. What\'ll it be?',
};

// The player's side of it, on the buttons.
export const TOUR_REPLIES = {
  start: 'Show me round',
  no: 'I know my way',
  next: 'Next',
  you: 'You do it',            // instead of trying it themselves
  skip: 'Skip',
  game: 'First game',
  training: 'Training',
  menu: 'Look around',
};
