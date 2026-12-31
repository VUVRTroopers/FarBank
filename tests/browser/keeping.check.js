// What is kept: games as files and links, playing on from an old position, and the old man's notebook.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { check, start, build, ask, until, shown, gone, press, moves, myTurn, playing } from './kit.js';

async function aFinishedGame(page, cells = [24, 10, 17, 12, 31]) {
  await start(page, { mode: 'local', size: 7, swap: false });
  for (const c of cells) { await myTurn(page); await build(page, c); }
  await myTurn(page); await press(page, '#act-resign'); await shown(page, 'confirm'); await press(page, '#confirm-ok'); await shown(page, 'result'); await page.waitForTimeout(700);
}
const reviewing = page => until(page, () => { const { app } = window.__farbank || {}; return app?.phase === 'over' && app.used.mode === 'record' && !app.starting; }, null, 60000, 'the saved game to be laid out');
const notebookUp = page => until(page, () => { const d = document.getElementById('notebook'); return d.open && !d.classList.contains('closed') && !window.__farbank.book.busy; }, null, 20000, 'the notebook to open');
const saved = async (page, what) => { const [file] = await Promise.all([page.waitForEvent('download'), press(page, what)]); return { name: file.suggestedFilename(), path: await file.path() }; };

check('a finished game goes to a friend as a link, and to a file and back', async ({ page, open }) => {
  await aFinishedGame(page);
  const played = await moves(page);
  await press(page, '#result [data-rec=share]'); await page.waitForTimeout(400);
  const link = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(link, /#game=7/);
  const b = await open('bob', { at: link }); await reviewing(b);
  assert.deepEqual(await moves(b), played);
  const file = await saved(page, '#result [data-rec=save]');
  assert.match(file.name, /\.sgf$/);
  const c = await open('cara'); await c.setInputFiles('#open-file', { name: file.name, mimeType: 'application/x-go-sgf', buffer: fs.readFileSync(file.path) }); await reviewing(c);
  assert.deepEqual(await moves(c), played);
});

check('playing on from the middle of a finished game, and going back to it', async ({ page }) => {
  await aFinishedGame(page); const played = await moves(page);
  await press(page, '#res-review'); await shown(page, 'ledger');
  await press(page, '#rv-first'); await until(page, () => window.__farbank.app.review === 0);
  for (const k of [1, 2]) { await press(page, '#rv-next'); await until(page, k => window.__farbank.app.review === k, k); }
  await press(page, '#act-fork'); await shown(page, 'fork'); await press(page, '#fork-go');
  await until(page, () => window.__farbank.app.fork, null, 20000, 'play to go on from there'); await playing(page); await myTurn(page);
  assert.deepEqual((await moves(page)).slice(0, 2), played.slice(0, 2));
  await build(page, await ask(page, ({ app }) => app.game.cells.lastIndexOf(0)));
  await press(page, '#act-back'); await until(page, n => !window.__farbank.app.fork && window.__farbank.app.game.moves.length === n, played.length, 30000, 'the game it came from');
});

for (const [where, options] of [['with a mouse', { size: [1365, 745] }], ['on a phone', { size: [390, 844], touch: true }]]) {
  check(`the notebook opens at the cabin window, has the game in it, and a copy opens elsewhere, ${where}`, options, async ({ page, open }) => {
    await aFinishedGame(page);
    assert.equal(await ask(page, ({ notebook }) => notebook.read().games.length), 1);
    await until(page, () => { const k = window.__farbank.stage.keeper.windowAt(), w = window.__window; window.__window = { x: k.x, y: k.y, n: w && Math.hypot(w.x - k.x, w.y - k.y) < 0.2 ? w.n + 1 : 0 }; return window.__window.n > 6; }, null, 9000, 'the view to come to rest');
    const { x, y } = await ask(page, ({ stage }) => { const w = stage.keeper.windowAt(); return { x: w.x, y: w.y }; });
    if (page.touch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
    await notebookUp(page);
    await press(page, '.nb-tab[data-ch=games]'); await until(page, () => document.querySelectorAll('.nb-slot .nb-game').length === 1, null, 9000, 'the game among the entries');
    await press(page, '.nb-tab[data-ch=title]'); await until(page, () => !!document.querySelector('.nb-glyph[data-icon=save]') && !window.__farbank.book.busy); await page.waitForTimeout(500);
    const file = await saved(page, '.nb-glyph[data-icon=save]');
    assert.equal(file.name, 'FarBank-notebook.json');
    await page.keyboard.press('Escape'); await gone(page, 'notebook');
    const b = await open('bob', options); await start(b, { mode: 'local', size: 7 });
    for (let twice = 0; twice < 2; twice++) {
      await b.setInputFiles('#open-file', { name: file.name, mimeType: 'application/json', buffer: fs.readFileSync(file.path) });
      if (!twice) { await notebookUp(b); await b.keyboard.press('Escape'); await gone(b, 'notebook'); } else await b.waitForTimeout(500);
      assert.equal(await ask(b, ({ notebook }) => notebook.read().games.length), 1);
    }
  });
}
