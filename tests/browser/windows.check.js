// The menu, its dialogs and the cards, on windows and phones of many sizes.
import assert from 'node:assert/strict';
import { check, pick, start, build, myTurn, shown, gone, until, press, ask, textOf } from './kit.js';

const TABS = ['cpu', 'local', 'online', 'watch', 'puzzle'];

for (const [what, options, sizes] of [
  ['computer windows', {}, [[1920, 960], [1440, 780], [1365, 745], [1366, 650], [1280, 720], [1000, 545]]],
  ['phones and tablets', { touch: true }, [[390, 844], [390, 664], [360, 640], [320, 568], [844, 390], [667, 375], [820, 1180]]],
]) check(`the way into a game is in sight on every tab: ${what}`, options, async ({ page }) => {
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height }); await page.waitForTimeout(700);
    for (const mode of TABS) {
      await pick(page, { mode }); await page.waitForTimeout(250);
      const hidden = await page.evaluate(() => [...document.querySelectorAll('#menu-start, #menu-invite')].filter(e => !e.hidden).filter(e => {
        const r = e.getBoundingClientRect(), at = document.elementFromPoint(r.left + r.width / 2, r.bottom - 4);
        return r.bottom > innerHeight || r.right > innerWidth || !at || !(at === e || e.contains(at));
      }).map(e => e.textContent.trim()));
      assert.deepEqual(hidden, [], `at ${width}×${height}, on the ${mode} tab`);
      assert.ok(await page.evaluate(() => document.getElementById('menu').scrollWidth <= document.getElementById('menu').clientWidth + 1), `the menu is wider than its board at ${width}×${height}, on the ${mode} tab`);
    }
  }
});

// A card in the middle of the screen leaves the board above it as it is; one at the side, on a phone on its
// side, has the board make room. A window an odd number of pixels wide once had the two mixed up.
const placed = (page, id) => page.evaluate(id => {
  const { stage } = window.__farbank, b = document.getElementById(id).getBoundingClientRect(), i = stage.insets;
  return { card: b.left + b.width / 2, right: i.right, turned: stage.yaw > 0.1 };
}, id);
for (const [width, height] of [[1365, 745], [1366, 745], [1921, 1081], [845, 390], [844, 390]]) {
  check(`the waiting card and the end card leave the board where it belongs at ${width}×${height}`, { size: [width, height], touch: height < 520 }, async ({ page }) => {
    const right = async (id) => {
      await page.waitForTimeout(1500);                    // the card comes up, and the view eases to its place
      const p = await placed(page, id);
      assert.equal(p.turned, false, `the board is turned to the upright view behind #${id}`);
      if (height < 520) assert.ok(p.right > 200 && p.card > width * 0.6, `#${id} should stand at the side, with room made for it: ${JSON.stringify(p)}`);
      else assert.ok(p.right < 60 && Math.abs(p.card - width / 2) < 2, `#${id} should stand in the middle, and take no room at the side: ${JSON.stringify(p)}`);
    };
    await pick(page, { mode: 'online', size: 7 }); await press(page, '#menu-start'); await shown(page, 'wait'); await right('wait');
    await press(page, '#wait-cancel'); await shown(page, 'menu'); await page.waitForTimeout(700);
    await start(page, { mode: 'local', size: 7 }); await build(page, 24);
    await press(page, '#act-resign'); await shown(page, 'confirm'); await press(page, '#confirm-ok'); await shown(page, 'result'); await right('result');
  });
}

for (const [where, options] of [['a computer', {}], ['a small phone', { size: [320, 568], touch: true }]]) {
  check(`Rules and Settings open, fit and close, and a setting is remembered: ${where}`, options, async ({ page }) => {
    for (const id of ['rules', 'settings']) {
      await press(page, `#menu-${id}`); await shown(page, id); await page.waitForTimeout(300);
      assert.ok(await page.evaluate(id => { const d = document.getElementById(id), r = d.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight + 1 && d.scrollWidth <= d.clientWidth + 1; }, id), `#${id} fits the screen`);
      if (id === 'settings') await page.evaluate(() => { document.getElementById('set-music').click(); document.querySelector('#f-motion input[value=reduced]').click(); });
      await page.keyboard.press('Escape'); await gone(page, id);
    }
    const settings = () => page.evaluate(() => [document.getElementById('set-music').checked, document.querySelector('#f-motion input:checked').value]), were = await settings();
    await page.reload(); await shown(page, 'menu'); await press(page, '#menu-settings'); await shown(page, 'settings');
    assert.deepEqual(await settings(), were);
  });
}

check('every board size builds itself in turn, and zooms', async ({ page }) => {
  for (const size of [7, 13, 9, 11]) {
    await start(page, { mode: 'local', size });
    assert.equal(await ask(page, ({ stage }) => stage.board.n), size);
    await build(page, size + 1);
    await press(page, '#zoom-in'); await until(page, () => window.__farbank.stage.zoom.z > 1.05, null, 8000, 'the view to come closer');
    await press(page, '#zoom-fit'); await until(page, () => window.__farbank.stage.zoom.z < 1.01, null, 8000, 'the view to go back');
    await press(page, '#btn-menu'); await shown(page, 'menu'); await page.waitForTimeout(600);
  }
});

check('without a connection the rest of the game still works', { offline: true }, async ({ page }) => {
  await pick(page, { mode: 'online' });
  await until(page, () => window.__farbank.online.status !== 'starting' && document.getElementById('menu-start').disabled, null, 60000, 'the menu to say that online play is out of reach');
  assert.ok((await textOf(page, 'lobby-note')).length > 10 || (await textOf(page, 'lobby-list')).length > 10);
  await start(page, { mode: 'local', size: 7 }); await build(page, 24);
});

// What is moving on the page, and which way.
const moving = page => page.evaluate(() => document.getAnimations().map(a => a.animationName).filter(n => /let-down|haul-up/.test(n || '')));
const sheet = (page, id) => page.evaluate(id => { const d = document.getElementById(id); return { open: d.open, seen: d.getClientRects().length > 0, at: document.activeElement.id }; }, id);

check('Settings and the rules are let down on ropes and hauled up again, over the menu and over a game', async ({ page }) => {
  await page.waitForTimeout(1200);
  for (const id of ['settings', 'rules']) {
    await press(page, `#menu-${id}`); assert.deepEqual(await moving(page), ['let-down'], `${id} comes down`);
    await page.waitForTimeout(800); assert.deepEqual(await moving(page), []);
    await page.keyboard.press('Escape');
    assert.deepEqual(await moving(page), ['haul-up'], `${id} goes up`);
    assert.deepEqual(await sheet(page, id), { open: false, seen: true, at: `menu-${id}` }, 'closed at once, and only seen to leave');
    await page.waitForTimeout(600); assert.equal((await sheet(page, id)).seen, false);
  }
  // opened again before it is out of sight, and turning the motion down and up again moves nothing
  await press(page, '#menu-settings'); await page.waitForTimeout(700);
  await page.keyboard.press('Escape'); await page.waitForTimeout(100); await press(page, '#menu-settings'); await page.waitForTimeout(900);
  assert.deepEqual([await sheet(page, 'settings').then(s => s.open), await moving(page)], [true, []]);
  for (const motion of ['reduced', 'full']) { await page.evaluate(m => document.querySelector(`#f-motion input[value=${m}]`).click(), motion); await page.waitForTimeout(120); }
  assert.deepEqual(await moving(page), [], 'neither the menu nor Settings comes down again');
  await press(page, '#settings [value=close]'); await page.waitForTimeout(600);
  await start(page, { mode: 'local', size: 7, swap: false });
  await press(page, '#btn-settings'); assert.deepEqual(await moving(page), ['let-down']); await page.waitForTimeout(800);
  await press(page, '#settings [value=close]'); assert.deepEqual(await moving(page), ['haul-up']);
  await myTurn(page); await build(page, 24);                          // the game is there at once
  assert.equal(await ask(page, ({ app }) => app.game.moves.length), 1);
});

check('Your progress is let down in front of Settings, which stays where it is', async ({ page }) => {
  await page.waitForTimeout(1200); await press(page, '#menu-settings'); await shown(page, 'settings');
  const closers = { 'the close button': () => press(page, '#progress [value=close]'), Escape: () => page.keyboard.press('Escape'), 'a click beside it': () => page.mouse.click(30, 400) };
  for (const [how, close] of Object.entries(closers)) {
    await press(page, '#set-progress'); assert.deepEqual(await moving(page), ['let-down']); await shown(page, 'progress');
    await page.fill('#pg-paste', 'abc'); await page.press('#pg-paste', 'Enter'); assert.equal((await sheet(page, 'progress')).open, true, 'Enter in the field leaves it there');
    await close(); assert.deepEqual(await moving(page), ['haul-up'], how);
    assert.deepEqual(await sheet(page, 'progress'), { open: false, seen: true, at: 'set-progress' }, how);
    assert.equal((await sheet(page, 'settings')).open, true);
    await page.waitForTimeout(600); assert.equal((await sheet(page, 'progress')).seen, false);
  }
  // both, one right after the other
  await press(page, '#set-progress'); await shown(page, 'progress'); await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  assert.deepEqual(await moving(page), ['haul-up', 'haul-up']); await page.waitForTimeout(600);
  assert.deepEqual([(await sheet(page, 'settings')).seen, (await sheet(page, 'progress')).seen, (await sheet(page, 'menu')).open], [false, false, true]);
});

check('on a phone on its side the three of them scroll, and the focus is on the close button', { size: [667, 375], touch: true }, async ({ page }) => {
  for (const [id, way] of [['rules', '#menu-rules'], ['settings', '#menu-settings'], ['progress', '#set-progress']]) {
    await press(page, way); await shown(page, id);
    const it = await page.evaluate(id => { const f = document.querySelector(`#${id} form`), r = document.getElementById(id).getBoundingClientRect(); f.scrollTop = 9999; return [f.scrollTop > 0 || f.scrollHeight <= f.clientHeight, document.activeElement.value === 'close', r.top >= 0 && r.bottom <= innerHeight]; }, id);
    assert.deepEqual(it, [true, true, true], id);
    if (id === 'rules') { await page.keyboard.press('Escape'); await gone(page, id); }
  }
});

check('with Reduced motion Settings is simply there, and gone', { reduced: true }, async ({ page }) => {
  await press(page, '#menu-settings'); assert.deepEqual(await moving(page), []); await shown(page, 'settings');
  await page.keyboard.press('Escape'); assert.deepEqual([await moving(page), (await sheet(page, 'settings')).seen], [[], false]);
});
