import test from 'node:test';
import assert from 'node:assert/strict';
import { HexGame, WOOD, STONE } from '../js/hex.js';
import { Notebook, readBook, gameOf, toFile, fromFile, together, bothMarks, isFresh, isPicture, worthKeeping, blank, KEY, MOST_GAMES, PHOTO_IDS } from '../js/notebook.js';

const shelf = (start = {}) => { const m = new Map(Object.entries(start)); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), m }; };
const bookOn = store => { let t = 1.7e12; const b = new Notebook({ store, now: () => (t += 60000) }); return b; };
// the Woodsman straight across row `r` of an n×n board, the Mason a row below
function across(n, r = 1) {
  const g = new HexGame({ n, swap: false });
  for (let c = 0; c < n; c++) { g.play(r * n + c); if (!g.over) g.play((r + 2) * n + c); }
  return g;
}

test('a finished game is kept, and opens again just as it was', () => {
  const B = bookOn(shelf()), g = across(7);
  assert.ok(g.over);
  assert.ok(B.game(g, { how: 'cpu', me: WOOD, level: 6, ms: 95000 }));
  const [e] = B.read().games;
  assert.deepEqual([e.how, e.me, e.lv, e.w, e.why, e.k, e.n], ['cpu', WOOD, 6, WOOD, 'connect', 13, 7]);
  const rec = gameOf(e, { [WOOD]: '', [STONE]: 'Computer, Journeyman III' });
  assert.deepEqual(rec.game.cells, g.cells);
  assert.equal(rec.game.winner, WOOD);
  assert.equal(rec.names[STONE], 'Computer, Journeyman III');
  assert.deepEqual(B.read().sum, { games: 1, won: 1, lost: 0, moves: 13, ms: 95000, solved: 0 });
});

test('how it ended is kept when the board alone does not say', () => {
  const B = bookOn(shelf());
  for (const why of ['resign', 'time', 'left']) {
    const g = new HexGame({ n: 9, swap: true });
    g.play(40); g.play(41); g.play(30);
    g.winner = STONE; g.reason = why; g.path = null;
    B.game(g, { how: 'net', me: WOOD, foe: 'Alice' });
  }
  const games = B.read().games;
  assert.deepEqual(games.map(e => e.why), ['resign', 'time', 'left']);
  assert.ok(games.every(e => e.foe === 'Alice' && gameOf(e).game.reason === e.why && gameOf(e).game.winner === STONE));
  assert.equal(B.read().sum.lost, 3);
});

test('two at one board: nobody won or lost it', () => {
  const B = bookOn(shelf());
  B.game(across(7), { how: 'two' });
  assert.deepEqual([B.read().sum.games, B.read().sum.won, B.read().sum.lost], [1, 0, 0]);
  assert.equal(B.read().games[0].me, undefined);
});

test('a game picked up again after a reload is not written down twice', () => {
  const B = bookOn(shelf()), g = across(7);
  B.game(g, { how: 'cpu', me: WOOD, level: 3 });
  assert.equal(B.game(g, { how: 'cpu', me: WOOD, level: 3, again: true }), false);
  assert.ok(B.game(g, { how: 'cpu', me: WOOD, level: 3 }));            // played again, move for move
  assert.equal(B.read().games.length, 2);
});

test('an unfinished game is no entry', () => {
  const B = bookOn(shelf()), g = new HexGame({ n: 7, swap: false });
  g.play(3);
  assert.equal(B.game(g, { how: 'cpu', me: WOOD, level: 3 }), false);
  assert.equal(B.read().games.length, 0);
});

test('only so many games are kept, and the totals go on', () => {
  const B = bookOn(shelf()), g = across(7);
  for (let i = 0; i < MOST_GAMES + 15; i++) B.game(g, { how: 'cpu', me: i % 3 ? WOOD : STONE, level: 1 });
  const b = B.read();
  assert.equal(b.games.length, MOST_GAMES);
  assert.equal(b.sum.games, MOST_GAMES + 15);
  assert.equal(b.sum.won + b.sum.lost, MOST_GAMES + 15);
  assert.ok(JSON.stringify(b).length < 60000);
});

test('a full browser loses its oldest games, not the book', () => {
  const store = shelf();
  const set = store.setItem;
  store.setItem = (k, v) => { if (v.length > 6000) throw new Error('quota'); set(k, v); };
  const B = bookOn(store), g = across(9);
  for (let i = 0; i < 80; i++) assert.ok(B.game(g, { how: 'cpu', me: WOOD, level: 2 }));
  const kept = readBook(JSON.parse(store.getItem(KEY)));
  assert.ok(kept.games.length >= 15 && kept.games.length < 80);
  assert.equal(kept.sum.games, 80);
  assert.equal(kept.games.at(-1).t, B.read().games.at(-1).t);
});

test('stages, crests and sights: the first time is what counts', () => {
  const B = bookOn(shelf());
  assert.deepEqual([B.solved(9, 3), B.solved(9, 3), B.solved(13, 3), B.saw('otter')], [true, false, true, true], 'the old man only sits down to write for a first');
  const at = B.read().seen.otter;
  assert.equal(B.saw('otter'), false);
  assert.equal(B.solved(9, 11), false);
  B.crest(11, 4); B.crest(11, 7);
  const b = B.read();
  assert.deepEqual(b.stages[3].by, { 9: 2, 13: 1 });
  assert.equal(b.sum.solved, 3);
  assert.equal(b.seen.otter, at);
  assert.equal(b.best[11].rank, 7);
});

test('there is something new in it until it is opened', () => {
  const B = bookOn(shelf());
  assert.equal(B.fresh, false);
  B.saw('fox');
  assert.equal(B.fresh, true);
  B.opened();
  assert.equal(B.fresh, false);
  B.solved(7, 1);
  assert.equal(B.fresh, true);
  assert.equal(isFresh(blank()), false);
});

test('two tabs write in the same book', () => {
  const store = shelf(), a = bookOn(store), b = bookOn(store);
  a.saw('fox'); b.saw('otter'); a.solved(7, 2);
  assert.deepEqual(Object.keys(bookOn(store).read().seen).sort(), ['fox', 'otter']);
});

test('nothing can be kept: it lasts the visit', () => {
  const B = new Notebook({ store: { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } } });
  B.saw('fox'); B.game(across(7), { how: 'two' });
  assert.equal(B.read().games.length, 1);
  assert.ok(B.read().seen.fox);
});

test('what makes no sense is left out', () => {
  const good = { t: 1.7e12, how: 'cpu', m: '7n/0102', k: 2, w: 1, why: 'resign', me: 1, lv: 3 };
  const b = readBook({ v: 1, since: 'x', games: [good, { ...good, lv: 99 }, { ...good, w: 3 }, { ...good, m: '7n/<b>' }, { ...good, me: 0 }, null, 7],
    sum: { games: -4, won: 'a' }, best: { 11: { rank: 40, t: 1 }, 9: { rank: 2, t: 1.7e12 } }, stages: { 3: { t: 1.7e12, by: { 9: -1 } }, 77: {} }, seen: { 'a<b>': 5, fox: 1.7e12, owl: 'x' } });
  assert.equal(b.games.length, 1);
  assert.equal(b.sum.games, 1);
  assert.deepEqual([b.best, b.stages, b.seen], [{ 9: { rank: 2, t: 1.7e12 } }, {}, { fox: 1.7e12 }]);
  for (const bad of [null, 5, 'x', [], { v: 2 }]) assert.deepEqual(readBook(bad), blank());
});

test('a copy in a file, and one book taken into another', () => {
  const s1 = shelf(), s2 = shelf(), A = bookOn(s1), B = bookOn(s2);
  A.game(across(7), { how: 'cpu', me: WOOD, level: 5 }); A.solved(9, 2); A.saw('fox'); A.crest(9, 5);
  B.now = () => 1.8e12;
  B.game(across(9), { how: 'two' }); B.solved(9, 2); B.solved(9, 2); B.saw('fox'); B.saw('owl'); B.crest(9, 3);
  const file = fromFile(toFile(A.read(), { mark: '0500', sights: { fox: 3, 'x<': 2 } }));
  assert.deepEqual(file.book, A.read());
  assert.deepEqual([file.mark, file.sights], ['0500', { fox: 3 }]);
  const all = together(B.read(), file.book);
  assert.deepEqual(all.games.map(e => e.n), [7, 9]);
  assert.deepEqual([all.sum.games, all.sum.won], [2, 1]);
  assert.equal(all.best[9].rank, 5);
  assert.deepEqual(all.stages[2].by, { 9: 2 });
  assert.equal(all.seen.fox, A.read().seen.fox);
  assert.deepEqual(Object.keys(all.seen).sort(), ['fox', 'owl']);
  assert.deepEqual(together(all, file.book), all);                       // opening the same copy again changes nothing
  for (const bad of ['', '{}', 'null', '(;FF[4])', '{"farbank":"notebook"}']) assert.equal(fromFile(bad), null);
  assert.equal(bothMarks('0500', '3A01'), '3A01');
  assert.equal(bothMarks('', '0100'), '0100');
});

const PIC = (x = 'A') => `data:image/png;base64,${x.repeat(400)}==`;

test('a photo is kept once, beside the book and not in it', () => {
  const s = shelf(), B = bookOn(s);
  assert.equal(worthKeeping(B.read()), false);
  assert.equal(B.photo('home', PIC()), true);
  assert.equal(B.photo('home', PIC('B')), false, 'the first one stays');
  assert.equal(B.photo('elsewhere', PIC()), false);
  assert.deepEqual(Object.keys(B.read().photos), ['home']);
  assert.equal(B.picture('home'), PIC());
  assert.ok(!s.m.get(KEY).includes('base64'));
  assert.ok(B.fresh && worthKeeping(B.read()));
  B.opened(); assert.equal(B.fresh, false);
  // no room for the picture, or something else in its place: the photo is still down as taken
  const full = shelf(), set = full.setItem; full.setItem = (k, v) => { if (v.includes('base64')) throw new Error('quota'); set(k, v); };
  const C = bookOn(full); assert.equal(C.photo('two', PIC()), true); assert.ok(C.read().photos.two); assert.equal(C.picture('two'), null);
  for (const bad of ['https://example.com/x.png', 'data:image/svg+xml;base64,AAAA', 'data:image/png;base64,"><b>', `data:image/png;base64,${'A'.repeat(4e5)}`, null, 7]) assert.equal(isPicture(bad), false);
});

test('photos go along in the file, and the earlier of two is kept', () => {
  const A = bookOn(shelf()), B = bookOn(shelf());
  A.photo('home', PIC('A')); A.photo('dark', PIC('A')); A.photo('two', PIC('A'));
  const before = A.read().photos.home; B.now = () => before - 9e5; B.photo('home', PIC('B')); B.now = () => 1.8e12; B.photo('dark', PIC('B')); B.photo('knock', PIC('B'));
  const file = fromFile(toFile(A.read(), { pics: { ...A.pictures, mason: 'javascript:alert(1)', x: PIC() } }));
  assert.deepEqual(Object.keys(file.pics), ['home', 'dark', 'two']);
  assert.deepEqual(fromFile(toFile(A.read())).pics, {});
  const had = { ...B.read().photos }, all = together(B.read(), file.book);
  B.write(b => { Object.assign(b, all); });
  B.pasteAll(file.pics, file.book.photos, had);
  assert.deepEqual(Object.keys(all.photos).sort(), ['dark', 'home', 'knock', 'two']);
  assert.deepEqual(PHOTO_IDS.map(id => B.picture(id)?.at(-3) ?? '-').join(''), 'BB--AA');
});

// ---- his words -------------------------------------------------------------------------------------

test('every line he can write comes out whole, and every sight has its picture', async () => {
  const { DIARY, SIGHTS, PHOTOS, heading, remark, linesFor } = await import('../js/notebook-words.js');
  const { STOCK } = await import('../js/photo-set.js');
  assert.deepEqual([Object.keys(PHOTOS), Object.keys(STOCK)], [PHOTO_IDS, PHOTO_IDS]);
  for (const id of PHOTO_IDS) assert.match(STOCK[id], /^data:image\/webp;base64,[A-Za-z0-9+/=]{4000,40000}$/);
  const { SKETCH } = await import('../js/sketch-set.js');
  const { levelName } = await import('../js/levels.js');
  const said = new Set();
  for (const how of ['cpu', 'net', 'two']) for (const me of [WOOD, STONE]) for (const w of [WOOD, STONE]) for (const why of ['connect', 'resign', 'time', 'left']) {
    for (const n of [7, 9, 11, 13]) for (const k of [2, n * 2, n * 4, n * n - 2]) for (const aid of [0, 1]) for (const up of [0, 1]) for (const hour of [2, 14]) for (let i = 0; i < 12; i++) {
      const e = { t: 1.7e12 + i * 1000, how, n, k, w, why, ms: 0, ...(how !== 'two' && { me }), ...(how === 'cpu' && { lv: 1 + (i % 10), aid, up }), ...(how === 'net' && i % 2 && { foe: 'Alice' }) };
      const line = remark(e, levelName, hour);
      assert.ok(line && !/[{}]|undefined|\bnull\b/.test(line), line);
      assert.ok(/^[A-Z0-9]/.test(line), line);
      assert.ok(!/undefined/.test(heading(e, levelName)));
      for (const l of linesFor(e, hour)) said.add(l);
    }
  }
  const all = [...Object.values(DIARY.won), ...Object.values(DIARY.lost), ...Object.values(DIARY.two), DIARY.late].flat();
  assert.deepEqual(all.filter(l => !said.has(l)), []);
  assert.deepEqual(SIGHTS.map(s => s.pic).filter(p => !SKETCH.names.includes(p)), []);
  assert.equal(new Set(SIGHTS.map(s => s.pic)).size, SKETCH.names.length);
});

test('the sights he draws are ones the gorge can tell of', async () => {
  const { SIGHTS } = await import('../js/notebook-words.js');
  const { readFileSync, readdirSync } = await import('node:fs');
  const dir = new URL('../js/', import.meta.url), src = readdirSync(dir).filter(f => f.endsWith('.js') && !/notebook|sketch-set|book\.js/.test(f)).map(f => readFileSync(new URL(f, dir), 'utf8')).join('\n');
  for (const id of SIGHTS.flatMap(s => [...s.ids, ...(s.more || [])])) assert.ok(src.includes(`'${id}'`), id);
});
