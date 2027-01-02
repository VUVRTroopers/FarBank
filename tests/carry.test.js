import test from 'node:test';
import assert from 'node:assert/strict';
import { pack, unpack, toProgress, fromProgress, joined, brings, SIGHT_IDS } from '../js/carry.js';
import { Notebook, blank, tallies, toFile, fromFile, together, worthKeeping, PHOTO_IDS } from '../js/notebook.js';
import { SIGHTS } from '../js/notebook-words.js';
import { SIZES, award } from '../js/marks.js';
import { HexGame, WOOD } from '../js/hex.js';

const HOME = 'https://example.com/FarBank/';
const T = new Date(2027, 2, 14, 21, 40).getTime(), DAY = 86400000;
const shelf = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
const device = () => { let t = T; return { book: new Notebook({ store: shelf(), now: () => (t += 60000) }), mark: '', sights: {} }; };
const has = d => ({ book: d.book.read(), mark: d.mark, sights: d.sights });
const play = (d, times = 1) => { for (let k = 0; k < times; k++) { const g = new HexGame({ n: 7, swap: false }); g.play(24); g.play(10); g.play(17); g.resign(g.toMove); d.book.game(g, { how: 'cpu', me: WOOD, level: 3, ms: 90000 }); } };
// what the game does with progress from elsewhere: added while the book is being written in
const take = (d, got) => d.book.write(b => { const all = joined({ ...has(d), book: b }, got); Object.assign(b, all.book); d.mark = all.mark; d.sights = all.sights; });
const send = (from, to) => { const got = fromProgress(toProgress(HOME, has(from))); assert.ok(got); take(to, got); };

function wellPlayed() {
  const b = blank(); let mark = '';
  b.id = 'k3Zq'; b.since = T - 40 * DAY;
  SIZES.forEach((n, i) => { mark = award(mark, n, 10 - i).mark; b.best[n] = { rank: 10 - i, t: T - i * DAY }; });
  for (let s = 1; s <= 10; s++) b.stages[s] = { t: T - s * DAY, by: Object.fromEntries(SIZES.slice(0, 1 + s % 4).map(n => [n, 3 * s + n])) };
  const sights = {};
  SIGHT_IDS.forEach((id, i) => { b.seen[id] = T - i * DAY; sights[id] = 1 + i * 7; });
  b.tally = { Ab12: { games: 40, won: 21, lost: 19, moves: 1800, ms: 3600000, solved: 12 }, '00z9': { games: 3, won: 0, lost: 3, moves: 90, ms: 120000, solved: 400 } };
  b.sum = { games: 543, won: 301, lost: 222, moves: 23890, ms: 200 * 3600000, solved: 912 };
  PHOTO_IDS.forEach((id, i) => { if (id !== 'mason') b.photos[id] = T - i * 3 * DAY; });
  return { book: b, mark, sights };
}
const dayOf = t => new Date(t).toDateString();

test('everything but the games comes through the link, each date on its own day', () => {
  const p = wellPlayed(), link = toProgress(`${HOME}?x=1#game=7`, p), q = fromProgress(link);
  assert.match(link, /^https:\/\/example\.com\/FarBank\/#progress=[0-9A-Za-z]+$/);
  assert.equal(q.mark, p.mark);
  assert.deepEqual(q.sights, p.sights);
  assert.deepEqual(q.book.sum, p.book.sum);
  assert.deepEqual(tallies(q.book), tallies(p.book));
  assert.deepEqual(q.book.games, []);
  assert.equal(dayOf(q.book.since), dayOf(p.book.since));
  for (const n of SIZES) { assert.equal(q.book.best[n].rank, p.book.best[n].rank); assert.equal(dayOf(q.book.best[n].t), dayOf(p.book.best[n].t)); }
  for (let s = 1; s <= 10; s++) { assert.deepEqual(q.book.stages[s].by, p.book.stages[s].by); assert.equal(dayOf(q.book.stages[s].t), dayOf(p.book.stages[s].t)); }
  for (const id of SIGHT_IDS) assert.equal(dayOf(q.book.seen[id]), dayOf(p.book.seen[id]));
  assert.deepEqual(Object.keys(q.book.photos), Object.keys(p.book.photos));
  for (const id of Object.keys(p.book.photos)) assert.equal(dayOf(q.book.photos[id]), dayOf(p.book.photos[id]));
  assert.ok(link.length < 700, `${link.length} letters`);
});

test('a link is found in the middle of a message', () => {
  const p = wellPlayed(), link = toProgress(HOME, p);
  assert.equal(fromProgress(`here it is:\n${link}\nsent from my phone`).book.sum.games, 543);
  assert.equal(fromProgress(`<${link}>`).book.sum.games, 543);
});

test('every sight in the notebook has a number of its own in the link', () => {
  for (const s of SIGHTS) for (const id of [...s.ids, ...(s.more || [])]) assert.ok(SIGHT_IDS.includes(id), `${id} is missing at the end of SIGHT_IDS`);
  assert.equal(new Set(SIGHT_IDS).size, SIGHT_IDS.length);
  // the order is part of every link that was ever sent
  assert.equal(SIGHT_IDS.slice(0, 35).join(), 'deer,fawn,rabbit,rabbit-pair,fox,squirrel,squirrel-chase,squirrel-lamp,squirrel-scold,marmot,marmot-bask,heron,ducks,ducklings,frog,vole,otter,owl,owl-flushed,woodpecker,magpie,chicks,salmon-run,white-stag,daisies,dandelion,dandelion-blown,foxfire,lichen,stonecrop,houseleek,sapling,snail,rainbow,moonbow');
});

test('photos are in the link only when there are any, and links from before them still open', () => {
  const p = wellPlayed(), all = toProgress(HOME, p); p.book.photos = {};
  const none = toProgress(HOME, p);
  assert.ok(none.length < all.length && all.length - none.length < 30, `${none.length} and ${all.length} letters`);
  assert.deepEqual(fromProgress(none).book.photos, {});
  assert.equal(PHOTO_IDS.slice(0, 6).join(), 'home,knock,woodsman,mason,dark,two');          // part of every link too
  p.book.photos = { two: T }; assert.deepEqual(Object.keys(fromProgress(toProgress(HOME, p)).book.photos), ['two']);
  assert.ok(brings({ ...p, book: { ...p.book, photos: {} } }, p));
});

test('a link that is cut short or altered is no link', () => {
  const s = pack(wellPlayed());
  for (const cut of [1, 2, 7, 60, s.length - 8]) assert.equal(unpack(s.slice(0, -cut)), null);
  let passed = 0;
  for (let i = 0; i < s.length; i++) if (unpack(s.slice(0, i) + (s[i] === 'a' ? 'b' : 'a') + s.slice(i + 1)) && s[i] !== 'a') passed++;
  assert.ok(passed <= 1, `${passed} altered links were taken`);
  for (const junk of ['', 'hello', '0'.repeat(50), 'z'.repeat(300), 'z'.repeat(5000), null, undefined, 12]) assert.equal(unpack(junk), null);
  for (const junk of ['', null, 'https://example.com/#game=7-abc', '#progress=', '#progress=%%%']) assert.equal(fromProgress(junk), null);
});

test('a link with nothing in it yet is still whole', () => {
  const q = unpack(pack({ book: blank() }));
  assert.ok(q);
  assert.equal(worthKeeping(q.book), false);
  assert.equal(brings(has(device()), q), false);
});

test('devices that send their progress to and fro count every game once', () => {
  const pc = device(), phone = device(), tablet = device();
  play(pc, 5);
  send(pc, phone); assert.equal(phone.book.read().sum.games, 5);
  play(phone, 2); play(pc, 1);
  send(phone, pc); assert.equal(pc.book.read().sum.games, 8);
  send(phone, pc); send(pc, phone); send(pc, phone);
  assert.equal(pc.book.read().sum.games, 8);
  assert.equal(phone.book.read().sum.games, 8);
  play(tablet, 3); send(tablet, phone); play(phone, 1); send(phone, pc); send(pc, tablet);
  for (const d of [pc, tablet]) { assert.equal(d.book.read().sum.games, 12); assert.equal(d.book.read().sum.moves, 36); }
  assert.equal(new Set([pc, phone, tablet].map(d => d.book.read().id)).size, 3);
});

test('a browser that was cleared gets it all back, and goes on from there', () => {
  const was = device(); play(was, 6); was.mark = award('', 9, 4).mark; was.sights = { otter: 2 }; was.book.saw('otter'); was.book.solved(9, 3);
  const link = toProgress(HOME, has(was)), now = device(); play(now, 1);
  assert.equal(brings(has(now), fromProgress(link)), true);
  take(now, fromProgress(link));
  assert.equal(now.book.read().sum.games, 7);
  assert.equal(now.mark, was.mark);
  assert.deepEqual(now.sights, { otter: 2 });
  assert.equal(now.book.read().stages[3].by[9], 1);
  assert.equal(brings(has(now), fromProgress(link)), false);
  take(now, fromProgress(link));
  assert.equal(now.book.read().sum.games, 7);
});

test('the file has the games too, and brings them where a link has been before', () => {
  const a = device(), b = device(); play(a, 4);
  send(a, b); assert.equal(b.book.read().games.length, 0);
  const file = fromFile(toFile(a.book.read(), has(a)));
  assert.equal(brings(has(b), file), true);
  take(b, file);
  assert.deepEqual([b.book.read().games.length, b.book.read().sum.games], [4, 4]);
  assert.equal(brings(has(b), file), false);
});

test('a file from before notebooks had ids does not make other devices count twice', () => {
  const a = device(), b = device(); play(a, 3); play(b, 2); send(b, a);
  const old = blank(); old.since = T - DAY; old.sum = { games: 9, won: 0, lost: 9, moves: 27, ms: 0, solved: 0 };
  take(a, { book: old, mark: '', sights: {} });
  assert.equal(a.book.read().sum.games, 9);              // the fuller of the two: no telling which of the others are in it
  const before = a.book.read().sum.games;
  play(b, 1); send(b, a);
  assert.equal(a.book.read().sum.games, before + 1);
  assert.equal(together(a.book.read(), a.book.read()).sum.games, before + 1);
});
