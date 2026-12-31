// Training: a position solved to its end, the last stage as well as the first, and nothing of it left behind.
import assert from 'node:assert/strict';
import { check, start, build, ask, until, shown, press, moves, playing, myTurn } from './kit.js';

const settled = page => until(page, () => { const { app } = window.__farbank; return app.phase === 'over' || (app.phase === 'play' && app.puzzle && !app.puzzle.busy && !app.starting); }, null, 90000, 'the position to be ready');
const best = page => page.evaluate(async () => { const { app } = window.__farbank; return (await app.puzzle.at(app.game.cells)).best; });
async function solve(page) {
  for (let k = 0; k < 24; k++) {
    await settled(page);
    if (await ask(page, ({ app }) => app.phase === 'over')) break;
    const tried = await ask(page, ({ app }) => app.puzzle.marks.length);
    await build(page, await best(page));
    await until(page, n => { const { app } = window.__farbank; return app.phase === 'over' || (!app.puzzle.busy && app.puzzle.marks.length > n); }, tried, 90000, 'the move to be judged');
  }
  await shown(page, 'solved');
}

for (const [name, size, grade] of [['the first stage', 7, 1], ['the last stage', 13, 10]]) {
  check(`Training: ${name}, solved, and on to another`, { timeout: 240000 }, async ({ page }) => {
    await start(page, { mode: 'puzzle', size, grade }); await settled(page);
    await solve(page);
    assert.ok(await ask(page, ({ notebook }, s) => notebook.read().stages[s], grade), 'the stage is written in the notebook');
    const was = await moves(page);
    await press(page, '#pz-next');
    await until(page, was => { const { app } = window.__farbank; return app.phase === 'play' && !app.starting && JSON.stringify(app.game.moves.map(m => m.cell)) !== was; }, JSON.stringify(was), 90000, 'another position');
    await settled(page);
  });
}

check('leaving Training goes back to the game under way, with nothing of the position left', async ({ page }) => {
  await start(page, { mode: 'local', size: 9 }); await build(page, 40);
  await press(page, '#btn-menu'); await shown(page, 'menu'); await page.waitForTimeout(700);
  await start(page, { mode: 'puzzle', size: 7, grade: 4 }); await settled(page);
  await build(page, await best(page));
  await press(page, '#btn-menu'); await shown(page, 'menu'); await page.waitForTimeout(700);
  await press(page, '#menu-saved');
  await until(page, () => window.__farbank.app.used.mode === 'local', null, 30000, 'the game under way'); await playing(page); await page.waitForTimeout(1200);
  assert.deepEqual(await ask(page, ({ app, stage }) => ({ size: app.game.n, puzzle: !!app.puzzle, goal: !document.getElementById('goal').hidden, solving: document.getElementById('hud').classList.contains('solving'), hint: stage.board.hint })), { size: 9, puzzle: false, goal: false, solving: false, hint: -1 });
  assert.deepEqual(await moves(page), [40]);
  await myTurn(page); await build(page, 41);
});
