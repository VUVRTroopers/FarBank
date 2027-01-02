// The photos inside the cover of the old man's notebook: each of the six, brought about as a player would, and then
// looked at in the book, held up, and taken along to another browser.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { check, start, build, ask, until, press, myTurn, pick, together, gone, shown } from './kit.js';

const MOUSE = { size: [1365, 745] }, PHONE = { size: [390, 844], touch: true };
const photos = page => ask(page, ({ notebook }) => Object.keys(notebook.read().photos));
const tap = async (page, { x, y }) => { if (page.touch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); };
// Somebody of the gorge ('wood', 'stone', 'keeper'), on the screen now
const at = (page, who) => ask(page, ({ stage }, who) => { const c = who === 'keeper' ? stage.keeper : stage.cast[who], p = c.root.position, s = stage.toScreen(p.x, p.y + 0.4, p.z); return { x: s.x, y: s.y }; }, who);
const poke = async (page, who) => { await page.waitForTimeout(250); await tap(page, await at(page, who)); };
const taken = async (page, id) => {
  await until(page, id => !!window.__farbank.notebook.read().photos[id], id, 30000, `the photo '${id}'`);
  // a picture of something: not one colour all over
  const { w, h, tones } = await page.evaluate(async id => {
    const i = new Image(); i.src = window.__farbank.notebook.picture(id); await i.decode();
    const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data, seen = new Set(); for (let k = 0; k < d.length; k += 4) seen.add(d[k] >> 4 << 8 | d[k + 1] >> 4 << 4 | d[k + 2] >> 4);
    return { w: i.width, h: i.height, tones: seen.size };
  }, id);
  assert.deepEqual([w, h], [192, 144]); assert.ok(tones > 40, `${id}: only ${tones} tones in it`);
};
const calm = (page, who) => until(page, who => { const c = window.__farbank.stage.cast[who]; return c.mode === 'idle' || c.mode === 'watch'; }, who, 20000, `the ${who} builder to be done`);

for (const [where, options] of [['with a mouse', MOUSE], ['on a phone', PHONE]]) {
  check(`teasing the builders, ${where}`, options, async ({ page }) => {
    await start(page, { mode: 'local', size: 7 });
    for (let n = 1; n <= 4; n++) {
      await calm(page, 'wood'); await poke(page, 'wood');
      if (n === 3) {                // he may be out of sight on a phone, but his portrait laughs as well
        await until(page, () => window.__farbank.stage.cast.stone.act?.name === 'glance', null, 9000, 'the Mason to look over'); if (page.touch) await press(page, '#card-2 .portrait-frame'); else await poke(page, 'stone'); await taken(page, 'mason'); }
    }
    await taken(page, 'woodsman');
    assert.deepEqual((await photos(page)).sort(), ['mason', 'woodsman']);
    assert.equal(await ask(page, ({ app }) => app.game.moves.length), 0, 'nothing was built by it');
  });

  check(`knocking at the cabin, and the old man with his lantern, ${where}`, options, async ({ page }) => {
    await start(page, { mode: 'local', size: 7 });
    const out = () => until(page, () => { const k = window.__farbank.stage.keeper; return k.out && k.step && k.step.do !== 'walk'; }, null, 20000, 'him to come to the door');
    await ask(page, ({ stage }) => { stage.keeper.knock(); }); await out(); await page.waitForTimeout(700);
    assert.deepEqual(await photos(page), [], 'not for a knock alone');
    await poke(page, 'keeper');
    await taken(page, 'knock');
    await page.evaluate(() => { document.querySelector('input[name=light][value=night]').click(); });
    await ask(page, ({ stage }) => { const k = stage.keeper; k.place(); k.visit([{ do: 'walk', path: [k.spots.front || k.spots.step], speed: 0.33 }, { do: 'face', yaw: k.outYaw() }, { do: 'pose', pose: 'stars', time: 9 }], { lantern: true }); });
    await until(page, () => window.__farbank.stage.keeper.step?.pose === 'stars', null, 30000, 'him to look at the stars');
    await poke(page, 'keeper'); await taken(page, 'dark');
  });

  for (const won of ['wood', 'stone']) for (const reduced of [false, true]) if (!reduced || won === 'wood') {
    check(`home over what was built: the ${won} builder, ${where}${reduced ? ', reduced motion' : ''}`, { ...options, reduced }, async ({ page }) => {
      await start(page, { mode: 'local', size: 7, swap: false });
      const line = won === 'wood' ? [21, 22, 23, 24, 25, 26, 27] : [3, 10, 17, 24, 31, 38, 45], rest = won === 'wood' ? [0, 1, 2, 3, 4, 5] : [0, 1, 2, 4, 5, 6, 7];
      for (let k = 0; k < 7; k++) for (const c of won === 'wood' ? [line[k], rest[k]] : [rest[k], line[k]]) if (c !== undefined) { await myTurn(page); await build(page, c); }
      await taken(page, 'home');
      await shown(page, 'result');
    });
  }
}

check('two friends who wave to each other', async ({ page: a, open }) => {
  const b = await open('bob', { name: 'Bob', ...PHONE });
  await pick(a, { mode: 'online', size: 7, side: 'wood', swap: true }); await pick(b, { mode: 'online' });
  await press(a, '#menu-start'); await until(b, () => /Alice/.test(document.getElementById('lobby-list').textContent)); await press(b, '#lobby-list button[data-join]'); await together(a, b);
  await press(a, '#card-1 .portrait-frame'); await a.waitForTimeout(600);
  assert.deepEqual(await photos(a), [], 'one wave is not enough');
  await press(b, '#card-2 .portrait-frame');
  for (const p of [a, b]) await taken(p, 'two');
});

for (const [where, options] of [['with a mouse', MOUSE], ['on a phone', PHONE]]) {
  check(`new photos drop into the book, are held up to look at, and go along to another browser, ${where}`, options, async ({ page, open }) => {
    const closed = p => p.keyboard.press('Escape').then(() => gone(p, 'notebook'));
    const atRest = p => until(p, () => { const { book } = window.__farbank; return book.up && !book.busy && document.querySelectorAll('.nb-slot .nb-print').length > 0 && !document.querySelector('.nb-slot .wet'); }, null, 30000, 'the photos to lie in the book');
    await start(page, { mode: 'local', size: 7 });
    for (const id of ['knock', 'woodsman']) { await ask(page, ({ stage }, id) => { stage.album.now = stage.album.shoot(id).catch(e => console.error(e)); }, id); await until(page, id => !!window.__farbank.notebook.read().photos[id], id); }
    await ask(page, ({ stage }) => { stage.onWindow(); });
    await atRest(page);
    assert.equal(await page.locator('.nb-slot .nb-spot').count(), 6);
    assert.deepEqual(await page.locator('.nb-slot button.nb-print b').allTextContents(), ['Somebody knocked', 'The Woodsman']);
    // the whole page is on the screen, and no photo hides another
    const boxes = await page.evaluate(() => [...document.querySelectorAll('.nb-slot .nb-mount')].map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }));
    for (const [l, t, r, b] of boxes) assert.ok(l >= 0 && t >= 0 && r <= page.viewportSize().width && b <= page.viewportSize().height);
    await press(page, '.nb-slot button.nb-print'); await until(page, () => !!document.querySelector('.nb-held')); await page.waitForTimeout(500);
    const [big, small] = await page.evaluate(() => ['.nb-held canvas', '.nb-slot .nb-print canvas'].map(s => document.querySelector(s).getBoundingClientRect().width));
    assert.ok(big > small * 1.15, `${big} wide held up, ${small} on the page`);
    await page.keyboard.press('Escape'); await until(page, () => !document.querySelector('.nb-held'));
    assert.ok(await ask(page, ({ book }) => book.up), 'only the photo is put back');
    await press(page, '.nb-slot button.nb-print'); await until(page, () => !!document.querySelector('.nb-held')); await page.waitForTimeout(500);
    await press(page, '.nb-held'); await until(page, () => !document.querySelector('.nb-held'));
    await press(page, '.nb-tab[data-ch=title]'); await until(page, () => !!document.querySelector('.nb-glyph[data-icon=save]') && !window.__farbank.book.busy); await page.waitForTimeout(400);
    const [file] = await Promise.all([page.waitForEvent('download'), press(page, '.nb-glyph[data-icon=save]')]), buffer = fs.readFileSync(await file.path());
    await closed(page);
    // by file: with the pictures. By link: which there are, and stand-ins for the pictures
    const b = await open('bob', options); await start(b, { mode: 'local', size: 7 });
    await b.setInputFiles('#open-file', { name: 'FarBank-notebook.json', mimeType: 'application/json', buffer });
    await until(b, () => Object.keys(window.__farbank.notebook.read().photos).length === 2);
    for (const id of ['knock', 'woodsman']) assert.equal(await ask(b, ({ notebook }, id) => notebook.picture(id), id), await ask(page, ({ notebook }, id) => notebook.picture(id), id));
    const link = await page.evaluate(async () => { const { toProgress } = await import('/js/carry.js'), { notebook, sightings } = window.__farbank; return toProgress(location.href, { book: notebook.read(), mark: '', sights: sightings?.all || {} }); });
    const c = await open('cara', { ...options, at: link }); await shown(c, 'progress'); await press(c, '#pg-add');
    await until(c, () => Object.keys(window.__farbank.notebook.read().photos).length === 2);
    assert.equal(await ask(c, ({ notebook }) => notebook.picture('knock')), null);
    const tones = await c.evaluate(async () => { const { book } = window.__farbank; book.load(); const pic = await book.photo('knock'), d = pic.getContext('2d').getImageData(0, 0, pic.width, pic.height).data, seen = new Set(); for (let k = 0; k < d.length; k += 4) seen.add(d[k] >> 4 << 8 | d[k + 1] >> 4 << 4 | d[k + 2] >> 4); return seen.size; });
    assert.ok(tones > 40, 'another picture of it stands in');
  });
}
