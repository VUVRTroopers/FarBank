// The cells the old man names, and where his bubble goes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cellsNamed, sideFor } from '../js/named.js';
import { spotFor, touches } from '../js/spot.js';
import { cellName, parseCell } from '../js/hex.js';

test('The cells in a line are found, each where it stands', () => {
  const line = "I'd build at f6. It's the missing piece between f7 and g4.";
  const found = cellsNamed(9, line);
  assert.deepEqual(found.map(m => m.name), ['f6', 'f7', 'g4']);
  for (const m of found) { assert.equal(line.slice(m.from, m.to), m.name); assert.equal(m.cell, parseCell(9, m.name)); }
  assert.deepEqual(cellsNamed(9, 'F6 it is, not k12.').map(m => m.name), ['f6']);              // k12 is off a 9 by 9 board
  assert.deepEqual(cellsNamed(13, 'k12: m13, a1').map(m => m.name), ['k12', 'm13', 'a1']);
  assert.deepEqual(cellsNamed(13, 'A 9 by 9 board, 50% of it, and e2e tests or b52s'), []);
});

test('Every cell of every board is found by its own name', () => {
  for (const n of [7, 9, 11, 13]) for (let i = 0; i < n * n; i++) assert.equal(cellsNamed(n, `Try ${cellName(n, i)}, then.`)[0].cell, i);
});

const diamond = (cx, cy, rx, ry) => [{ x: cx, y: cy - ry }, { x: cx + rx, y: cy }, { x: cx, y: cy + ry }, { x: cx - rx, y: cy }];

test('A box beside a diamond is clear of it, though it stands inside its bounds', () => {
  const d = diamond(500, 300, 400, 200);
  assert.ok(touches(d, { x: 450, y: 60, w: 100, h: 60 }));             // on the upper point
  assert.ok(touches(d, { x: 490, y: 290, w: 20, h: 20 }));             // wholly inside
  assert.ok(!touches(d, { x: 110, y: 110, w: 160, h: 60 }));           // off the upper left side
  assert.ok(touches(d, { x: 110, y: 110, w: 160, h: 60 }, 80));
});

const fixed = (w, h) => () => ({ w, h });
const box = (left, top, right, bottom) => ({ left, top, right, bottom });

test('The bubble moves aside rather than stand on the board', () => {
  const S = { W: 1366, H: 768, top: 150, bar: 58, boxes: [box(14, 70, 274, 146), box(1092, 70, 1352, 146), box(560, 58, 806, 120)], board: diamond(683, 400, 380, 240) };
  const at = spotFor([fixed(420, 84)], S);
  assert.ok(!at.over);
  assert.ok(!touches(S.board, { x: at.x, y: at.y, w: 420, h: 84 }, 7));
  for (const b of S.boxes) assert.ok(at.x >= b.right || at.x + 420 <= b.left || at.y >= b.bottom || at.y + 84 <= b.top);
});

test('It stays in the middle where the board leaves room for it', () => {
  const S = { W: 390, H: 844, top: 200, bar: 52, boxes: [], board: diamond(195, 540, 183, 240) };
  assert.deepEqual(spotFor([fixed(360, 80)], S), { x: 15, y: 200, size: 0, over: false });
});

test('On a narrow phone with no room it hangs over the cards, never over the board', () => {
  const S = { W: 390, H: 664, top: 175, bar: 52, boxes: [box(8, 58, 191, 112), box(199, 58, 382, 112)], board: diamond(195, 380, 160, 200) };
  const at = spotFor([fixed(366, 80), fixed(340, 84), fixed(240, 120)], S);
  assert.ok(at.over && at.size === 0);
  assert.ok(at.y >= 4 && at.y + 80 <= 180 - 7);
});

test('A plate goes above its cell, unless that hides something', () => {
  const c = { x: 100, y: 100, rx: 14, ry: 12 }, clear = (q, m) => q.x + q.w <= m.x - 0.8 * m.rx || q.x >= m.x + 0.8 * m.rx || q.y + q.h <= m.y - m.ry || q.y >= m.y + m.ry;
  const q = sideFor(c, 26, 18, [], []);
  assert.ok(q.y + 18 <= 100 - 12 && Math.abs(q.x + 13 - 100) < 1);
  const above = { x: 100, y: 78, rx: 14, ry: 12 };
  assert.ok(clear(sideFor(c, 26, 18, [], [above]), above));
  const second = sideFor(c, 26, 18, [q], []);
  assert.ok(second.y !== q.y || second.x !== q.x);
});
