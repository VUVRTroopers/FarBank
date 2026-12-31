import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { builderArt, BUILDERS, SIZE } from '../js/builder-face.js';
import { Face, MOODS, MOMENTS } from '../js/builder-life.js';

const WHO = ['wood', 'stone'];
// every look there is: each mood's own, and each step of everything they do, laid over it
function* looks() {
  for (const who of WHO) {
    for (const [name, m] of Object.entries(MOODS)) {
      yield [who, name, m.rest, 1000];
      for (const g of [m.enter || [], ...m.idle(who).map(([, g]) => g)]) for (const [ms, look] of g) yield [who, name, { ...m.rest, ...look }, ms];
    }
    for (const [name, f] of Object.entries(MOMENTS)) for (const [ms, look] of f(who)) yield [who, name, look, ms];
  }
}
const picture = (who, look) => builderArt(who, look).px.join();

test('the builders: every look can be drawn, in colours that exist, on a canvas of the same size', () => {
  for (const [who, name, look] of looks()) {
    for (const part of ['brows', 'eyes', 'mouth']) if (look[part]) assert.ok(BUILDERS[who][part][look[part]], `${who} ${name}: ${part} ${look[part]}`);
    const { w, h, px } = builderArt(who, look);
    assert.equal(w * h, SIZE * SIZE); assert.equal(px.length, SIZE * SIZE);
    for (const c of px) assert.ok(c === null || /^#[0-9a-f]{6}$/.test(c), `${who} ${name}: ${c}`);
  }
});

test('the builders: movements are small, and none flickers', () => {
  for (const [who, name, look, ms] of looks()) {
    for (const v of [...(look.head || []), ...(look.cap || []), look.body || 0]) assert.ok(Math.abs(v) <= 2, `${who} ${name}`);
    assert.ok(Math.abs(look.tool || 0) <= 3, `${who} ${name}`);
    assert.ok(ms >= 80, `${who} ${name} ${ms}`);
  }
});

test('the builders: happy, sad, worried, sure and asleep all look different', () => {
  for (const who of WHO) {
    const seen = new Map();
    for (const name of ['wait', 'think', 'keen', 'fret', 'win', 'lose', 'doze']) {
      const p = picture(who, MOODS[name].rest);
      assert.ok(!seen.has(p), `${who}: ${name} looks like ${seen.get(p)}`);
      seen.set(p, name);
    }
  }
  assert.notDeepEqual(MOODS.wait.idle('wood'), MOODS.wait.idle('stone'));       // and each has habits of his own
});

// A stand-in for the page's canvas, which counts how often it is drawn on.
function canvas() {
  const c = { width: 0, height: 0, draws: 0, shown: true, getClientRects: () => (c.shown ? [1] : []), getContext: () => ({ clearRect() { c.draws++; }, fillRect() {} }) };
  return c;
}
function live(fn) {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  try { fn(ms => { for (let t = 0; t < ms; t += 20) mock.timers.tick(20); }); } finally { mock.timers.reset(); }
}

test('a builder\'s face moves a little of its own accord, and comes back to how he feels', () => live(pass => {
  const c = canvas(), f = new Face(c, 'wood', { still: () => false });
  const looks = new Set();
  // over four minutes: in any one of them he may do little but blink
  for (let k = 0; k < 2400; k++) { pass(100); looks.add(f.drawn); }
  assert.ok(looks.size >= 5, `${looks.size} looks in four minutes`);
  assert.ok(c.draws < 4 * 60 * 6, `drawn ${c.draws} times in four minutes`);
  assert.ok(looks.has('{}'));
}));

test('a new mood shows at once, or as soon as what they are doing is done', () => live(pass => {
  for (const mood of ['think', 'keen', 'fret', 'doze']) {
    const f = new Face(canvas(), 'wood', { still: () => false });
    pass(400); f.feel(mood); assert.equal(f.drawn, JSON.stringify(MOODS[mood].rest), mood);
    const g = new Face(canvas(), 'stone', { still: () => false });
    pass(400); g.does('built'); g.feel(mood); assert.match(g.drawn, /"eyes":"shut"/);
    pass(1400); assert.ok(!g.busy || !/smile/.test(g.drawn) || mood === 'keen', `${mood} ${g.drawn}`);
  }
}));

test('winning and losing show at once, and nothing else then gets in the way', () => live(pass => {
  const f = new Face(canvas(), 'stone', { still: () => false }), g = new Face(canvas(), 'wood', { still: () => false });
  f.feel('win'); g.feel('lose');
  assert.match(f.drawn, /"mouth":"open"/); assert.match(g.drawn, /"eyes":"wide"/);
  const was = f.drawn;
  f.does('seen'); assert.equal(f.drawn, was);
  pass(5000);
  assert.match(f.drawn, /"flush":true/); assert.match(g.drawn, /"mouth":"sad"|"mouth":"oh"/);
  f.feel('turn'); g.feel('wait'); pass(3000);                         // the last move taken back
  assert.doesNotMatch(f.drawn + g.drawn, /flush|sad/);
}));

test('with reduced motion the builders keep still, but still look glad or sorry', () => live(pass => {
  const c = canvas(), f = new Face(c, 'wood', { still: () => true });
  for (const mood of ['turn', 'think', 'fret', 'keen', 'wait']) { f.feel(mood); f.does('built'); f.tapped(); pass(8000); }
  assert.equal(c.draws, 1);
  f.feel('win'); pass(8000);
  assert.equal(c.draws, 2);
  assert.equal(f.drawn, JSON.stringify(MOODS.win.rest));
}));

test('a wave is given whatever mood they are in, and with reduced motion as one still picture', () => live(pass => {
  for (const who of WHO) for (const mood of ['turn', 'win', 'lose', 'asleep'].filter(m => MOODS[m])) {
    const f = new Face(canvas(), who, { still: () => false }); f.feel(mood); pass(50);
    f.does('wave'); pass(40); assert.match(f.drawn, /"palm"/, `${who}, ${mood}`);
    pass(4000); assert.doesNotMatch(f.drawn, /"palm"/, 'and the hand goes down again');
  }
  const c = canvas(), f = new Face(c, 'stone', { still: () => true }); f.feel('turn'); const before = c.draws;
  f.does('wave'); assert.match(f.drawn, /"palm"/); pass(5000);
  assert.equal(c.draws, before + 2); assert.doesNotMatch(f.drawn, /"palm"/);
}));

test('a face nobody can see is not drawn on, and wakes up when it is seen', () => live(pass => {
  const c = canvas(); c.shown = false;
  const f = new Face(c, 'wood', { still: () => false, mood: 'menu' });
  pass(20000); assert.equal(c.draws, 1);
  c.shown = true; pass(20000); assert.ok(c.draws > 2);
  f.be('stone', 'win', true); assert.match(f.drawn, /"mouth":"open"/); assert.equal(f.who, 'stone');
}));
