// What other players call themselves: a rude name isn't shown, and any name can be hidden (js/manners.js, js/namecard.js).
import assert from 'node:assert/strict';
import { check, pick, press, shown, gone, until, build, ask, myTurn, textOf, together, hasMoves } from './kit.js';

// Turned by thirteen letters, as in js/manners.js: nobody has to read it here.
const RUDE = [...'Ovt Pbpx'].map(c => (c === ' ' ? c : String.fromCharCode((c.charCodeAt(0) - (c < 'a' ? 65 : 97) + 13) % 26 + (c < 'a' ? 65 : 97)))).join('');
const lobbyHas = (page, what, want = true) => until(page, ([w, want]) => document.getElementById('lobby-list').textContent.includes(w) === want, [what, want], 20000, `the lobby ${want ? 'to show' : 'to lose'} ${what.length}-letter words`);
const cardName = (page, p) => page.evaluate(p => document.querySelector(`#card-${p} .name`).textContent, p);

check('a rude name is not shown in the lobby, at the board or in what is saved', async ({ page: a, open, room }) => {
  const b = await open('bob', { name: RUDE, size: [390, 844], touch: true });
  await pick(b, { mode: 'online', size: 7, side: 'wood', swap: false }); await pick(a, { mode: 'online' });
  await shown(b, 'lobby-name-says');                                                       // and its owner is told
  await press(b, '#menu-start'); await shown(b, 'wait');
  await lobbyHas(a, "Woodsman's game"); await lobbyHas(a, RUDE, false);
  // a tap on the name: why it is hidden, and how to see it after all
  await press(a, '#lobby-list .named'); await shown(a, 'namecard');
  assert.deepEqual([await textOf(a, 'nc-name'), await textOf(a, 'nc-hide')], ['Woodsman', 'Show this name']); assert.match(await textOf(a, 'nc-says'), /may be rude/);
  await press(a, '#nc-hide'); assert.equal(await textOf(a, 'nc-name'), RUDE); await lobbyHas(a, `${RUDE}'s game`);
  await press(a, '#nc-hide'); assert.equal(await textOf(a, 'nc-name'), 'Woodsman'); await lobbyHas(a, RUDE, false);
  await a.keyboard.press('Escape'); await gone(a, 'namecard');
  await press(a, '#lobby-list button[data-join]'); await together(a, b);
  assert.deepEqual([await cardName(a, 1), await cardName(b, 2)], ['Woodsman', 'Alice']);
  assert.doesNotMatch(await a.evaluate(() => document.body.innerText + [...document.querySelectorAll('[aria-label]')].map(e => e.ariaLabel).join()), new RegExp(RUDE));
  // somebody looking on
  const c = await open('cara', { name: 'Cara' }); await pick(c, { mode: 'online' }); await lobbyHas(c, 'Alice'); await lobbyHas(c, RUDE, false);
  // over, and noted down
  await myTurn(b); await build(b, 24); await hasMoves(a, 1);
  await press(b, '#act-resign'); await shown(b, 'confirm'); await press(b, '#confirm-ok'); await shown(a, 'result');
  assert.equal(await a.evaluate(name => JSON.stringify(localStorage).includes(name), RUDE), false);
  assert.equal(room.names.bob, RUDE);
});

check('anyone\'s name can be hidden, and stays so', async ({ page: a, open }) => {
  const b = await open('bob', { name: 'Bob' });
  await pick(a, { mode: 'online', size: 7, side: 'wood', swap: false }); await pick(b, { mode: 'online' });
  assert.equal(await a.isHidden('#lobby-name-says'), true);
  await press(a, '#menu-start'); await lobbyHas(b, "Alice's game"); await press(b, '#lobby-list button[data-join]'); await together(a, b);
  // at the board, by a tap on the name on the card
  await press(a, '#card-2 .name'); await shown(a, 'namecard');
  assert.deepEqual([await textOf(a, 'nc-name'), await textOf(a, 'nc-wins'), await textOf(a, 'nc-hide')], ['Bob', 'No crest yet', 'Hide this name']);
  await press(a, '#nc-hide'); assert.equal(await cardName(a, 2), 'Mason'); assert.match(await textOf(a, 'nc-says'), /You hid/);
  await a.keyboard.press('Escape'); await gone(a, 'namecard');
  // your own name is no button
  await a.click('#card-1 .name'); assert.equal(await a.isVisible('#namecard'), false);
  // after a reload, and whatever they call themselves next
  await a.reload(); await together(a, b); assert.equal(await cardName(a, 2), 'Mason');
  await ask(b, ({ online }) => online.setMyName('Bobby')); await a.waitForTimeout(500); assert.equal(await cardName(a, 2), 'Mason');
  await press(a, '#card-2 .name'); await shown(a, 'namecard'); await press(a, '#nc-hide');
  await until(a, () => document.querySelector('#card-2 .name').textContent === 'Bobby', null, 5000, 'the name to come back');
});

check('a friend\'s name in a private match is shown as they wrote it', async ({ page: a, open }) => {
  await pick(a, { mode: 'online', size: 7, side: 'wood', swap: false });
  await press(a, '#menu-invite'); await shown(a, 'postcard'); await press(a, '#pc-main'); await a.waitForTimeout(300);
  const link = await a.evaluate(() => navigator.clipboard.readText());
  await press(a, '#pc-close'); await gone(a, 'postcard');
  const b = await open('bob', { name: RUDE, at: link }); await shown(b, 'postcard'); await press(b, '#pc-main'); await together(a, b);
  await until(a, r => document.querySelector('#card-2 .name').textContent === r, RUDE, 10000, 'their name');
  assert.equal(await a.evaluate(() => document.querySelector('#card-2 .name').classList.contains('named')), false);
});
