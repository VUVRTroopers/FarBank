import test from 'node:test';
import assert from 'node:assert/strict';
import { createFinisher } from '../js/finish.js';
import { createSearcher } from '../js/ai.js';
import { DIRS, WOOD, STONE, EMPTY } from '../js/hex.js';

const n = 11, at = (r, c) => r * n + c, F = createFinisher(n), S = createSearcher(n);
const flip = cells => { const out = new Int8Array(n * n); for (let i = 0; i < n * n; i++) out[(i % n) * n + ((i / n) | 0)] = cells[i] ? 3 - cells[i] : 0; return out; };
// a line of the Woodsman's bridges, from the second column to the second last
const chain = () => { const b = new Int8Array(n * n); for (let k = 0; k < 5; k++) b[at(8 - k, 1 + 2 * k)] = WOOD; b[at(4, 9)] = WOOD; for (const [r, c] of [[1, 1], [9, 9], [2, 6], [8, 8], [1, 9], [9, 6]]) b[at(r, c)] = STONE; return b; };

test('an unstoppable chain is seen for either side, and a cut one is not', () => {
  const b = chain(), left = F.gaps(b, WOOD);
  assert.ok(left >= 5, `${left}`);
  assert.equal(F.gaps(flip(b), STONE), left);
  assert.equal(F.gaps(b, STONE), -1);
  const cut = chain(); cut[at(7, 2)] = STONE;
  assert.equal(F.gaps(cut, WOOD), -1, 'one cell of a bridge taken: it needs an answer');
  assert.ok([at(8, 2)].includes(F.finish(cut, WOOD).move), 'and that answer is found');
});

test('a proved win is won, in as many builds as there are links, whatever the other side does', () => {
  for (let k = 0; k < 60; k++) {
    let b = chain(), p = WOOD, turns = 0;
    const mine = k % 2 ? STONE : WOOD;
    if (mine === STONE) b = flip(b);
    const links = F.gaps(b, mine);
    p = k % 4 < 2 ? mine : 3 - mine;
    for (;;) {
      if (p === mine) {
        const r = S.choose({ cells: b, toMove: p, level: k % 3 ? 'master' : 'journeyman' });
        assert.ok(['finish', 'win', 'block'].includes(r.reason), r.reason);
        assert.equal(b[r.move], EMPTY);
        b[r.move] = p; turns++;
        if (r.reason === 'win') break;
      } else {
        // now and then a random cell, mostly a jab at a link
        const open = [...b.keys()].filter(i => !b[i]), jab = open.filter(i => DIRS.filter(([r, c]) => b[at(((i / n) | 0) + r, (i % n) + c)] === mine).length >= 2);
        const from = jab.length && Math.random() < 0.8 ? jab : open;
        b[from[(Math.random() * from.length) | 0]] = p;
      }
      p = 3 - p;
    }
    assert.ok(turns <= links, `${turns} builds for ${links} links`);
  }
});

test('the coach knows a settled game', () => {
  const b = chain(), look = toMove => { const j = S.start({ cells: b, toMove, level: 'coach', study: true }); j.run(60); return j.stop().result; };
  const up = look(WOOD), down = look(STONE);
  assert.ok(up.value > 0.95 && up.best === up.moves[0].move && b[up.best] === EMPTY);
  assert.ok(down.value < 0.05);
});
