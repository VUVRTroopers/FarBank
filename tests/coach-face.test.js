// The coach's face, the way his words are written out, and the notes of his voice.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FACES, WISPS, SIZE, faceArt } from '../js/coach-face.js';
import { WHY, SLIPS, SAY, TIPS } from '../js/coach-words.js';
import { lilt } from '../js/coach-voice.js';

globalThis.addEventListener ||= () => {};
const { plan, PACE, Teller } = await import('../js/telling.js');

const MOODS = ['plain', 'think', 'nod', 'glad', 'proud', 'oops', 'wince'];

// every phrase of his, with something put where each {name} goes
const lines = [];
const gather = v => { if (typeof v === 'string') lines.push(v.replace(/\{[^}]*\}/g, 'c5')); else if (v && typeof v === 'object') Object.values(v).forEach(gather); };
[WHY, SLIPS, SAY, TIPS].forEach(gather);

test('every mood has a face of its own, whole and in one size', () => {
  assert.deepEqual(Object.keys(FACES).sort(), [...MOODS].sort());
  const seen = new Set();
  for (const m of MOODS) {
    const ways = [{}, { mouth: 1 }, { mouth: 2 }, { blink: true }, ...WISPS.map((_, smoke) => ({ smoke }))];
    for (const how of ways) {
      const a = faceArt(m, how);
      assert.equal(a.w, SIZE); assert.equal(a.h, SIZE); assert.equal(a.px.length, SIZE * SIZE, `${m} ${JSON.stringify(how)}`);
      for (const p of a.px) assert.ok(!p || /^(#[0-9a-f]{3,8}|rgba\([\d., ]+\))$/i.test(p), `${m}: ${p}`);
    }
    const rest = faceArt(m).px.join();
    assert.ok(!seen.has(rest), `${m} looks like another mood`); seen.add(rest);
    const shapes = new Set([0, 1, 2].map(mouth => faceArt(m, { mouth }).px.join()));      // a grin is as wide open as he goes
    assert.ok(shapes.size > 1, `${m} moves his mouth`);
  }
});

test('every line he has can be told: in order, all of it, soon enough, with room between syllables', () => {
  assert.ok(lines.length > 60);
  for (const text of [...lines, lines.join(' ')]) {
    const { at, syllables, span } = plan(text);
    assert.equal(at.length, text.length);
    for (let i = 1; i < at.length; i++) assert.ok(at[i] >= at[i - 1], text);
    assert.ok(span <= PACE.most + 1e-6 && span >= at[at.length - 1]);
    assert.ok(syllables.length > 0 && syllables.length <= 28, `${syllables.length} in "${text.slice(0, 60)}"`);
    syllables.forEach((s, j) => {
      assert.ok('aeiou'.includes(s.vowel) && s.vowel.length === 1, `${s.vowel} in "${text}"`);
      assert.ok(s.at >= 0 && s.at <= span && s.for > 0 && s.for <= 210);
      if (j) assert.ok(s.at - syllables[j - 1].at >= 121.9, text);
    });
  }
  assert.deepEqual(plan('').syllables, []);
  assert.equal(plan('Not that one.').syllables.at(-1).end, 'down');
  assert.equal(plan('Nothing beats it!').syllables.at(-1).end, 'up');
});

test('his voice stays within reach, and is lower for a slip than for a fine move', () => {
  const { syllables } = plan('That is the strongest. It is the missing piece between b6 and d7: now they work together.');
  const mean = {};
  for (const m of MOODS) {
    let sum = 0, n = 0;
    for (let k = 0; k < 40; k++) for (const v of lilt(syllables, m)) { assert.ok(Number.isInteger(v) && v >= -3 && v <= 8, `${m} ${v}`); sum += v; n++; }
    mean[m] = sum / n;
  }
  assert.ok(mean.glad > mean.plain && mean.proud > mean.plain);
  assert.ok(mean.oops < mean.nod && mean.wince < mean.nod);
});

test('with reduced motion the words are all there at once and he barely clears his throat', () => {
  const el = () => ({ className: '', textContent: '', replaceChildren(...k) { this.kids = k; }, isConnected: true, style: {}, getContext: () => new Proxy({}, { get: () => () => ({ data: [] }), set: () => true }) });
  const old = globalThis.document, dpr = globalThis.devicePixelRatio;
  globalThis.document = { createElement: el }; globalThis.devicePixelRatio = 1; globalThis.window ||= globalThis;
  try {
    let heard = null, told = 0;
    const t = new Teller({ still: () => true, speak: (s, mood, after) => { heard = { s, mood, after }; return () => {}; } });
    const words = el(), takes = t.tell({ text: 'Nothing beats it. It brings d7 home.', words, face: el(), mood: 'glad', unit: () => 2, told: () => told++ });
    assert.equal(takes, 0); assert.equal(told, 1);
    assert.equal(words.kids.map(k => k.textContent).join('|'), 'Nothing beats it. It brings d7 home.|');
    assert.equal(heard.s.length, 3); assert.equal(heard.mood, 'glad'); assert.equal(heard.after, 0);
    t.finish(); t.hush(); assert.equal(told, 1);
    // cut short in the middle, he leaves his words whole, and whatever waits for them still comes
    globalThis.requestAnimationFrame = () => 0;
    const u = new Teller({ still: () => false, speak: () => null }), said = el();
    assert.ok(u.tell({ text: 'Not that one.', words: said, face: el(), mood: 'oops', unit: () => 2, told: () => told++ }) > 200);
    assert.equal(said.kids.map(k => k.textContent).join('|'), '|Not that one.'); assert.equal(told, 1);
    u.hush(); assert.equal(said.kids.map(k => k.textContent).join('|'), 'Not that one.|'); assert.equal(told, 2);
  } finally { delete globalThis.requestAnimationFrame; globalThis.document = old; globalThis.devicePixelRatio = dpr; }
});
