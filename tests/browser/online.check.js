// Two people, two browsers. The service between them is a stand-in: see room.js.
import assert from 'node:assert/strict';
import { check, pick, press, shown, gone, until, build, ask, moves, playing, myTurn, textOf } from './kit.js';

const together = async (...pages) => { for (const p of pages) { await until(p, () => window.__farbank?.online?.phase === 'playing', null, 30000, 'the match to begin'); await playing(p); } };
const hasMoves = (page, n) => until(page, n => window.__farbank?.app.game?.moves.length === n, n, 20000, `move ${n} to come over`);
const inStep = async (a, b) => assert.deepEqual(await moves(a), await moves(b));

check('a game from the lobby: host, join, play, resign, and again with sides changed', async ({ page: a, open }) => {
  const b = await open('bob', { name: 'Bob', size: [390, 844], touch: true });
  await pick(a, { mode: 'online', size: 7, side: 'wood', swap: true }); await pick(b, { mode: 'online' });
  await press(a, '#menu-start'); await shown(a, 'wait');
  await until(b, () => /Alice/.test(document.getElementById('lobby-list').textContent), null, 20000, "Alice's game in the lobby");
  await press(b, '#lobby-list button[data-join]'); await together(a, b);
  assert.deepEqual(await ask(a, ({ online }) => [online.seat, online.oppName]), [1, 'Bob']);
  assert.deepEqual(await ask(b, ({ online }) => [online.seat, online.oppName]), [2, 'Alice']);
  let n = 0;
  for (const [p, q, cell] of [[a, b, 24], [b, a, 10], [a, b, 17], [b, a, 12]]) { await myTurn(p); await build(p, cell); await hasMoves(q, ++n); }
  await inStep(a, b);
  await press(a, '#act-resign'); await shown(a, 'confirm'); await press(a, '#confirm-ok');
  for (const p of [a, b]) { await shown(p, 'result'); assert.equal(await ask(p, ({ app }) => app.game.winner), 2); }
  await press(a, '#res-again'); await press(b, '#res-again');
  for (const p of [a, b]) await until(p, () => window.__farbank.app.phase === 'play' && window.__farbank.app.game.moves.length === 0, null, 30000, 'the rematch');
  assert.deepEqual([await ask(a, ({ online }) => online.seat), await ask(b, ({ online }) => online.seat)], [2, 1]);
});

check('a private match, by the link on the postcard', async ({ page: a, open }) => {
  await pick(a, { mode: 'online', size: 9, side: 'wood', swap: true });
  await press(a, '#menu-invite'); await shown(a, 'postcard');
  await press(a, '#pc-main'); await a.waitForTimeout(300);
  const link = await a.evaluate(() => navigator.clipboard.readText());
  assert.match(link, /\/join\/9x9-mason\/#[A-Z0-9]{12}\./);
  await press(a, '#pc-close'); await gone(a, 'postcard'); await shown(a, 'wait');
  // nobody else sees it
  const c = await open('cara', { name: 'Cara' }); await pick(c, { mode: 'online' }); await c.waitForTimeout(600);
  assert.doesNotMatch(await textOf(c, 'lobby-list'), /Alice/);
  const b = await open('bob', { name: 'Bob', at: link }); await shown(b, 'postcard');
  await press(b, '#pc-main'); await together(a, b);
  assert.deepEqual(await ask(b, ({ online, app }) => [online.seat, online.oppName, app.game.n]), [2, 'Alice', 9]);
  await myTurn(a); await build(a, 40); await hasMoves(b, 1);
});

check('a dropped line and a reload lose nothing', async ({ page: a, open, room }) => {
  const b = await open('bob', { name: 'Bob' });
  await pick(a, { mode: 'online', size: 7, side: 'wood', swap: false }); await pick(b, { mode: 'online' });
  await press(a, '#menu-start'); await until(b, () => /Alice/.test(document.getElementById('lobby-list').textContent), null, 20000, "Alice's game in the lobby");
  await press(b, '#lobby-list button[data-join]'); await together(a, b);
  await myTurn(a); await build(a, 24); await hasMoves(b, 1);
  room.drop(a); await b.waitForTimeout(500);
  await myTurn(b); await build(b, 10);                      // built while the other can't hear of it
  assert.equal((await moves(a)).length, 1);
  room.back(a); await hasMoves(a, 2);
  await b.reload(); await together(b); await hasMoves(b, 2);
  await myTurn(a); await build(a, 17); await hasMoves(b, 3);
  await inStep(a, b);
});
