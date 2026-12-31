// Whole games, played with clicks and taps.
import assert from 'node:assert/strict';
import { check, start, build, myTurn, moves, ask, shown, gone, until, press, textOf, playing, timePasses } from './kit.js';

// Each keeps to a row of cells, and the Woodsman, who began, is across first.
async function acrossTheGorge(page) {
  for (let c = 0; c < 7; c++) for (const r of [3, 5]) {
    if (await ask(page, ({ app }) => app.game.over)) return;
    await myTurn(page);
    await build(page, r * 7 + c);
  }
}

for (const [where, options] of [['with a mouse', { size: [1200, 800] }], ['by touch, on a phone', { size: [390, 844], touch: true }], ['with Reduced motion', { size: [1000, 700], reduced: true }]]) {
  check(`two players build until one is across, ${where}`, options, async ({ page }) => {
    await start(page, { mode: 'local', size: 7 });
    await acrossTheGorge(page);
    await shown(page, 'result');
    assert.deepEqual(await ask(page, ({ app }) => [app.game.winner, app.game.moves.length]), [1, 13]);
    assert.match(await textOf(page, 'result-title'), /Woodsman/);
    // look back over it, move by move
    await press(page, '#res-review'); await shown(page, 'ledger');
    await press(page, '#rv-first'); await until(page, () => window.__farbank.app.review === 0);
    await press(page, '#rv-next'); await until(page, () => window.__farbank.app.review === 1);
    await press(page, '#ledger-close'); await gone(page, 'ledger');
    // and again, on a clear board
    await shown(page, 'result');
    await press(page, '#res-again'); await playing(page);
    assert.deepEqual(await moves(page), []);
    assert.equal(await ask(page, ({ app }) => app.game.cells.some(Boolean)), false);
  });
}

check('the computer answers, a move can be taken back, and the game keeps while FarBank is closed', async ({ page }) => {
  await start(page, { mode: 'cpu', size: 9, level: 1, side: 'wood', swap: false });
  for (const cell of [40, 0, 80]) {
    await myTurn(page);
    await build(page, await ask(page, ({ app }, c) => (app.game.cells[c] ? app.game.cells.indexOf(0) : c), cell));
  }
  await myTurn(page);
  assert.equal((await moves(page)).length, 6);
  await press(page, '#act-undo');
  await until(page, () => window.__farbank.app.game.moves.length === 4, null, 15000, 'the last move to be taken back');
  await myTurn(page);
  const before = await moves(page);
  await page.reload(); await shown(page, 'menu-continue');
  await press(page, '#menu-continue'); await playing(page);
  assert.deepEqual(await moves(page), before);
});

check('the Mason can claim the opening, and a player can resign', async ({ page }) => {
  await start(page, { mode: 'local', size: 9, swap: true });
  await build(page, 40); await shown(page, 'act-swap');
  await press(page, '#act-swap'); await until(page, () => window.__farbank.app.game.moves.length === 2);
  assert.equal((await moves(page))[1], 'swap');
  await myTurn(page); await press(page, '#act-resign'); await shown(page, 'confirm');
  await press(page, '#confirm-ok'); await shown(page, 'result');
  assert.equal(await ask(page, ({ app }) => app.game.reason), 'resign');
});

check('two computers play a game to its end', async ({ page }) => {
  await start(page, { mode: 'watch', size: 7, 'level-wood': 2, level: 2 });
  await press(page, '#act-speed');
  await until(page, () => window.__farbank.app.game.over, null, 120000, 'the computers to finish');
  await shown(page, 'result');
  assert.ok(await ask(page, ({ app }) => app.game.winner));
});

// The gorge fills up with moss, flowers, nests and animals as a game goes on, and all of it has to get out
// of the way of the next piece. (A dandelion beside one once froze the game.) Which cells are built on is
// random, but the same every time.
check('a long game on the biggest board, with everything that grows and lives there', { timeout: 240000 }, async ({ page }) => {
  await page.evaluate(() => document.querySelector('#f-pixel input[value=sharp]').click());      // fine enough for the smallest of it to be shown
  await start(page, { mode: 'local', size: 13, swap: false });
  let seed = 20261231;
  const cells = Array.from({ length: 169 }, (_, i) => i);
  for (let i = cells.length - 1; i > 0; i--) { seed = Math.imul(seed ^ (seed >>> 13), 1597334677) + 12345 | 0; const j = (seed >>> 0) % (i + 1); [cells[i], cells[j]] = [cells[j], cells[i]]; }
  for (const cell of cells) {
    await myTurn(page);
    if (await ask(page, ({ app }) => app.game.over)) break;
    await build(page, cell); await timePasses(page, 2);
  }
  await shown(page, 'result');
  assert.ok((await moves(page)).length > 60, 'the game was meant to be a long one');
  const { growing, blown, small } = await ask(page, ({ stage }) => { const all = stage.board.wild.growth.filter(Boolean); return { growing: all.length, blown: all.filter(g => g.puffed).length, small: stage.board.wild.shows[1] }; });
  assert.ok(growing > 40 && blown && small > 0.5, `much should have grown, and a dandelion been blown: ${JSON.stringify({ growing, blown, small })}`);
});
