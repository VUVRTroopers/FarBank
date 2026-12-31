// A player's progress: from one device to another by link, by scanning, and by file, and kept from being cleared.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import jsqr from 'jsqr';
import { check, start, build, ask, until, shown, gone, press, myTurn, textOf } from './kit.js';

const DAY = 86400000, T = Date.now() - 20 * DAY, seen = ['otter', 'owl', 'rainbow', 'daisies'];
const played = {
  'farbank.marks.v3': JSON.stringify('5A62'),
  'farbank-sightings': JSON.stringify({ games: 130, seen: { otter: 2, owl: 1, rainbow: 5, daisies: 9 }, last: null }),
  'farbank.notebook.v1': JSON.stringify({ v: 1, id: 'Abz9', since: T, read: T + DAY, sum: { games: 128, won: 71, lost: 50, moves: 6200, ms: 2e8, solved: 64 }, games: [],
    best: { 7: { rank: 5, t: T }, 9: { rank: 10, t: T + 3 * DAY }, 11: { rank: 6, t: T + 5 * DAY }, 13: { rank: 2, t: T + 6 * DAY } },
    stages: Object.fromEntries([1, 2, 3, 4].map(s => [s, { t: T + s * DAY, by: { 7: 4, 9: s } }])), seen: Object.fromEntries(seen.map((id, i) => [id, T + i * DAY])) }),
};
const card = async page => { await press(page, '#menu-settings'); await shown(page, 'settings'); await press(page, '#set-progress'); await shown(page, 'progress'); };
const state = (page, s) => until(page, s => document.getElementById('progress').dataset.state === s, s, 9000, `the card to be '${s}'`);
const sums = page => page.evaluate(() => [...document.querySelectorAll('#pg-sums b')].map(b => b.textContent));
const whatThereIs = page => ask(page, ({ notebook }) => { const b = notebook.read(); return { games: b.sum.games, stages: Object.keys(b.stages).length, seen: Object.keys(b.seen).length, mark: JSON.parse(localStorage.getItem('farbank.marks.v3') || '""') }; });
const all = { games: 128, stages: 4, seen: 4, mark: '5A62' };
async function read(page, what) {                      // the square, as another device's camera would
  const shot = await page.locator(what).screenshot(), url = `data:image/png;base64,${shot.toString('base64')}`;
  const { px, w, h } = await page.evaluate(async url => { const i = new Image(); i.src = url; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return { px: [...g.getImageData(0, 0, c.width, c.height).data], w: c.width, h: c.height }; }, url);
  return (jsqr.default || jsqr)(new Uint8ClampedArray(px), w, h)?.data;
}
const wholly = (page, what) => page.evaluate(what => { const r = document.querySelector(what).getBoundingClientRect(); return r.width > 0 && r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth; }, what);

check('progress goes from a computer to a new phone, by scanning or by link', { size: [1365, 745], store: played }, async ({ page, open }) => {
  await press(page, '#menu-settings'); await shown(page, 'settings'); assert.ok(await wholly(page, '#set-progress'), 'the way in is in sight in Settings');
  await press(page, '#set-progress'); await shown(page, 'progress');
  assert.deepEqual(await sums(page), ['128', '4/10', '4/28']);
  for (const e of ['#pg-square', '#pg-link', '#pg-file', '#pg-paste', '#pg-open']) assert.ok(await wholly(page, e), `${e} is in sight`);
  await press(page, '#pg-link'); await until(page, () => /^Copied/.test(document.getElementById('pg-how').textContent));
  const link = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(link, /\/#progress=[0-9A-Za-z]+$/);
  assert.equal(await read(page, '.pg-photo'), link);
  assert.match(await textOf(page, 'pg-foot'), /^Last copy: /);

  const b = await open('bob', { size: [390, 844], touch: true, first: true, at: link });      // never been here: this comes before any greeting
  await shown(b, 'progress'); await state(b, 'arriving');
  assert.deepEqual(await sums(b), ['128', '4/10', '4/28']);
  assert.equal((await whatThereIs(b)).games, 0);                                                // not before it is asked for
  assert.equal(new URL(b.url()).hash, '');
  await press(b, '#pg-add'); await state(b, 'added');
  assert.deepEqual(await whatThereIs(b), all);
  await press(b, '#pg-add'); await gone(b, 'progress'); await shown(b, 'menu');
  assert.equal(await ask(b, ({ tour }) => tour.on), false);

  // both play on, and it is taken back: every game counts once
  await start(b, { mode: 'local', size: 7, swap: false }); await build(b, 24); await myTurn(b); await press(b, '#act-resign'); await shown(b, 'confirm'); await press(b, '#confirm-ok'); await shown(b, 'result');
  const back = await b.evaluate(async () => { const { toProgress } = await import(document.querySelector('script[type=module][src*="main.js"]').src.replace(/main\.js.*/, 'carry.js')); const { notebook } = window.__farbank; return toProgress(location.href, { book: notebook.read(), mark: '', sights: {} }); });
  await page.fill('#pg-paste', back); await state(page, 'arriving'); await press(page, '#pg-add'); await state(page, 'added');
  assert.equal((await whatThereIs(page)).games, 129);
  await page.evaluate(hash => { location.hash = hash; }, new URL(back).hash); await state(page, 'known');
  assert.equal((await whatThereIs(page)).games, 129);
});

check('progress is pasted in, or opened from a file, on a phone', { size: [390, 844], touch: true, store: played }, async ({ page, open }) => {
  await press(page, '#menu-settings'); await shown(page, 'settings'); assert.ok(await wholly(page, '#set-progress'), 'the way in is in sight in Settings');
  await press(page, '#set-progress'); await shown(page, 'progress');
  assert.ok(await wholly(page, '#progress'));
  await press(page, '#pg-link'); await until(page, () => /^Copied/.test(document.getElementById('pg-how').textContent));
  const link = await page.evaluate(() => navigator.clipboard.readText());
  const [saved] = await Promise.all([page.waitForEvent('download'), press(page, '#pg-file')]);
  assert.equal(saved.suggestedFilename(), 'FarBank-progress.json');

  const b = await open('bob', { size: [320, 568], touch: true }); await card(b);
  assert.equal(await b.evaluate(() => document.getElementById('pg-send').hidden), true);        // nothing to send yet
  await b.fill('#pg-paste', 'https://example.com/#progress=nothing'); await shown(b, 'pg-wrong');
  await b.fill('#pg-paste', `My FarBank progress ${link}`); await state(b, 'arriving'); await press(b, '#pg-no'); await gone(b, 'progress');
  assert.equal((await whatThereIs(b)).games, 0);                                                // thought better of it
  await b.evaluate(() => document.getElementById('settings').close()); await card(b);
  await b.setInputFiles('#open-file', { name: 'FarBank-progress.json', mimeType: 'application/json', buffer: fs.readFileSync(await saved.path()) });
  await state(b, 'arriving'); await press(b, '#pg-add'); await state(b, 'added');
  assert.deepEqual(await whatThereIs(b), all);
});

check('the browser is asked to keep it, once there is something to keep', { size: [1200, 800] }, async ({ page }) => {
  await page.evaluate(() => { window.__asked = 0; navigator.storage.persisted = async () => false; navigator.storage.persist = async () => { window.__asked++; return true; }; });
  await page.waitForTimeout(4500);
  assert.equal(await page.evaluate(() => window.__asked), 0);
  await start(page, { mode: 'local', size: 7, swap: false }); await build(page, 24); await myTurn(page); await press(page, '#act-resign'); await shown(page, 'confirm'); await press(page, '#confirm-ok'); await shown(page, 'result');
  await until(page, () => window.__asked === 1);
});

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
check('a player on an iPhone is told once that Safari may clear it', { size: [390, 844], touch: true, agent: IPHONE, store: played }, async ({ page }) => {
  await shown(page, 'confirm');
  assert.match(await textOf(page, 'confirm'), /Safari can clear/);
  await press(page, '#confirm-ok'); await shown(page, 'progress');
  assert.match(await textOf(page, 'pg-foot'), /Home Screen/);
  await page.evaluate(() => document.getElementById('progress').close());
  await start(page, { mode: 'local', size: 7, swap: false }); await press(page, '#btn-menu'); await shown(page, 'menu'); await page.waitForTimeout(1800);
  assert.equal(await page.evaluate(() => document.getElementById('confirm').open), false);
});
