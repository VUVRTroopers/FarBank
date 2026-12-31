import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { square } from '../js/qr.js';

const rows = q => Array.from({ length: q.size }, (_, y) => Array.from({ length: q.size }, (_, x) => (q.dark(x, y) ? '#' : '.')).join(''));
const hash = q => crypto.createHash('sha256').update(rows(q).join('\n')).digest('hex').slice(0, 16);
const text = n => 'https://example.com/#progress='.padEnd(n, '1kLm90zQ');

test('the square has its three corners, and grows with what it holds', () => {
  let last = 0;
  for (const n of [30, 80, 150, 250, 400, 700]) {
    const q = square(text(n)), at = rows(q);
    assert.equal((q.size - 17) % 4, 0);
    assert.ok(q.size > last, `${n} letters`); last = q.size;
    for (const [x, y] of [[0, 0], [q.size - 7, 0], [0, q.size - 7]]) {
      assert.deepEqual(at.slice(y, y + 7).map(r => r.slice(x, x + 7)), ['#######', '#.....#', '#.###.#', '#.###.#', '#.###.#', '#.....#', '#######']);
    }
    assert.ok(at[6].slice(8, -8).startsWith('#.#.#'));
  }
});

const KNOWN = [[25, '3320dadecd0de2fd'], [41, '34405cc792366b05'], [53, 'aabd7d5b1089db43'], [65, 'a0bf41091151746b'], [69, '8d1a6405540f2ea5'], [89, '504466f5a25a1ef7']];
// These were checked against another maker's squares and read back with a reader.
test('the squares are the ones that were checked with a reader', () => {
  assert.deepEqual([30, 133, 219, 337, 423, 700].map(n => [square(text(n)).size, hash(square(text(n)))]), KNOWN);
});
test('too much for a square is said, not drawn', () => { assert.equal(square(text(3000)), null); });
