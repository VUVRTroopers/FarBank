// What the two builders do with their faces (builder-face.js) while a game goes on: small things, now and
// then. A mood is how they look while nothing happens, and what they may do of their own accord, how often. A
// moment is something they do at once, because of something in the game, before they go back to their mood.
//
// Every gesture is a list of [milliseconds, look], each look laid over the mood's own. With reduced motion they
// keep still: only a win or a loss shows on them.

import { builderArt } from './builder-face.js';

const blink = [[130, { eyes: 'shut' }]];
const blinks = [[110, { eyes: 'shut' }], [120, {}], [110, { eyes: 'shut' }]];
const glance = (eyes, ms = 900) => [[ms, { eyes }]];
const nod = [[150, { head: [0, 1] }], [170, {}], [150, { head: [0, 1] }]];

// Which way the other one is: they stand on either side of the screen.
const TOWARDS = { wood: 'right', stone: 'left' }, AWAY = { wood: 'left', stone: 'right' };

// Something each does and the other doesn't.
const HABITS = {
  wood: [
    // shifts the axe to sit better on the shoulder
    [[90, { tool: -1 }], [130, { tool: -2, body: 0 }], [90, { tool: -1 }], [110, { tool: 1 }]],
    // works the moustache from side to side
    [[170, { mouth: 'twitch' }], [150, {}], [170, { mouth: 'twitch' }], [140, {}], [170, { mouth: 'twitch' }]],
    // settles the cap
    [[140, { cap: [0, 1], eyes: 'shut' }], [220, { cap: [0, 1] }], [120, { cap: [0, -1] }]],
  ],
  stone: [
    // the butt of the hammer on the ground: tap, tap
    [[110, { tool: -1 }], [140, { tool: 0 }], [110, { tool: -1 }], [140, { tool: 0 }]],
    // one eyebrow, then the other
    [[420, { brows: 'one', eyes: 'left' }], [160, {}], [260, { brows: 'up' }]],
    // a word into the beard
    [[120, { mouth: 'flat' }], [110, {}], [130, { mouth: 'flat' }], [90, {}], [120, { mouth: 'flat' }]],
  ],
};

// A hand up to the beard, down it a few times, and away.
const stroke = eyes => [
  [80, { hand: [0, 5], eyes }], [80, { hand: [0, 2], eyes }], [260, { hand: [0, -1], eyes }],
  ...[0, 1, 2].flatMap(() => [[110, { hand: [0, 0], eyes }], [110, { hand: [0, 1], eyes }], [150, { hand: [0, 2], eyes }], [180, { hand: [0, -1], eyes }]]),
  [80, { hand: [0, 2], eyes }], [80, { hand: [0, 5], eyes }],
];
const chuckle = [0, 1, 2].flatMap(() => [[110, { mouth: 'open', head: [0, -1] }], [120, { mouth: 'open' }]]);
const cheer = [
  [120, { mouth: 'open', body: 1, eyes: 'glad' }],
  ...[0, 1, 2].flatMap(() => [[90, { mouth: 'grin', tool: -2 }], [190, { mouth: 'grin', tool: -3, head: [0, -1] }], [90, { mouth: 'grin', tool: -2 }], [130, { mouth: 'open', tool: 0 }]]),
  [500, { mouth: 'grin' }],
];
const sigh = [
  [420, { eyes: 'shut', head: [0, 0] }], [520, { eyes: 'shut', head: [0, 0], mouth: 'oh' }], [260, { eyes: 'shut', body: 1 }], [900, { eyes: 'shut', body: 1, head: [0, 1] }], [260, {}],
];

// `rest`: the look between times. `gap`: seconds between one thing and the next, least and most. `idle`: what
// they may do, each with how likely it is. `enter`: what they do as the mood comes on. `still`: shown even with reduced motion.
export const MOODS = {
  // the other one's turn
  wait: { rest: {}, gap: [2.2, 5.5], idle: who => [[7, blink], [1, blinks], [2, glance(TOWARDS[who])], [1, glance('down', 1300)], [0.7, glance(AWAY[who], 700)], ...HABITS[who].map(h => [0.6, h])] },
  // their own: looking it over
  turn: { rest: {}, gap: [1.8, 4], idle: who => [[6, blink], [1, blinks], [2, [[600, { eyes: 'left' }], [120, { eyes: 'shut' }], [700, { eyes: 'right' }]]], [1.6, glance('down', 1200)], [0.6, nod], ...HABITS[who].map(h => [0.5, h])] },
  // the computer at work
  think: { rest: { eyes: 'down' }, gap: [0.5, 1.4], idle: () => [[3, [[650, { eyes: 'left' }]]], [3, [[650, { eyes: 'right' }]]], [2, [[900, { brows: 'one', eyes: 'right', mouth: 'flat' }]]], [2, [[120, { eyes: 'shut' }]]], [1.6, stroke('down')], [1, stroke('left')]] },
  // one move from home
  keen: { rest: { brows: 'firm', mouth: 'smile' }, gap: [1.8, 3.6], idle: who => [[5, blink], [2, glance(TOWARDS[who], 800)], [2, [[150, { brows: 'up' }], [130, {}], [150, { brows: 'up' }]]], [1.2, HABITS[who][0]]] },
  // the other one is, or the clock is running out
  fret: {
    rest: { brows: 'sad', mouth: 'flat' }, gap: [1, 2.6],
    idle: who => [[4, blink], [2, blinks], [3, [[240, { eyes: 'left' }], [260, { eyes: 'right' }], [240, { eyes: 'left' }]]], [2, glance(TOWARDS[who], 700)], [2.5, [0, 1, 2, 3].map(k => [k ? 170 : 500, { drop: k }])]],
  },
  win: { rest: { mouth: 'smile', eyes: 'glad', flush: true }, enter: cheer, gap: [2.2, 4.8], still: true, idle: who => [[3, chuckle], [3, [[900, { eyes: 'rest', brows: 'up' }], [120, { eyes: 'shut' }], [500, { eyes: 'rest', brows: 'up' }]]], [1, [[110, { tool: -1 }], [260, { tool: -2, mouth: 'grin' }], [110, { tool: -1 }]]], [1.5, [[1000, { eyes: TOWARDS[who] }]]], [1, nod]] },
  lose: {
    rest: { brows: 'sad', eyes: 'down', mouth: 'sad', head: [0, 1], tool: 2 }, gap: [2.8, 6], still: true,
    enter: [[420, { brows: 'up', eyes: 'wide', mouth: 'oh', head: [0, 0], tool: 0 }], [520, { eyes: 'hurt', mouth: 'flat', head: [0, 0], tool: 0 }], [260, { eyes: 'shut', tool: 1 }], [900, { eyes: 'shut' }]],
    idle: who => [[4, [[170, { eyes: 'shut' }]]], [3, sigh], [2, [[420, { eyes: 'shut', head: [-1, 1] }], [420, { eyes: 'shut', head: [1, 1] }], [420, { eyes: 'shut', head: [-1, 1] }]]], [2, [[300, { eyes: 'rest' }], [1000, { eyes: TOWARDS[who] }], [160, { eyes: 'shut' }]]]],
  },
  // online, and gone from the page
  doze: { rest: { eyes: 'shut', head: [0, 1] }, gap: [1.4, 2], idle: () => [[5, [[1100, { head: [0, 0] }]]], [1, [[200, { head: [0, 2] }], [700, { eyes: 'wide', head: [0, 0] }], [900, { eyes: 'down', head: [0, 0] }]]]] },
  // on the menu, waiting to be asked
  menu: { rest: {}, gap: [2.4, 6], idle: who => [[7, blink], [1.5, glance(TOWARDS[who])], ...HABITS[who].map(h => [0.7, h])] },
};

export const MOMENTS = {
  // a game begins: a nod across the gorge
  hello: who => [[500, { eyes: TOWARDS[who] }], [150, { eyes: TOWARDS[who], head: [0, 1], cap: [0, 0] }], [170, { eyes: TOWARDS[who] }], [150, { eyes: TOWARDS[who], head: [0, 1] }], [500, { eyes: TOWARDS[who], mouth: 'smile' }]],
  // a piece of their own up
  built: () => [[90, { tool: 1, head: [0, 1], eyes: 'shut' }], [650, { eyes: 'down', mouth: 'smile' }], [120, { eyes: 'shut', mouth: 'smile' }], [450, { mouth: 'smile' }]],
  // one of the other's
  seen: who => [[160, { eyes: 'down' }], [650, { eyes: 'down', brows: 'up' }], [500, { eyes: TOWARDS[who] }]],
  // their opening claimed under the swap rule, or the claiming of it
  robbed: who => [[600, { eyes: 'wide', brows: 'up', mouth: 'oh', cap: [0, -1] }], [160, { eyes: 'shut' }], [900, { eyes: TOWARDS[who], brows: 'firm', mouth: 'flat' }]],
  claimed: who => [[300, { eyes: TOWARDS[who], mouth: 'smile' }], [420, { eyes: 'wink', mouth: 'smile' }], [600, { eyes: TOWARDS[who], mouth: 'smile' }]],
  // that wasn't it
  oops: () => [[320, { eyes: 'wide', brows: 'up', mouth: 'oh' }], [520, { eyes: 'hurt', mouth: 'flat', head: [0, 1] }], [700, { brows: 'sad', eyes: 'down', mouth: 'flat' }]],
  found: () => [[110, { head: [0, -1], mouth: 'smile', eyes: 'glad', tool: -1 }], [800, { mouth: 'smile', eyes: 'glad' }], [140, { mouth: 'smile', eyes: 'shut' }], [400, { mouth: 'smile' }]],
  // the other one has lost his temper with being tapped, over at his camp
  laugh: who => [[420, { eyes: TOWARDS[who], brows: 'up' }], ...[0, 1, 2].flatMap(() => chuckle).map(([ms, look]) => [ms, { ...look, eyes: 'glad', flush: true }]), [900, { mouth: 'grin', eyes: 'glad', flush: true }], [300, { mouth: 'smile', eyes: TOWARDS[who] }]],
  // asked to play
  picked: () => [[180, { eyes: 'wide', brows: 'up', head: [0, -1] }], [90, { eyes: 'shut' }], [900, { eyes: 'glad', mouth: 'smile' }], [120, { eyes: 'shut', mouth: 'smile' }], [600, { mouth: 'smile' }]],
  // tapped
  wink: () => [[90, { cap: [0, 1], eyes: 'shut' }], [520, { eyes: 'wink', mouth: 'smile' }], [500, { mouth: 'smile' }]],
  tickle: () => [[110, { eyes: 'wide', brows: 'up', mouth: 'oh', head: [0, -1] }], ...chuckle.map(([ms, look]) => [ms, { ...look, eyes: 'glad' }]), [400, { mouth: 'smile', eyes: 'glad' }]],
  peer: () => [[260, { eyes: 'left', brows: 'one' }], [260, { eyes: 'right', brows: 'one' }], [700, { eyes: 'wide', brows: 'up' }], [120, { eyes: 'shut' }]],
};
// Hello, across the gorge (online): a hand up, side to side, and a touch of the cap.
MOMENTS.wave = () => {
  const at = (x, y, ms, more = {}) => [ms, { palm: [x, y], eyes: 'glad', mouth: 'smile', ...more }];
  return [at(0, 6, 80), at(0, 2, 80), at(0, 0, 130), ...[0, 1, 2].flatMap(() => [at(-1, 0, 150), at(1, 0, 150)]), at(0, 0, 160), at(0, 0, 220, { cap: [0, 1] }), at(0, 3, 80), at(0, 7, 80), [500, { eyes: 'glad', mouth: 'smile' }]];
};
const WAVING = { palm: [0, 0], eyes: 'glad', mouth: 'smile' };      // the same, held still

const TAPS = ['wink', 'tickle', 'peer'];

// Draw a portrait on its canvas, a canvas pixel to each of the art's (the page scales it up crisply).
export function drawBuilder(canvas, who, look) {
  const art = builderArt(who, look), g = canvas.getContext('2d');
  if (canvas.width !== art.w) canvas.width = art.w;
  if (canvas.height !== art.h) canvas.height = art.h;
  g.clearRect(0, 0, art.w, art.h);
  art.px.forEach((c, i) => { if (c) { g.fillStyle = c; g.fillRect(i % art.w, Math.floor(i / art.w), 1, 1); } });
}

// One portrait on the page, kept alive. still(): no motion wanted.
export class Face {
  constructor(canvas, who, { still, mood = 'wait', rnd = Math.random }) {
    this.canvas = canvas; this.who = who; this.still = still; this.rnd = rnd;
    this.mood = mood; this.queue = []; this.last = null; this.drawn = ''; this.timer = 0; this.taps = 0; this.busy = this.rested = false;
    this.tick();
  }

  // How they are from now on. Nothing happens if they are so already.
  feel(mood) {
    if (mood === this.mood) return;
    this.mood = mood;
    const { enter } = MOODS[mood];
    this.rested = false;
    if (enter) this.queue = enter.slice();
    // something half done is finished first, unless the game is over
    if (enter || !this.busy) this.tick();
  }

  // Someone else sits here, or the same one: in this mood from now on. `fresh` has them come to it anew.
  be(who, mood, fresh) {
    if (who === this.who && !fresh) { this.feel(mood); return; }
    this.who = who; this.mood = ''; this.drawn = ''; this.queue = []; this.busy = false;
    this.feel(mood);
  }

  // Something has happened.
  does(moment) {
    if (moment === 'wave') { if (this.still()) this.held = Date.now() + 1500; else this.queue = MOMENTS.wave(this.who); this.tick(); return; }      // whatever has happened
    if (this.still() || MOODS[this.mood].still) return;         // once it is won or lost, nothing else matters
    this.queue = MOMENTS[moment](this.who);
    this.tick();
  }

  tapped() {
    if (this.still()) return;
    if (this.mood === 'lose') this.queue = [[260, { eyes: 'rest' }], [900, { eyes: 'rest', mouth: 'flat' }], [160, { eyes: 'shut' }]];      // a brave face
    else this.queue = MOMENTS[TAPS[this.taps++ % TAPS.length]](this.who);
    this.tick();
  }

  tick() {
    clearTimeout(this.timer);
    const m = MOODS[this.mood], seen = this.canvas.getClientRects().length > 0;
    let wait;
    this.busy = false;
    if (this.still() || !seen) {
      this.queue.length = 0;
      this.rested = false;
      const held = (this.held || 0) - Date.now();
      this.draw(held > 0 ? { ...m.rest, ...WAVING } : this.still() && !m.still ? {} : m.rest);
      wait = held > 0 ? held + 10 : 900;
    } else {
      // back from the last thing for a while, then on to the next
      if (!this.queue.length && this.rested) this.queue = this.next(m).slice();
      this.busy = this.queue.length > 0;
      this.rested = !this.busy;
      const [ms, look] = this.busy ? this.queue.shift() : [(m.gap[0] + (m.gap[1] - m.gap[0]) * this.rnd()) * 1000, {}];
      this.draw({ ...m.rest, ...look });
      wait = ms;
    }
    this.timer = setTimeout(() => this.tick(), wait);
  }

  // The next thing they do of their own accord: hardly ever the same one twice running, but for a blink.
  next(m) {
    const all = m.idle(this.who);
    const ways = all.map(([w, g], i) => [i === this.last && i > 0 ? 0 : w, g]);
    let k = this.rnd() * ways.reduce((s, [w]) => s + w, 0), i = 0;
    while (i < ways.length - 1 && (k -= ways[i][0]) >= 0) i++;
    this.last = i;
    return ways[i][1];
  }

  draw(look) {
    const key = JSON.stringify(look);
    if (key === this.drawn) return;
    this.drawn = key;
    drawBuilder(this.canvas, this.who, look);
  }
}
