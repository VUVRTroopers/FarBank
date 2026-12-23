import test from 'node:test';
import assert from 'node:assert/strict';
import { SIZES, LEVELS, readMark, rankOf, award, tierOf, describe, rankLine } from '../js/marks.js';

test('readMark keeps only four ranks of 0 to 3, and nothing earned reads as empty', () => {
  assert.equal(readMark('0302'), '0302');
  assert.equal(readMark('3333'), '3333');
  for (const bad of ['0000', '0304', '030', '03021', '03a2', ' 0302', 302, null, undefined, {}, ['0302'], '<b>1</b>']) assert.equal(readMark(bad), '');
});

test('award raises a board to the level beaten, and never lowers it', () => {
  let r = award('', 9, 'journeyman');
  assert.deepEqual(r, { mark: '0200', up: true, n: 9, rank: 2, was: 0 });
  r = award(r.mark, 9, 'apprentice');
  assert.deepEqual(r, { mark: '0200', up: false });
  r = award(r.mark, 9, 'journeyman');
  assert.equal(r.up, false);
  r = award(r.mark, 9, 'master');
  assert.deepEqual(r, { mark: '0300', up: true, n: 9, rank: 3, was: 2 });
  r = award(r.mark, 13, 'apprentice');
  assert.equal(r.mark, '0301');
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
  assert.deepEqual(tierOf('3000'), { level: 3, size: 0 });
  assert.deepEqual(tierOf('1002'), { level: 2, size: 3 });
  assert.deepEqual(tierOf('0332'), { level: 3, size: 2 });
});

test('no win ever makes an emblem humbler, and one that outdoes it always shows', () => {
  const worth = m => { const t = tierOf(m); return t ? t.level * 4 + t.size : 0; };
  for (let k = 0; k < 256; k++) {
    const m = k.toString(4).padStart(4, '0');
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
  assert.equal(rankLine({ n: 13, rank: 3 }), 'Master beaten on 13×13');
});
