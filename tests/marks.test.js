import test from 'node:test';
import assert from 'node:assert/strict';
import { readMark, rankOf, award, tierOf, describe, rankLine } from '../js/marks.js';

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

test('the emblem: metal from the best rank anywhere, frame from the largest board, a gem per board up to it', () => {
  assert.equal(tierOf(''), null);
  assert.deepEqual(tierOf('3000'), { metal: 3, size: 0, gems: [3] });
  assert.deepEqual(tierOf('1002'), { metal: 2, size: 3, gems: [1, 0, 0, 2] });
  assert.deepEqual(tierOf('0330'), { metal: 3, size: 2, gems: [0, 3, 3] });
});

test('describe lists the boards won on, largest first', () => {
  assert.deepEqual(describe('1302'), [{ n: 13, rank: 2 }, { n: 9, rank: 3 }, { n: 7, rank: 1 }]);
  assert.deepEqual(describe(''), []);
  assert.equal(rankLine({ n: 13, rank: 3 }), 'Master beaten on 13×13');
});
