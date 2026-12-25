import test from 'node:test';
import assert from 'node:assert/strict';
import { safely, ForShow, stumbles } from '../js/safely.js';

const quietly = fn => { const was = console.error; let n = 0; console.error = () => { n++; }; try { fn(); } finally { console.error = was; } return n; };

test('something only for show that trips hands back a plain answer, and is told of once', () => {
  const told = quietly(() => {
    for (let k = 0; k < 3; k++) assert.equal(safely('A flower', () => { throw new Error('wilted'); }, false), false);
    assert.equal(safely('A flower', () => 7, false), 7);
  });
  assert.equal(told, 1);
  assert.ok(stumbles.includes('A flower: wilted'));
});

test('a part that moves is tidied and goes on, and rests until the next board if it keeps tripping', () => {
  quietly(() => {
    let tidied = 0, steps = 0;
    const birds = new ForShow('The birds', () => { tidied++; throw new Error('even the tidying'); });
    birds.step(() => { throw new Error('one'); });
    birds.step(() => { steps++; });
    assert.deepEqual([tidied, steps], [1, 1]);
    for (let k = 0; k < 50; k++) birds.step(() => { throw new Error('again'); });
    birds.step(() => { steps++; });
    assert.deepEqual([tidied, steps], [4, 1]);
    birds.fresh(); birds.step(() => { steps++; });
    assert.equal(steps, 2);
  });
});
