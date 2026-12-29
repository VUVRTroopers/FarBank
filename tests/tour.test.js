// The tutorial: what the old man says and what it lights up, and the little game he plays through.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STEPS, LIGHTS, LINES, FIRST, ANSWER, BRIDGE, WALL, SIZE, position, waysHome } from '../js/tour.js';
import { TOUR, TOUR_REPLIES } from '../js/coach-words.js';
import { marked } from '../js/telling.js';
import { neighbours, winningPath, WOOD, STONE, EMPTY } from '../js/hex.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const lines = Object.entries(TOUR).flatMap(([k, v]) => (typeof v === 'string' ? [[k, v]] : Object.entries(v).map(([h, w]) => [`${k}.${h}`, w])));

test('Picked-out words come out of a line, and what is left reads as he says it', () => {
  assert.deepEqual(marked('Mind the {far:far bank}, friend.'), { text: 'Mind the far bank, friend.', marks: [{ name: 'far', from: 9, to: 17 }] });
  assert.deepEqual(marked('No more than that.'), { text: 'No more than that.', marks: [] });
  const two = marked('{undo:Undo} or {hint:Hint}');
  assert.equal(two.text, 'Undo or Hint');
  for (const m of two.marks) assert.equal(two.text.slice(m.from, m.to).toLowerCase(), m.name);
});

test('Every step has its words, and every word of his has a step', () => {
  for (const s of STEPS) assert.ok(TOUR[s.id], `nothing to say at ${s.id}`);
  const used = new Set([...STEPS.map(s => s.id), 'looked']);
  for (const k of Object.keys(TOUR)) assert.ok(used.has(k), `${k} is never said`);
  assert.equal(new Set(STEPS.map(s => s.id)).size, STEPS.length);
  assert.ok(Object.values(TOUR_REPLIES).every(t => t && t.length <= 16), 'a reply has to fit on a button');
});

test('His lines are short, and none is left with a stray brace', () => {
  for (const [k, line] of lines) {
    const { text } = marked(line);
    assert.ok(text.length <= 190, `${k} is ${text.length} letters`);
    assert.ok(!/[{}]/.test(text), `${k}: ${text}`);
  }
});

test('Every picked-out word lights something up, and what it lights is on the page', () => {
  const said = new Set();
  for (const [k, line] of lines) for (const m of marked(line).marks) {
    said.add(m.name);
    assert.ok(Object.hasOwn(LIGHTS, m.name), `${k} picks out "${m.name}", which lights nothing`);
  }
  for (const [name, L] of Object.entries(LIGHTS)) {
    assert.ok(said.has(name), `${name} is never said`);
    assert.ok(['gold', 'wood', 'stone'].includes(L.tone), name);
    assert.ok(L.el || L.at || L.on, `${name} does nothing`);
    for (const [, id] of (L.el || '').matchAll(/#([\w-]+)/g)) assert.ok(html.includes(`id="${id}"`), `${name}: there is no #${id}`);
    const value = /value=(\w+)/.exec(L.el || '');
    if (value) assert.match(html, new RegExp(`name="mode" value="${value[1]}"`), name);
  }
});

test('Whatever word is pressed, something answers each time', () => {
  for (const [name, L] of Object.entries(LIGHTS)) {
    if (L.el || L.at) continue;                                    // a ring goes round it
    const did = [], host = new Proxy({}, { get: (_, what) => (...args) => did.push([what, ...args]) });
    const tour = { cells: [1], once: () => {}, after: fn => fn() };   // it has been up once already
    for (let press = 1; press <= 2; press++) { L.on(host, tour, true); assert.equal(did.length, press, `${name} says nothing when it is pressed`); }
  }
});

test('The light on a thing is laid over it, so nothing can cut it off', () => {
  const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  assert.match(css, /\.ring::before \{[^}]*box-shadow/);
  assert.doesNotMatch(css, /\.lit-up[^{]*\{[^}]*(outline|box-shadow)/);
  assert.match(html, /id="tour-rings"/);
});

test('He speaks of every kind of game, the coach, and the settings', () => {
  const all = lines.map(([, l]) => l).join(' ');
  for (const name of ['solo', 'duo', 'online', 'watch', 'training', 'coach', 'music', 'light', 'motion', 'rules']) assert.match(all, new RegExp(`\\{${name}:`), name);
});

test('The bridge and the wall he shows are whole, and as short as can be', () => {
  for (const [pieces, side] of [[BRIDGE, WOOD], [WALL, STONE]]) {
    const cells = new Int8Array(SIZE * SIZE);
    for (const [c, p] of pieces) { assert.equal(p, side); cells[c] = p; }
    assert.equal(winningPath(cells, SIZE, side)?.length, SIZE);
    assert.equal(pieces.length, SIZE);
  }
});

test('Whichever neighbour the player builds on, their game goes on to a win of one build', () => {
  const round = neighbours(SIZE, FIRST);
  assert.deepEqual(Object.keys(LINES).map(Number).sort((a, b) => a - b), [...round].sort((a, b) => a - b));
  assert.ok(!round.includes(ANSWER), "the Mason's answer leaves all six free");
  for (const cell of round) {
    const line = LINES[cell], short = [FIRST, ANSWER, ...line.slice(0, -1)];
    assert.equal(line[0], cell);
    const g = position(short);                    // throws if any of it can't be played
    assert.equal(g.over, false);
    assert.equal(g.toMove, WOOD);
    const ways = waysHome(short, line.at(-1));
    assert.equal(ways[0], line.at(-1));
    assert.ok(ways.length >= 1 && ways.every(c => g.cells[c] === EMPTY && neighbours(SIZE, ways[0]).concat(ways[0]).includes(c)), 'they all lie together');
    for (const last of ways) assert.equal(position([...short, last]).winner, WOOD);
    const cells = Int8Array.from(g.cells);
    for (let i = 0; i < cells.length; i++) if (cells[i] === EMPTY) { cells[i] = STONE; assert.equal(winningPath(cells, SIZE, STONE), null, 'the Mason was not about to win'); cells[i] = EMPTY; }
  }
});
