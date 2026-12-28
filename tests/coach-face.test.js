// The coach's face, the way his words are written out, and the notes of his voice.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FACES, WISPS, SIZE, faceArt } from '../js/coach-face.js';
import { WHY, SLIPS, SAY, TIPS } from '../js/coach-words.js';
import { phrase, talk } from '../js/coach-voice.js';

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

const LINE = 'That is the strongest. It is the missing piece between b6 and d7: now they work together.';

test('his talk rises when he is pleased and falls for a slip, and never strays far', () => {
  const mean = {}, home = {};
  for (const m of MOODS) {
    let sum = 0, n = 0;
    for (let i = 0; i < 40; i++) {
      const notes = phrase(plan(LINE).syllables, m), end = notes.filter(x => x.end).pop();
      for (const x of notes) { assert.ok(Number.isInteger(x.k) && x.k >= -3 && x.k <= 8, `${m} ${x.k}`); sum += x.k; n++; }
      home[m] = end.k - notes[0].k;
      // it slides home from below if he is pleased or wondering, and sags down to it if not
      assert.equal(end.bend < 0, ['think', 'glad', 'proud'].includes(m), m);
    }
    mean[m] = sum / n;
  }
  assert.ok(mean.proud > mean.glad && mean.glad > mean.nod && mean.nod > mean.oops && mean.plain > mean.oops, JSON.stringify(mean));
  assert.ok(home.glad > 0 && home.proud > 0 && home.oops < 0 && home.wince < 0, JSON.stringify(home));
});

test('a note for every word that matters, in time with the writing and never in a rattle', () => {
  for (const m of MOODS) for (const text of [LINE, 'Yes.', 'It\'s one of these.', 'Not that one: the Mason answers at c4.', '9']) {
    const { syllables, span } = plan(text), notes = phrase(syllables, m), said = notes.filter(n => !(n.last && !n.end));
    for (const s of syllables) if (s.stress || s.end) assert.ok(said.some(n => Math.abs(n.t - s.at / 1000) < 0.02), `${m}: "${text}" at ${s.at}`);
    notes.forEach((n, i) => { assert.ok(n.for > 0.1 && n.t >= 0 && n.t < span / 1000 + 0.2, `${m}: "${text}" ${n.t}`); if (i && !n.end && !notes[i - 1].end) assert.notEqual(n.k, notes[i - 1].k); });
    assert.equal(notes.filter(n => n.end && n.last).length, 1);
  }
  const { syllables } = plan(LINE), a = phrase(syllables, 'plain').map(n => n.k).join(), more = new Set(Array.from({ length: 30 }, () => phrase(syllables, 'plain').map(n => n.k).join()));
  assert.ok(more.size > 5, `${a}: ${more.size} ways to say it`);
});

test('he talks on the game\'s own log and string, in the music\'s key, and hushes when asked', () => {
  const made = [], param = () => ({ value: 1, set: [], setValueAtTime(v, t) { this.set.push([v, t]); }, setTargetAtTime(v, t) { this.set.push([v, t]); } });
  const node = more => ({ connect(to) { return to; }, disconnect() {}, ...more });
  const ctx = { currentTime: 1, createGain: () => node({ gain: param() }), createBufferSource: () => { const s = node({ playbackRate: param(), start(t) { s.at = t; }, stop(t) { s.to = t; } }); made.push(s); return s; } };
  const sound = { ctx, key: 2, sfx: node(), music: { send: node(), tuned: of => of }, pluckBuffer: () => ({ buf: 'string', tune: 1 }) }, { syllables } = plan(LINE);
  const hush = talk(sound, syllables, 'plain', 200), last = made.filter(s => s.buffer === 'log').pop();
  assert.ok(made.some(s => s.buffer === 'log') && made.some(s => s.buffer === 'string'));
  assert.ok(made.every(s => s.at >= 1.2 - 0.001 && s.at < 6 && s.playbackRate.set.every(([v]) => v > 0.5 && v < 4)));
  assert.ok(Math.abs(last.playbackRate.set.pop()[0] - 2 ** (2 / 12)) < 1e-9);          // home, in the key
  hush();
  assert.ok(made.every(s => s.to <= 1.2));
  assert.equal(typeof talk(sound, [], 'plain'), 'function');
});

test('with reduced motion the words are all there at once, to a few notes', () => {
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
    // picked-out words are in an element of their own, and noticed as he gets to them, in their order
    const made = []; globalThis.document = { createElement: () => { const e = el(); e.append = (...k) => { e.kids = k; }; made.push(e); return e; } };
    const met = [], marks = [{ name: 'undo', from: 0, to: 4 }, { name: 'hint', from: 8, to: 12 }];
    t.tell({ text: 'Undo or Hint.', words, face: el(), unit: () => 2, marks, reach: (m, e) => met.push([m.name, e.className, e.kids.map(k => k.textContent).join('|')]) });
    assert.deepEqual(met, [['undo', 'key', 'Undo|'], ['hint', 'key', 'Hint|']]);
    assert.equal(words.kids.map(k => (k.kids ? `[${k.kids[0].textContent}]` : k.textContent)).join(''), '[Undo] or [Hint].');
    globalThis.document = { createElement: el };
    // cut short in the middle, he leaves his words whole, and whatever waits for them still comes
    globalThis.requestAnimationFrame = () => 0;
    const u = new Teller({ still: () => false, speak: () => null }), said = el();
    assert.ok(u.tell({ text: 'Not that one.', words: said, face: el(), mood: 'oops', unit: () => 2, told: () => told++ }) > 200);
    assert.equal(said.kids.map(k => k.textContent).join('|'), '|Not that one.'); assert.equal(told, 1);
    u.hush(); assert.equal(said.kids.map(k => k.textContent).join('|'), 'Not that one.|'); assert.equal(told, 2);
  } finally { delete globalThis.requestAnimationFrame; globalThis.document = old; globalThis.devicePixelRatio = dpr; }
});
