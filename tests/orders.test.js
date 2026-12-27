import test from 'node:test';
import assert from 'node:assert/strict';
import { ORDERS, anOrder } from '../js/orders.js';

test('every order gives every tile a turn, from the first to the last, on every size of board', () => {
  for (const [name, order] of Object.entries(ORDERS)) for (const n of [7, 9, 11, 13]) {
    const at = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) at.push(order(r, c, n));
    assert.ok(at.every(t => t >= 0 && t <= 1 + 1e-9), `${name} on ${n}: ${at.find(t => !(t >= 0 && t <= 1 + 1e-9))}`);
    // it fills the time it has: no long wait before the first tile or after the last
    const ends = [Math.min(...at), Math.max(...at)];
    assert.ok(ends[0] < 0.1 && ends[1] > 0.9, `${name} on ${n} runs from ${ends}`);
  }
});

test('going round, one tile follows another', () => {
  const n = 9, at = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) at.push([ORDERS.round(r, c, n), r, c]);
  at.sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < at.length; i++) assert.equal(Math.abs(at[i][1] - at[i - 1][1]) + Math.abs(at[i][2] - at[i - 1][2]), 1, `step ${i}`);
});

test('no order comes twice running', () => {
  let last = null;
  for (let i = 0; i < 200; i++) { const o = anOrder(); assert.notEqual(o, last); last = o; }
});
