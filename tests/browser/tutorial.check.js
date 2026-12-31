// The tutorial, from the old man's welcome to a first game, and what his coloured words point at.
import assert from 'node:assert/strict';
import { check, ask, until, press, playing } from './kit.js';

const at = (page, id) => until(page, id => { const t = window.__farbank.tour; return t.on && t.step?.id === id && !document.getElementById('tour').hidden && !t.busy; }, id, 60000, `the tutorial to reach "${id}"`);
const told = async page => { await page.waitForTimeout(200); await page.evaluate(() => window.__farbank.teller.finish()); await until(page, () => { const t = window.__farbank.teller; return !t.now || t.now.done; }, null, 30000, 'him to finish speaking'); };
// On to the next step. While he is still speaking, the first press only has him say the rest at once.
const onwards = async page => {
  const from = await ask(page, ({ tour }) => tour.k);
  for (let i = 0; i < 4; i++) { await press(page, '#tour-go'); await page.waitForTimeout(300); if (await ask(page, ({ tour }, k) => tour.k !== k, from)) return; }
  throw new Error(`the tutorial doesn't go on from step ${from}`);
};
const tap = async (page, cell) => {
  const p = await ask(page, ({ stage }, c) => { const q = stage.toScreen(...stage.board.cellPos(c)); return [q.x, q.y]; }, cell);
  if (page.touch) { await page.touchscreen.tap(...p); await page.waitForTimeout(250); await page.touchscreen.tap(...p); } else await page.mouse.click(...p);
};

for (const [where, options] of [['with a mouse', { size: [1365, 745] }], ['on a phone', { size: [390, 844], touch: true }]]) {
  check(`a newcomer is shown round, ${where}`, { ...options, first: true }, async ({ page }) => {
    for (const id of ['welcome', 'wood', 'stone']) { await at(page, id); await told(page); await onwards(page); }
    await at(page, 'build'); await told(page);
    await tap(page, 0); await page.waitForTimeout(400);
    assert.equal(await ask(page, ({ app }) => app.game.moves.length), 0, 'only the marked cell is built on');
    await tap(page, 24); await at(page, 'join'); await told(page);
    await tap(page, 18); await at(page, 'look'); await told(page);
    if (page.touch) { for (let i = 0; i < 4 && !await ask(page, ({ tour }) => tour.busy || tour.looked); i++) { await press(page, '#tour-go'); await page.waitForTimeout(300); } }
    else { await page.mouse.move(...await ask(page, ({ stage }) => { const q = stage.toScreen(...stage.board.cellPos(24)); return [q.x, q.y]; })); for (let i = 0; i < 8; i++) { await page.mouse.wheel(0, -120); await page.waitForTimeout(60); } }
    await until(page, () => window.__farbank.tour.looked, null, 15000, 'a closer look'); await told(page);
    await press(page, '#zoom-fit'); await at(page, 'finish'); await told(page);
    await until(page, () => { const { stage, tour, app } = window.__farbank; return !stage.zoomGoal && stage.zoom.z < 1.01 && app.phase === 'play' && tour.cells.length; }, null, 20000, 'the last gap to be marked'); await page.waitForTimeout(200);
    await tap(page, 13); await at(page, 'won');
    for (const id of ['won', 'tools', 'solo', 'coach', 'company', 'training', 'settings']) { await at(page, id); await told(page); await onwards(page); }
    await at(page, 'bye'); await told(page);
    await press(page, '#tour-game'); await playing(page);
    assert.deepEqual(await ask(page, ({ app, tour }) => [app.used.mode, tour.on, document.querySelectorAll('.lit-up').length]), ['cpu', false, 0]);
  });
}

for (const [where, options] of [['a computer window', { size: [1365, 745] }], ['a phone', { size: [390, 844], touch: true }], ['a phone on its side', { size: [844, 390], touch: true }]]) {
  check(`every coloured word points at its own thing: ${where}`, { ...options, first: true }, async ({ page }) => {
    await at(page, 'welcome');
    const ids = await page.evaluate(async () => { window.T = await import(performance.getEntriesByType('resource').map(r => r.name).find(n => /js\/tour\.js/.test(n))); return T.STEPS.map(s => s.id); });
    let pressed = 0;
    for (const id of ids) {
      if (id !== 'welcome') await page.evaluate(async id => { const t = window.__farbank.tour; t.host.hush(); await t.go(T.STEPS.findIndex(s => s.id === id)); }, id);
      await at(page, id); await told(page); await page.waitForTimeout(500);
      const words = await page.evaluate(() => [...document.querySelectorAll('#tour-text .key')].map(k => [k.light, k.textContent]));
      for (const [i, [light, word]] of words.entries()) {
        assert.ok(light, `"${word}" (${id}) has nothing to point at`);
        const p = await page.evaluate(i => { const r = document.querySelectorAll('#tour-text .key')[i].firstElementChild.getClientRects()[0]; return [r.left + r.width / 2, r.top + r.height / 2]; }, i);
        if (page.touch) await page.touchscreen.tap(...p); else await page.mouse.click(...p);
        await page.waitForTimeout(450); pressed++;
        const seen = await page.evaluate(light => {
          const lit = document.querySelectorAll('.lit-up, .ring:not([hidden]), #tour-text .now').length, el = T.LIGHTS[light].el, e = el && document.querySelector(el);
          if (!e) return { lit: el ? 0 : 1 };
          const r = e.getBoundingClientRect(), on = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return { lit, inSight: r.top < innerHeight && r.bottom > 0 && r.left < innerWidth && r.right > 0 && on.some(x => e.contains(x) || x.contains(e)) };
        }, light);
        assert.ok(seen.lit && seen.inSight !== false, `"${word}" (${id}) should show where it is: ${JSON.stringify(seen)}`);
      }
    }
    assert.ok(pressed > 10, `only ${pressed} words were found to press`);
  });
}
