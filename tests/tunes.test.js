import test from 'node:test';
import assert from 'node:assert/strict';
import { TUNES, RUNS, read, beats, pickTune, runNote } from '../js/tunes.js';

const PARTS = ['lead', 'low', 'strum', 'pad'];
const each = fn => { for (const [kind, list] of Object.entries(TUNES)) for (const t of list) fn(t, kind); };

test('read turns a part into notes and beats', () => {
  assert.deepEqual(read('0@0 -12,4,7@1.5'), [{ at: 0, notes: [0] }, { at: 1.5, notes: [-12, 4, 7] }]);
  assert.deepEqual(read(undefined), []);
  assert.deepEqual(beats('0 1.5 8'), [0, 1.5, 8]);
});

test('every kind has several tunes, each with its own name', () => {
  for (const [kind, list] of Object.entries(TUNES)) assert.ok(list.length >= 5, kind);
  const names = []; each(t => names.push(t.name));
  assert.equal(new Set(names).size, names.length);
});

test('every tune is well formed: notes in order, in range, and over in good time', () => {
  const longest = { start: 0.6, swap: 0.6, solved: 0.6, wood: 1.7, stone: 1.7, lose: 1.5 };   // when the last note may sound
  each((t, kind) => {
    let last = 0, first = Infinity;
    for (const p of PARTS) {
      let at = -1;
      for (const e of read(t[p])) {
        assert.ok(e.at > at, `${t.name} ${p}: beats in order`);
        at = e.at; first = Math.min(first, at); last = Math.max(last, at);
        for (const n of e.notes) assert.ok(Number.isInteger(n) && n >= -17 && n <= 19, `${t.name} ${p}: ${n}`);
      }
    }
    for (const b of [...beats(t.wood), ...beats(t.stone)]) { assert.ok(b >= 0, t.name); first = Math.min(first, b); last = Math.max(last, b); }
    assert.equal(first, 0, `${t.name} starts at once`);
    assert.ok(last * t.beat <= longest[kind], `${t.name}: last note at ${(last * t.beat).toFixed(2)} s`);
  });
});

test('no tune comes back until at least half the others have played, and all are heard', () => {
  for (const [kind, list] of Object.entries(TUNES)) {
    const heard = [];
    for (let k = 0; k < 400; k++) {
      const t = pickTune(kind, heard);
      assert.ok(!heard.slice(-Math.ceil(list.length / 2)).includes(t.name), `${kind}: ${t.name} again`);
      heard.push(t.name);
    }
    assert.equal(new Set(heard).size, list.length, kind);
  }
  assert.ok(pickTune('start', ['no such tune', 'Morning']));
});

test('the run up a winning chain rises from the bottom to the top note, whatever its length', () => {
  RUNS.forEach((_, way) => {
    for (const len of [1, 7, 9, 14, 30]) {
      const notes = Array.from({ length: len }, (_, k) => runNote(way, k, len));
      assert.equal(notes[len - 1], 19, `way ${way}, ${len} long`);
      if (len > 1) assert.equal(notes[0], -12);
      assert.ok(notes.every(n => Number.isInteger(n) && n >= -12 && n <= 19));
      for (let k = 4; k < len; k++) assert.ok(notes[k] >= notes[k - 4], 'climbing overall');
    }
  });
});
