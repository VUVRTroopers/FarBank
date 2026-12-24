import test from 'node:test';
import assert from 'node:assert/strict';
import { SIZES, LEVELS, readMark, rankOf, award, tierOf, describe, rankLine, fromThree, markOf, loadMark, saveMark } from '../js/marks.js';

test('readMark keeps only four ranks of 0 to 4, and nothing earned reads as empty', () => {
  assert.equal(readMark('0302'), '0302');
  assert.equal(readMark('4444'), '4444');
  for (const bad of ['0000', '0305', '030', '03021', '03a2', ' 0302', 302, null, undefined, {}, ['0302'], '<b>1</b>']) assert.equal(readMark(bad), '');
});

test('award raises a board to the level beaten, and never lowers it', () => {
  let r = award('', 9, 'journeyman');
  assert.deepEqual(r, { mark: '0200', up: true, n: 9, rank: 2, was: 0 });
  r = award(r.mark, 9, 'apprentice');
  assert.deepEqual(r, { mark: '0200', up: false });
  r = award(r.mark, 9, 'journeyman');
  assert.equal(r.up, false);
  r = award(r.mark, 9, 'master');
  assert.deepEqual(r, { mark: '0400', up: true, n: 9, rank: 4, was: 2 });
  assert.equal(award(r.mark, 9, 'foreman').up, false);
  assert.equal(award('0200', 9, 'foreman').mark, '0300');
  r = award(r.mark, 13, 'apprentice');
  assert.equal(r.mark, '0401');
  assert.equal(rankOf(r.mark, 13), 1);
  assert.equal(rankOf(r.mark, 7), 0);
});

test('award ignores boards and levels it does not know, and a bad mark starts afresh', () => {
  assert.deepEqual(award('0200', 8, 'master'), { mark: '0200', up: false });
  assert.deepEqual(award('0200', 9, 'grandmaster'), { mark: '0200', up: false });
  assert.equal(award('junk', 7, 'apprentice').mark, '1000');
});

test('the emblem: the toughest computer beaten, then the largest board it was beaten on', () => {
  assert.equal(tierOf(''), null);
  assert.deepEqual(tierOf('1111'), { level: 1, size: 3 });
  assert.deepEqual(tierOf('4000'), { level: 4, size: 0 });
  assert.deepEqual(tierOf('4333'), { level: 4, size: 0 });
  assert.deepEqual(tierOf('1002'), { level: 2, size: 3 });
  assert.deepEqual(tierOf('0332'), { level: 3, size: 2 });
});

test('no win ever makes an emblem humbler, and one that outdoes it always shows', () => {
  const worth = m => { const t = tierOf(m); return t ? t.level * 4 + t.size : 0; };
  for (let k = 0; k < 625; k++) {
    const m = k.toString(5).padStart(4, '0');
    SIZES.forEach((n, size) => LEVELS.forEach((level, i) => {
      const after = worth(award(m, n, level).mark);
      assert.equal(after, Math.max(worth(m), (i + 1) * 4 + size), `${m} + ${level} on ${n}`);
    }));
  }
});

test('describe lists the best win on each board, the one the emblem shows first', () => {
  assert.deepEqual(describe('1302'), [{ n: 9, rank: 3 }, { n: 13, rank: 2 }, { n: 7, rank: 1 }]);
  assert.deepEqual(describe('3322').map(d => d.n), [9, 7, 13, 11]);
  assert.deepEqual(describe(''), []);
  assert.equal(rankLine({ n: 13, rank: 4 }), 'Master beaten on 13×13');
  assert.equal(rankLine({ n: 7, rank: 3 }), 'Foreman beaten on 7×7');
});

test('a crest from before the Foreman keeps its Masters, saved here or worn by another player', () => {
  assert.equal(fromThree('1302'), '1402');
  for (const bad of ['0000', '1402', '', null, 3, 'x']) assert.equal(fromThree(bad), '');
  assert.equal(markOf({ mk: '0300' }), '0400');
  assert.equal(markOf({ cr: '0300' }), '0300');
  assert.equal(markOf({ cr: '0300', mk: '3333' }), '0300');
  assert.equal(markOf(null), ''); assert.equal(markOf({}), '');
  const had = globalThis.localStorage, kept = new Map([['farbank.marks.v1', '"3021"']]);
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) } });
  try {
    assert.equal(loadMark(), '4021');
    assert.equal(loadMark(), '4021', 'reading it twice changes nothing');
    saveMark(award(loadMark(), 9, 'foreman').mark);
    assert.equal(loadMark(), '4321', 'a Foreman win stays a Foreman win');
  } finally { if (had === undefined) delete globalThis.localStorage; else globalThis.localStorage = had; }
});
