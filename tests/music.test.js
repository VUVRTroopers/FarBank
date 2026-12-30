import test from 'node:test';
import assert from 'node:assert/strict';
import { Music } from '../js/music.js';
import { TUNES, KEYS, nextKey, ending } from '../js/tunes.js';

// The player is moved on by hand here, not by the clock on the wall.
globalThis.setTimeout = () => 0;

// A stand-in for the browser's sound: it only keeps a clock, and writes down what is started and called back.
function stage({ heat = 0, on = true } = {}) {
  const played = [];
  const node = () => { const n = { gain: param(), frequency: param(), Q: param(), pan: param(), delayTime: param(), playbackRate: param(), connect: x => x, disconnect() {}, start(t) { n.t = t; played.push(n); }, stop() { n.off = true; } }; return n; };
  const param = () => ({ value: 0, setTargetAtTime() {}, cancelScheduledValues() {}, setValueAtTime() {} });
  const ctx = { currentTime: 0, sampleRate: 8000, createBuffer: (c, len) => ({ getChannelData: () => ({ set() {}, fill() {}, length: len }) }) };
  for (const k of ['Gain', 'Delay', 'BiquadFilter', 'StereoPanner', 'BufferSource']) ctx[`create${k}`] = node;
  const S = { ctx, master: node(), key: 0, enabled: true, tone: t => { const n = node(); n.start(t); return n; }, hit: t => { const n = node(); n.start(t); return n; }, newKey(playing) { S.key = nextKey(S.key, playing); } };
  const M = new Music(S);
  M.on = on; M.mood = () => heat; M.heat = heat;
  M.string = () => ({ buf: {}, tune: 1 }); M.tuned = () => ({});
  M.open();
  const until = t => { while (ctx.currentTime < t) { ctx.currentTime = Math.min(t, ctx.currentTime + 0.1); M.tick(); } };
  const heard = (a, b) => played.filter(n => !n.off && n.t >= a && n.t <= b).map(n => n.t).sort((x, y) => x - y);
  const longest = (a, b) => { const at = [a, ...heard(a, b), b]; return Math.max(...at.slice(1).map((t, i) => t - at[i])); };
  return { S, M, ctx, until, heard, longest };
}

test('a new game: the music moves into its key, waits, and goes on under the opening tune without a gap', () => {
  for (const heat of [0, 0.8]) for (const wait of [0.3, 0.95, 3.8, 20]) for (const tune of TUNES.start) {
    const { S, M, ctx, until, longest } = stage({ heat });
    until(20.37);
    const was = S.key; M.ready();
    assert.ok([5, 10].includes((((S.key - was) % 12) + 12) % 12), `${was} to ${S.key}`);
    until(20.37 + wait);
    const t = ctx.currentTime, beat = M.beat(), cue = M.cue('start', t, tune);
    assert.ok(cue.at >= t && cue.at - t <= 1.6 * beat, `${tune.name}: ${(cue.at - t).toFixed(2)} s late`);
    assert.ok(Math.abs((M.show.grid[0] || { t: M.show.next }).t - cue.at) < 1e-6, 'a bar begins with the tune');
    assert.ok(cue.stretch >= 0.85 && cue.stretch <= 1.18);
    until(cue.at + 9);
    assert.ok(longest(19, cue.at + 8) < 1.75, `${tune.name} at ${heat}, ${wait}: ${longest(19, cue.at + 8).toFixed(2)} s of nothing`);
    assert.equal(M.show.key, S.key);
    const key = S.key; M.ready(); assert.notEqual(S.key, key, 'the game after it has a key of its own');
  }
});

test('a win: the closing tune falls on the beat, and its last note is the next bar', () => {
  for (const kind of ['wood', 'stone', 'lose', 'solved']) for (const tune of TUNES[kind]) for (const [heat, secs] of [[0.1, 1.55], [0.9, 1.75], [0.6, 0.53]]) {
    const { M, ctx, until, longest } = stage({ heat });
    until(30.21); M.lead(secs);
    until(30.21 + secs - 0.06);
    const t = ctx.currentTime, cue = M.cue(kind, t, tune), end = ending(tune), last = cue.at + end.last * tune.beat * cue.stretch, bar = M.show.grid[0] || { t: M.show.next };
    assert.ok(cue.at - t >= 0 && cue.at - t < 0.12, `${tune.name}: ${(cue.at - t).toFixed(3)} s after it was wanted`);
    assert.ok(end.home ? Math.abs(bar.t - last) < 1e-6 : bar.t - last < 1, `${tune.name}: the music comes in ${(bar.t - last).toFixed(2)} s after its last note`);
    until(bar.t + 9);
    assert.ok(longest(29, cue.at) < 1.3 && longest(bar.t, bar.t + 8) < 1.75, `${tune.name}: a gap`);
  }
});

test('a game given up: it turns for home first, and the tune is not kept waiting', () => {
  for (const heat of [0, 0.5, 1]) for (let k = 0; k < 9; k++) {
    const { M, ctx, until } = stage({ heat });
    until(30 + k * 0.17);
    const from = M.show, t = ctx.currentTime, cue = M.cue('wood', t, TUNES.wood[k % TUNES.wood.length]);
    assert.ok(cue.at - t > 0.25 && cue.at - t < 0.95, `${(cue.at - t).toFixed(2)} s`); assert.notEqual(M.show, from);
  }
});

test('a swap: the melody makes way for a bar and goes on from where it was', () => {
  const { M, ctx, until } = stage();
  until(14); const was = M.show.grid[M.show.grid.findLastIndex(x => x.t <= 14.05)], cue = M.cue('swap', ctx.currentTime + 0.05, TUNES.swap[0]);
  assert.ok(cue.at - ctx.currentTime < 0.3);
  until(cue.at + 5);
  const now = M.show.grid.find(x => x.part.lead);
  assert.equal(now.part.name, was.part.name); assert.equal(now.bar, was.bar + 1);
});

test('with the music off, or away, the tunes are played as they come', () => {
  const { M, until } = stage({ on: false });
  until(5); M.ready(); M.lead(1);
  assert.equal(M.cue('start', 5, TUNES.start[0]), null); assert.equal(M.cue('wood', 5, TUNES.wood[0]), null); assert.equal(M.show, null);
});

test('the first game starts the music with its tune', () => {
  const { M, ctx, until, longest } = stage();
  until(0.8); const cue = M.cue('start', ctx.currentTime, TUNES.start[0]);
  assert.equal(cue.at, 0.8 + 0); until(9); assert.ok(longest(0.8, 8) < 1.75);
});

test('from any key the games after it come through all the others', () => {
  for (const from of KEYS) { const seen = new Set(); let key = from; for (let k = 0; k < 300; k++) { key = nextKey(key, true); assert.ok(KEYS.includes(key)); seen.add(key); } assert.equal(seen.size, KEYS.length); }
  for (const key of KEYS) assert.notEqual(nextKey(key, false), key);
});
