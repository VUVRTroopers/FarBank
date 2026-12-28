// The coach's face, the way his words are written out, and the notes of his voice.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FACES, WISPS, SIZE, faceArt } from '../js/coach-face.js';
import { WHY, SLIPS, SAY, TIPS } from '../js/coach-words.js';
import { lilt, utter } from '../js/coach-voice.js';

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

// The pitch of a stretch of sound, in hertz, by how far along it looks most like itself; 0 if nothing does.
function pitchAt(x, from, rate = 16000, n = 640) {
  let best = 0, lag = 0;
  const like = l => { let a = 0, b = 0, c = 0; for (let i = from; i < from + n; i++) { a += x[i] * x[i + l]; b += x[i] ** 2; c += x[i + l] ** 2; } return a / Math.sqrt(b * c || 1); };
  for (let l = 45; l < 250; l++) { const v = like(l); if (v > best + 0.02) { best = v; lag = l; } }
  return best > 0.6 ? rate / lag : 0;
}
const LINE = 'Strong! d4 is stronger still. It heads off c3 from a distance, with room to answer.';

test('his voice is as loud in every mood, starts and ends in silence, and lasts as long as his words', () => {
  for (const mood of MOODS) for (const text of [LINE, 'Yes.', 'It\'s one of these.']) {
    const { syllables } = plan(text), x = utter(syllables, mood, 110), last = syllables[syllables.length - 1];
    assert.ok(x.every(Number.isFinite), `${mood}: ${text}`);
    const rms = Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
    assert.ok(rms > 0.05 && rms < 0.08 && x.every(v => Math.abs(v) < 0.8), `${mood}: ${rms}`);
    assert.ok(Math.abs(x[0]) < 0.001 && Math.abs(x[x.length - 1]) < 0.001);
    assert.ok(x.length / 16000 > last.at / 1000 + 0.15 && x.length / 16000 < last.at / 1000 + 0.75, `${x.length / 16000} s`);
  }
});

test('he never drones or squeaks: his pitch keeps moving, inside an old man\'s range, in every key', () => {
  for (const hz of [92, 110, 138]) for (const mood of MOODS) {
    const x = utter(plan(LINE).syllables, mood, hz), f = [];
    for (let i = 1000; i < x.length - 1400; i += 160) f.push(pitchAt(x, i));
    const on = f.filter(Boolean).sort((a, b) => a - b), low = on[Math.floor(on.length * 0.05)], high = on[Math.floor(on.length * 0.95)];
    assert.ok(on.length > f.length * 0.5, `${mood} ${hz}: heard in ${on.length} of ${f.length}`);
    assert.ok(low > 60 && high < 300, `${mood} ${hz}: ${low} to ${high}`);
    let held = 0, most = 0;
    for (let i = 1; i < f.length; i++) { held = f[i] && Math.abs(12 * Math.log2(f[i] / (f[i - 1] || 1))) < 0.02 ? held + 1 : 0; most = Math.max(most, held); }
    assert.ok(most < 14, `${mood} ${hz}: one note held for ${most * 10} ms`);
  }
});

test('he never says a thing the same way twice', () => {
  const { syllables } = plan(LINE), a = utter(syllables, 'plain', 110), b = utter(syllables, 'plain', 110);
  assert.ok(a.some((v, i) => Math.abs(v - (b[i] || 0)) > 0.02));
});
