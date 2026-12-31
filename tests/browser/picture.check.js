// The picture itself, really drawn, which is slow without a graphics card: so only while it is looked at.
import assert from 'node:assert/strict';
import { check, start, build, ask, myTurn, shown, press, draw, dontDraw } from './kit.js';

// How many different colours are in the picture, and how much of it the commonest one takes up.
async function colours(page) {
  await draw(page); await page.waitForTimeout(1200);
  const png = (await page.screenshot({ type: 'png' })).toString('base64');
  await dontDraw(page);
  return page.evaluate(async png => {
    const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
    const c = new OffscreenCanvas(img.width, img.height), g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, img.width, img.height).data, seen = new Map();
    for (let i = 0; i < d.length; i += 4 * 7) { const k = (d[i] >> 3) << 10 | (d[i + 1] >> 3) << 5 | d[i + 2] >> 3; seen.set(k, (seen.get(k) || 0) + 1); }
    return { colours: seen.size, most: Math.max(...seen.values()) / (d.length / 28) };
  }, png);
}
// The corners of the board, which must all be on the screen, clear of the bar at the top.
const corners = page => ask(page, ({ stage }) => { const n = stage.board.n; return [0, n - 1, n * n - n, n * n - 1].map(c => { const p = stage.toScreen(...stage.board.cellPos(c)); return [Math.round(p.x), Math.round(p.y)]; }); });

for (const [where, options] of [['a computer window', { size: [1365, 745] }], ['a phone', { size: [390, 844], touch: true }], ['a phone on its side', { size: [844, 390], touch: true }]]) {
  check(`the gorge, the board and the pieces are drawn: ${where}`, options, async ({ page }) => {
    const [w, h] = options.size;
    for (const size of [7, 13]) {
      await start(page, { mode: 'local', size, swap: false });
      const empty = await colours(page);
      assert.ok(empty.colours > 250 && empty.most < 0.35, `an empty ${size}×${size} board: ${JSON.stringify(empty)}`);
      for (const [x, y] of await corners(page)) assert.ok(x > 0 && x < w && y > 40 && y < h, `a corner of the ${size}×${size} board is off the screen, at ${x}, ${y}`);
      for (const c of [size + 1, size + 3, 2 * size + 1]) { await myTurn(page); await build(page, c); }
      await colours(page);
      await press(page, '#btn-menu'); await shown(page, 'menu'); await page.waitForTimeout(600);
    }
    assert.ok(await page.evaluate(() => document.fonts.check('16px "Pixelify Sans"')), "the game's own lettering");
  });
}

check('by night, and at the finest pixels', { size: [900, 600] }, async ({ page }) => {
  await page.evaluate(() => { document.querySelector('#f-light input[value=night]').click(); document.querySelector('#f-pixel input[value=sharp]').click(); });
  await start(page, { mode: 'local', size: 9 }); await page.waitForTimeout(2500);
  const night = await colours(page);
  assert.ok(night.colours > 120, JSON.stringify(night));
});
