// The picture is drawn less often when nobody is doing anything, and at full speed the moment somebody is (js/pace.js).
import assert from 'node:assert/strict';
import { check, start, ask, until, myTurn } from './kit.js';

// Pictures drawn for every hundred times the screen asked, over a second or two.
const share = page => page.evaluate(() => new Promise(done => {
  const { stage } = window.__farbank, was = stage.frame; let n = 0, k = 0;
  stage.frame = function (...a) { n++; return was.apply(this, a); };
  const step = () => { if (++k < 90) requestAnimationFrame(step); else { delete stage.frame; done(100 * n / k); } };
  requestAnimationFrame(step);
}));
const rests = page => until(page, () => window.__farbank.pace.resting, null, 20000, 'the picture to slow down');

check('left alone the picture slows down, and a touch, a key or a move wakes it', async ({ page }) => {
  await start(page, { mode: 'local', size: 7, swap: false });
  await rests(page);
  const beat = await ask(page, ({ pace }) => pace.beat), rest = await share(page);
  if (beat < 19) assert.ok(rest < 62, `${rest} at rest`);           // where the machine keeps up with sixty a second at all
  assert.equal(await ask(page, ({ pace }) => pace.resting), true);
  await page.mouse.move(300, 300); await page.mouse.move(310, 310);
  await page.waitForTimeout(60); assert.equal(await ask(page, ({ pace }) => pace.resting), false);
  assert.ok(await share(page) > 90, 'lively again');
  await rests(page); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(60); assert.equal(await ask(page, ({ pace }) => pace.resting), false);
  // somebody else's move, with no hand on the screen
  await rests(page); await myTurn(page); await ask(page, ({ app, stage }) => { stage.board.place(24, 1); return app.phase; });
  await page.waitForTimeout(60); assert.equal(await ask(page, ({ pace }) => pace.resting), false);
  await rests(page);
});
