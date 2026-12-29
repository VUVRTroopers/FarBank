// The tutorial: the old man of the cabin shows a newcomer round. A few builds on a small board, the menu, the
// settings, and a way into a first game. His words are in coach-words.js (TOUR); this is what goes with them:
// the order of it, what each picked-out word lights up, and what the player gets to try.
//
// He keeps one card, in one place and of one size, while everything else moves behind it. Nothing the player
// has is touched: their own game is put aside, and the menu and the settings are only shown, not changed.

import { EMPTY, WOOD, STONE, HexGame, neighbours, winningPath } from './hex.js';
import { TOUR, TOUR_REPLIES } from './coach-words.js';
import { marked } from './telling.js';
import { Rings, placeOf } from './ring.js';

export const SIZE = 7;
const at = (r, c) => r * SIZE + c;
const run = (...rc) => rc.map(([r, c]) => at(r, c));

// ---- on the board --------------------------------------------------------------------------------
// what each builder is after: a finished bridge, and a finished wall
export const BRIDGE = run([4, 0], [4, 1], [3, 2], [3, 3], [2, 4], [2, 5], [2, 6]).map(cell => [cell, WOOD]);
export const WALL = run([0, 4], [1, 3], [2, 3], [3, 2], [4, 2], [5, 2], [6, 1]).map(cell => [cell, STONE]);

// The player's first build and the Mason's answer. The next goes on any of its six neighbours, and each has a
// line of its own from there, builder by builder in turn, to one deck short of the far bank.
export const FIRST = at(3, 3), ANSWER = at(2, 5);
export const LINES = Object.fromEntries([
  [[3, 4], [1, 4], [3, 2], [4, 3], [3, 5], [2, 1], [4, 1], [5, 2], [4, 0], [5, 4], [3, 6]],
  [[2, 4], [3, 5], [1, 5], [1, 3], [3, 2], [2, 1], [4, 1], [4, 3], [4, 0], [5, 1], [1, 6]],
  [[2, 3], [3, 4], [1, 4], [0, 5], [1, 5], [2, 1], [3, 2], [4, 2], [4, 1], [5, 1], [4, 0], [4, 4], [1, 6]],
  [[3, 2], [3, 5], [2, 4], [1, 3], [1, 5], [4, 3], [4, 1], [2, 1], [4, 0], [5, 2], [1, 6]],
  [[4, 2], [2, 1], [3, 4], [4, 4], [3, 5], [1, 3], [4, 1], [5, 1], [4, 0], [5, 3], [3, 6]],
  [[4, 3], [2, 2], [4, 4], [5, 4], [3, 5], [1, 3], [3, 2], [5, 2], [4, 1], [2, 1], [4, 0], [4, 5], [3, 6]],
].map(line => [at(...line[0]), run(...line)]));
const USUAL = at(3, 4);

export function position(moves) {
  const g = new HexGame({ n: SIZE, swap: false });
  for (const m of moves) if (!g.play(m)) throw new Error(`The tour's move ${m} can't be made`);
  return g;
}

// The builds that finish the bridge from there, `best` first.
export function waysHome(moves, best) {
  const g = position(moves), won = cell => { const c = Int8Array.from(g.cells); c[cell] = WOOD; return !!winningPath(c, SIZE, WOOD); };
  return [best, ...g.cells.keys()].filter((c, i, all) => g.cells[c] === EMPTY && all.indexOf(c) === i && won(c));
}

// ---- the order of it -----------------------------------------------------------------------------
// where: what is on show behind the card. try: what the player does there.
export const STEPS = [
  { id: 'welcome', mood: 'glad' },
  { id: 'wood', where: 'board', sign: ['Bank to bank', WOOD] },
  { id: 'stone', where: 'board', sign: ['Falls to falls', STONE] },
  { id: 'build', where: 'board', mood: 'glad', try: 'build' },
  { id: 'join', where: 'board', mood: 'nod', try: 'build' },
  { id: 'look', where: 'board', try: 'look', sign: ['A closer look', null] },
  { id: 'finish', where: 'board', mood: 'think', try: 'build' },
  { id: 'won', where: 'board', mood: 'proud', sign: ['The bridge is built!', WOOD] },
  { id: 'tools', where: 'tools', sign: ['Your tools', null] },
  { id: 'solo', where: 'menu', mode: 'cpu' },
  { id: 'coach', where: 'menu', mode: 'cpu', mood: 'glad' },
  { id: 'company', where: 'menu', mode: 'cpu' },
  { id: 'training', where: 'menu', mode: 'cpu', mood: 'proud' },
  { id: 'settings', where: 'settings' },
  { id: 'bye', where: 'menu', mode: null, mood: 'proud' },
];

// ---- what the picked-out words light up ----------------------------------------------------------
// tone: the colour of the words and of the light. el: the thing on the page, or at: in the scenery, that a ring
// goes round. on: what else happens; `again` when the player has pressed the word to see what it is about.
const tab = mode => `#f-mode label:has(input[value=${mode}])`;
const row = id => `#settings label:has(#${id})`;
export const LIGHTS = {
  cabin: { tone: 'gold', at: 'cabin', on: h => h.greet() },
  wood: { tone: 'wood', el: '#card-1' },
  bridge: { tone: 'wood', on: (h, t, again) => (again ? t.after(() => h.chain(BRIDGE)) : t.once(() => h.putUp(BRIDGE))) },
  banks: { tone: 'wood', on: (h, t, again) => h.borders(WOOD, null, again) },
  stone: { tone: 'stone', el: '#card-2' },
  wall: { tone: 'stone', on: (h, t, again) => (again ? t.after(() => h.chain(WALL)) : t.once(() => h.putUp(WALL))) },
  falls: { tone: 'stone', on: (h, t, again) => h.borders(STONE, null, again) },
  glow: { tone: 'gold', on: (h, t) => h.sparkle(t.cells) },
  around: { tone: 'gold', on: (h, t) => h.sparkle(t.cells) },
  zoom: { tone: 'gold', el: '#zoom', on: h => h.gesture(true) },
  fit: { tone: 'gold', el: '#zoom-fit' },
  gap: { tone: 'gold', on: (h, t) => h.sparkle(t.cells) },
  far: { tone: 'wood', on: (h, t, again) => h.borders(WOOD, 'far', again) },
  undo: { tone: 'gold', el: '#act-undo' },
  hint: { tone: 'gold', el: '#act-hint' },
  moves: { tone: 'gold', el: '#act-moves' },
  resign: { tone: 'gold', el: '#act-resign' },
  solo: { tone: 'gold', el: tab('cpu') },
  level: { tone: 'gold', el: '#f-level' },
  size: { tone: 'gold', el: '#f-size' },
  clock: { tone: 'gold', el: '#f-clock' },
  coach: { tone: 'gold', el: '#f-coach', on: h => h.showMode('cpu', { coach: true }) },
  swap: { tone: 'gold', el: '.toggle:has(#opt-swap)' },
  duo: { tone: 'gold', el: tab('local'), on: h => h.showMode('local') },
  online: { tone: 'gold', el: tab('online'), on: h => h.showMode('online') },
  watch: { tone: 'gold', el: tab('watch'), on: h => h.showMode('watch') },
  training: { tone: 'gold', el: tab('puzzle'), on: h => h.showMode('puzzle') },
  trail: { tone: 'gold', el: '#f-grade' },
  music: { tone: 'gold', el: row('set-music') },
  river: { tone: 'gold', el: row('set-ambience') },
  light: { tone: 'gold', el: '#f-light' },
  motion: { tone: 'gold', el: '#f-motion' },
  rules: { tone: 'gold', el: '#menu-rules' },
};

const $ = id => document.getElementById(id);
const wait = ms => new Promise(r => setTimeout(r, ms));
const lineOf = v => (typeof v === 'string' ? [v] : Object.values(v));

// `host` is the game (main.js): it moves the scenery, and says how the player is playing.
export class Tour {
  constructor(host) {
    this.host = host;
    this.on = false;           // being shown round
    this.k = -1; this.tok = 0;
    this.cells = [];           // where the player may build just now
    this.lit = [];             // elements lit up
    this.rings = new Rings($('tour-rings'));
    this.picked = 0;           // counts the words pressed, so that nothing late lights up for one before
    this.choice = USUAL;       // which neighbour they built on
    this.last = null;          // and where they finished the bridge
    this.busy = false;         // something is playing out: no going on yet
    this.touch = matchMedia('(pointer: coarse)').matches;
  }

  bind() {
    const click = (id, fn) => $(id).addEventListener('click', () => { if (this.on) { this.host.click(); fn(); } });
    click('tour-go', () => this.next());
    click('tour-back', () => { if (!this.busy && this.k > 0) this.go(this.k - 1); });
    click('tour-out', () => this.leave());
    click('tour-game', () => this.leave('game'));
    click('tour-train', () => this.leave('training'));
    click('tour-menu', () => this.leave());
    addEventListener('keydown', e => { if (this.on && e.key === 'Escape' && !document.querySelector('dialog:modal')) { e.preventDefault(); this.leave(); } });
    // a tap on what is only being shown: the way on gives a hop
    addEventListener('pointerdown', e => {
      if (!this.on || !this.led || $('tour').contains(e.target)) return;
      const b = [$('tour-go'), $('tour-game')].find(x => !x.hidden);
      b.classList.remove('hop'); void b.offsetWidth; b.classList.add('hop');
    }, true);
    // a picked-out word can be pressed: what it is about is lit up alone
    $('tour-text').addEventListener('click', e => { const el = e.target.closest('.key'); if (this.on && el && el.light) { this.host.click(); this.light(el.light, el, true); } });
    addEventListener('pointerdown', e => { this.touch = e.pointerType === 'touch' || e.pointerType === 'pen'; }, true);
  }

  get step() { return this.on ? STEPS[this.k] : null; }
  get builder() { return this.on && this.k >= STEPS.findIndex(s => s.try); }     // the Woodsman is the player from here on
  get led() { const s = this.step; return !!s && (s.where === 'menu' || s.where === 'settings'); }      // round things that aren't to be touched yet

  // From the top. `greeting`: over whatever is on show, for someone who hasn't asked for it.
  async start({ greeting = false } = {}) {
    this.leave('nowhere');
    this.on = true; this.k = 0;
    const tok = ++this.tok;
    this.choice = USUAL; this.last = null;
    if (!greeting && !await this.begin()) return;
    if (tok === this.tok) this.go(0);
  }

  // The little board goes up, and the card with it.
  async begin() {
    const tok = this.tok;
    this.card(false);
    const up = await this.host.begin();
    return up && tok === this.tok;
  }

  async go(k) {
    const s = STEPS[k], tok = ++this.tok, live = () => this.on && tok === this.tok;
    this.host.hush();
    this.dark();
    this.k = k; this.cells = []; this.looked = false; this.shown = null;
    this.busy = false;
    if (s.where && !this.host.begun()) {
      if (!await this.begin()) return;
    }
    if (!live()) return;
    this.card(true);
    this.host.scene(s.where || 'board', s);
    this.ready = this.set(s, live);
    if (s.where) this.host.sign(...(s.sign || ['Your turn', WOOD]));
    this.say(TOUR[s.id], s.mood);
    if (this.fresh) { this.measure(); this.host.layout(); }      // now that his face is there too
    if (!s.try) this.host.focus('card');
    else this.ready.then(() => { if (live()) this.host.focus('board'); });
  }

  // The board as the step wants it, and what the player may do on it.
  async set(s, live) {
    const h = this.host, line = LINES[this.choice], short = [FIRST, ANSWER, ...line.slice(0, -1)];
    if (s.id === 'wood' || s.id === 'stone' || s.id === 'build') { await h.stand([], live); if (s.try && live()) this.offer([FIRST]); }
    else if (s.id === 'join') { await h.stand([FIRST, ANSWER], live); if (live()) this.offer(neighbours(SIZE, FIRST)); }
    else if (s.id === 'look') await h.stand([FIRST, ANSWER, ...line.slice(0, 2)], live);
    else if (s.id === 'finish') { await h.stand(short, live); if (live()) this.offer(waysHome(short, line.at(-1))); }
    else if (s.id === 'won' || s.id === 'tools') await h.stand([...short, this.last ?? line.at(-1)], live);
  }

  offer(cells) { this.cells = cells; this.host.offer(cells); }
  allows(cell) { return this.cells.includes(cell); }
  notThere() { this.host.sparkle(this.cells); }         // a build somewhere else

  // The player has built.
  async built(cell) {
    const s = this.step;
    if (!s || s.try !== 'build') return;
    const tok = this.tok, live = () => this.on && tok === this.tok;
    this.cells = [];
    this.wait(true);
    if (s.id === 'join') { this.choice = cell; this.last = null; }
    if (s.id === 'finish') { this.last = cell; return; }                       // the win plays out, and won() comes after it
    await wait(this.host.reduced() ? 250 : 900);
    if (!live()) return;
    this.host.play(s.id === 'build' ? ANSWER : LINES[this.choice][1]);
    await wait(this.host.reduced() ? 250 : 800);
    if (live()) this.go(this.k + 1);
  }
  won() { if (this.step?.id === 'finish') this.go(this.k + 1); }

  // The view moved in or out.
  async zoomed(z) {
    const s = this.step;
    if (!s || s.try !== 'look' || this.busy) return;
    if (!this.looked && z > 1.3) {
      this.looked = true;
      const tok = this.tok;
      await wait(this.host.reduced() ? 100 : 700);
      if (tok !== this.tok) return;
      this.dark();
      this.label();
      this.say(TOUR.looked, 'glad');
    } else if (this.looked && z < 1.02) this.go(this.k + 1);
  }

  next() {
    const s = this.step;
    if (!s || this.busy || this.host.hurried()) return;            // the first press only has him say the rest of it at once
    if (s.try === 'build') { if (this.cells.length) this.host.play(this.cells.includes(USUAL) ? USUAL : this.cells[0]); return; }
    if (s.try === 'look' && !this.looked) { this.host.leanIn([FIRST, this.choice]); return; }
    if (s.try === 'look') { this.busy = true; this.host.leanOut(); }
    this.go(this.k + 1);
  }

  wait(on) { this.busy = on; $('tour').classList.toggle('waiting', on); $('tour-go').disabled = $('tour-back').disabled = on; }

  // ---- the card ----
  say(line, mood = 'plain') {
    const twice = this.host.twice(this.touch), how = this.touch && (twice || line !== TOUR.build) ? 'tap' : twice ? 'twice' : 'click';
    const { text, marks } = marked(typeof line === 'string' ? line : line[how] || line.click);
    this.host.say({ text, marks, mood, words: $('tour-text'), face: $('tour-face'), reach: (m, el) => this.light(m.name, el) });
  }

  card(on) {
    const el = $('tour');
    this.fresh = on && el.hidden;
    el.hidden = !on;
    document.documentElement.classList.toggle('touring', on);
    if (!on) return;
    this.wait(false);
    this.label();
    const pegs = $('tour-pegs');
    if (pegs.childElementCount !== STEPS.length) pegs.replaceChildren(...STEPS.map(() => document.createElement('i')));
    [...pegs.children].forEach((p, i) => { p.className = i < this.k ? 'done' : i === this.k ? 'now' : ''; });
  }

  label() {
    const s = STEPS[this.k], bye = s.id === 'bye', R = TOUR_REPLIES;
    $('tour-go').textContent = s.id === 'welcome' ? R.start : s.try && !this.looked ? R.you : R.next;
    $('tour-go').classList.toggle('primary', !s.try || !!this.looked);
    $('tour-out').textContent = s.id === 'welcome' ? R.no : R.skip;
    $('tour-back').hidden = $('tour-pegs').hidden = s.id === 'welcome' || bye;
    $('tour-go').hidden = $('tour-out').hidden = bye;
    for (const [id, text] of [['tour-game', R.game], ['tour-train', R.training], ['tour-menu', R.menu]]) { $(id).hidden = !bye; $(id).textContent = text; }
  }

  // As tall as the longest thing he has to say, so the card never changes size nor its buttons their place.
  measure() {
    const words = $('tour-text'), said = $('tour-says'), held = [...words.childNodes];
    said.style.minHeight = '';
    let tall = 0;
    for (const line of Object.values(TOUR).flatMap(lineOf)) { words.textContent = marked(line).text; tall = Math.max(tall, said.offsetHeight); }
    words.replaceChildren(...held);
    said.style.minHeight = `${tall}px`;
    document.documentElement.style.setProperty('--tour-h', `${$('tour').offsetHeight}px`);
  }

  // ---- lights ----
  // A picked-out word, as he comes to it: what he has spoken of stays lit until he is done with it. Pressed
  // (`again`), it is the only one lit, and so is what it is about.
  light(name, el, again = false) {
    const L = LIGHTS[name];
    if (!L) return;
    if (again) {
      this.unlight();
      for (const k of $('tour-text').querySelectorAll('.now')) k.classList.remove('now');
      el.classList.add('now');
    }
    el.light = name;
    el.classList.add(L.tone, 'lit');
    const thing = L.el && document.querySelector(L.el);
    if (L.on) L.on(this.host, this, again);
    if (L.at) this.rings.add(() => this.host.placeOf(L.at), L.tone);
    if (!thing || !placeOf(thing) && !thing.closest('dialog')) return;         // not on this screen
    thing.classList.add('lit-up');
    this.lit.push(thing);
    this.host.intoView(thing);
    this.rings.add(() => placeOf(thing), `${L.tone} ${thing.closest('dialog') ? 'sheet' : ''} ${thing.closest('.tabs') ? 'inside' : thing.closest('dialog') || thing.matches('.wbtn') ? 'near' : ''}`);
  }
  // Something that goes up on the board once it is clear, and only once.
  once(fn) {
    if (this.shown) return;
    const tok = this.tok;
    this.shown = this.ready?.then(() => { if (this.on && tok === this.tok) return fn(); });
  }
  // And what is to be done with it once it is up, if that is still what is being asked about.
  after(fn) {
    const p = this.picked;
    Promise.resolve(this.shown).then(() => { if (this.on && p === this.picked) fn(); });
  }
  unlight() {
    this.picked++;
    for (const el of this.lit) el.classList.remove('lit-up');
    this.lit = [];
    this.rings.clear();
    this.host.borders(0);
    this.host.chain(null);
    this.host.gesture(false);
  }
  dark() {
    this.unlight();
    this.host.offer([]);
  }

  // ---- leaving ----
  // The end of it, by whatever way: to a first game, to Training, to the menu, or 'nowhere' (something else is
  // starting already, and the tour only clears away what is its own).
  leave(to = 'menu') {
    if (!this.on) return;
    this.dark();
    this.on = false; this.tok++;
    this.wait(false);
    this.host.hush();
    this.card(false);
    this.host.done(to);
  }
}
