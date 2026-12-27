import test from 'node:test';
import assert from 'node:assert/strict';
import { SIZES, readMark, rankOf, award, markFor, standing, tierOf, describe, rankLine, fromFour, fromThree, toFour, markOf, loadMark, saveMark } from '../js/marks.js';
import { TOP, FROM_FOUR, tradeOf, stepOf, levelName, readLevel } from '../js/levels.js';

test('ten levels climb through four trades', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(levelName), ['Apprentice I', 'Apprentice II', 'Apprentice III', 'Journeyman I', 'Journeyman II', 'Journeyman III', 'Foreman I', 'Foreman II', 'Foreman III', 'Master']);
  assert.deepEqual([1, 3, 4, 9, 10].map(tradeOf), [1, 1, 2, 3, 4]);
  assert.deepEqual([1, 3, 4, 9, 10].map(stepOf), [1, 3, 1, 3, 0]);
});

test('a level is read from the menu or from a game saved with the four old ones, in the same trade', () => {
  assert.equal(readLevel('7'), 7);
  assert.equal(readLevel(10), 10);
  ['apprentice', 'journeyman', 'foreman', 'master'].forEach((name, i) => { assert.equal(readLevel(name), FROM_FOUR[i + 1]); assert.equal(tradeOf(readLevel(name)), i + 1); });
  for (const bad of ['0', 11, 2.5, '', null, undefined, 'toString', {}]) assert.equal(readLevel(bad, 4), 4);
});

test('readMark keeps only four ranks of 0 to 10, and nothing earned reads as empty', () => {
  assert.equal(readMark('0302'), '0302');
  assert.equal(readMark('AAAA'), 'AAAA');
  for (const bad of ['0000', '030B', '030', '03021', '03a2', ' 0302', 302, null, undefined, {}, ['0302'], '<b>1</b>']) assert.equal(readMark(bad), '');
});

test('award raises a board to the level beaten, and never lowers it', () => {
  let r = award('', 9, 5);
  assert.deepEqual(r, { mark: '0500', up: true, n: 9, rank: 5, was: 0 });
  assert.deepEqual(award(r.mark, 9, 4), { mark: '0500', up: false });
  assert.equal(award(r.mark, 9, 5).up, false);
  r = award(r.mark, 9, 10);
  assert.deepEqual(r, { mark: '0A00', up: true, n: 9, rank: 10, was: 5 });
  assert.equal(award(r.mark, 9, 9).up, false);
  r = award(r.mark, 13, 1);
  assert.equal(r.mark, '0A01');
  assert.deepEqual([13, 9, 7, 8].map(n => rankOf(r.mark, n)), [1, 10, 0, 0]);
});

test('award ignores boards and levels it does not know, and a bad mark starts afresh', () => {
  assert.deepEqual(award('0200', 8, 10), { mark: '0200', up: false });
  for (const level of [0, 11, 2.5, 'master', undefined]) assert.deepEqual(award('0200', 9, level), { mark: '0200', up: false });
  assert.equal(award('junk', 7, 1).mark, '1000');
});

test('the emblem: the toughest computer beaten, then the largest board it was beaten on', () => {
  assert.equal(tierOf(''), null);
  assert.deepEqual(tierOf('1111'), { level: 1, size: 3 });
  assert.deepEqual(tierOf('A999'), { level: 10, size: 0 });
  assert.deepEqual(tierOf('1002'), { level: 2, size: 3 });
  assert.deepEqual(tierOf('0772'), { level: 7, size: 2 });
});

test('no win ever makes an emblem humbler, and one that outdoes it always shows', () => {
  const worth = m => { const t = tierOf(m); return t ? t.level * 4 + t.size : 0; };
  for (let k = 0; k < 11 ** 4; k += 7) {
    const m = k.toString(11).toUpperCase().padStart(4, '0');
    SIZES.forEach((n, size) => { for (let level = 1; level <= TOP; level++) assert.equal(worth(award(m, n, level).mark), Math.max(worth(m), level * 4 + size), `${m} + ${level} on ${n}`); });
  }
});

test('describe lists the best win on each board, the one the emblem shows first', () => {
  assert.deepEqual(describe('1A02'), [{ n: 9, rank: 10 }, { n: 13, rank: 2 }, { n: 7, rank: 1 }]);
  assert.deepEqual(describe('3322').map(d => d.n), [9, 7, 13, 11]);
  assert.deepEqual(describe(''), []);
  assert.equal(rankLine({ n: 13, rank: 10 }), 'Master beaten on 13×13');
  assert.equal(rankLine({ n: 7, rank: 8 }), 'Foreman II beaten on 7×7');
});

test('a crest from an earlier time keeps its trades, saved here or worn by another player', () => {
  const old = fromFour('1234');
  assert.deepEqual(SIZES.map(n => tradeOf(rankOf(old, n))), [1, 2, 3, 4]);
  assert.equal(toFour(old), '1234', 'and reads the same to a page that still has the four');
  assert.equal(toFour('0A19'), '0413');
  assert.equal(fromThree('0300'), '0A00');
  for (const bad of ['0000', '1502', '', null, 3, 'x']) { assert.equal(fromFour(bad), ''); assert.equal(fromThree(bad), ''); }
  assert.equal(markOf({ mk: '0300' }), '0A00');
  assert.equal(markOf({ cr: '0400', mk: '3333' }), '0A00');
  assert.equal(markOf({ cl: '0400', cr: '4444' }), '0400');
  assert.equal(markOf(null), ''); assert.equal(markOf({}), '');
  const had = globalThis.localStorage, kept = new Map([['farbank.marks.v1', '"3021"']]);
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) } });
  try {
    assert.equal(loadMark(), fromFour('4021'));
    kept.set('farbank.marks.v2', '"4321"');
    assert.equal(loadMark(), fromFour('4321'));
    assert.equal(loadMark(), fromFour('4321'), 'reading it twice changes nothing');
    saveMark(award(loadMark(), 13, 4).mark);
    assert.equal(loadMark(), fromFour('4321').slice(0, 3) + '4');
    assert.equal(kept.get('farbank.marks.v2'), '"4321"', 'and the old one is left as it was');
  } finally { if (had === undefined) delete globalThis.localStorage; else globalThis.localStorage = had; }
});

test('a computer wears the crest a win against it earns', () => {
  SIZES.forEach((n, size) => {
    for (let level = 1; level <= TOP; level++) {
      const worn = markFor(n, level);
      assert.deepEqual(tierOf(worn), { level, size });
      assert.equal(worn, award('', n, level).mark);
      assert.equal(standing('', n, level), '');
      assert.equal(standing(worn, n, level), 'beaten');
      if (level > 1) assert.equal(standing(worn, n, level - 1), 'past');
      if (level < TOP) assert.equal(standing(worn, n, level + 1), '');
    }
  });
  assert.equal(standing('A000', 9, 1), '');                     // the Master on 7×7 says nothing of 9×9
});
