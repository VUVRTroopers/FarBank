import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeMoves, decodeMoves, buildGame, readMatch, readSettings, lookOn, reconcile, takebackLength, seatOf, hostSeat, makeCode, makeId, isCode, isId, moverAt, cleanName } from '../js/netplay.js';
import { HexGame, WOOD, STONE, parseCell } from '../js/hex.js';

const S = { n: 7, swap: true, clock: 0, hs: WOOD };
const enc = (n, list) => {
  const g = new HexGame({ n, swap: true });
  for (const t of list) (t === 'swap' ? g.swap() : g.play(parseCell(n, t)));
  return encodeMoves(g.moves);
};
const base = (over = {}) => ({ c: 'K7QX', r: 'h', o: 'abcdef123456', n: 7, sw: 1, ck: 0, hs: WOOD, g: 0, e: 0, mv: '', ...over });

test('moves round-trip through the shared string, swap included', () => {
  const g = new HexGame({ n: 13, swap: true });
  g.play(parseCell(13, 'b1')); g.swap(); g.play(0); g.play(168);
  const s = encodeMoves(g.moves);
  assert.equal(s, '01zz004o');
  assert.deepEqual(decodeMoves(s, 13), [1, 'swap', 0, 168]);
  const back = buildGame({ n: 13, swap: true }, s);
  assert.ok(back);
  assert.deepEqual(Array.from(back.cells), Array.from(g.cells));
});

test('malformed or illegal move strings are refused', () => {
  assert.equal(decodeMoves('0', 7), null);            // odd length
  assert.equal(decodeMoves('0A', 7), null);           // upper case
  assert.equal(decodeMoves('1d', 7), null);           // 49 is off a 7×7 board
  assert.equal(decodeMoves(42, 7), null);
  assert.equal(buildGame(S, '0000'), null);           // the same cell twice
  assert.equal(buildGame(S, '00zzzz'), null);         // a second swap
  assert.equal(buildGame({ ...S, swap: false }, '00zz'), null);   // no swap rule
  assert.equal(buildGame(S, 'zz'), null);             // nothing to swap
  assert.ok(buildGame(S, '00zz01'));
});

test('nothing may follow a winning move', () => {
  // the Woodsman runs row 1 (a1..g1 are cells 0..6) while the Mason plays row 3
  const wood = ['a1', 'b1', 'c1', 'd1', 'e1', 'f1', 'g1'], stone = ['a3', 'b3', 'c3', 'd3', 'e3', 'f3'];
  const list = [];
  for (let k = 0; k < 7; k++) { list.push(wood[k]); if (stone[k]) list.push(stone[k]); }
  const s = enc(7, list);
  const g = buildGame({ ...S, swap: false }, s);
  assert.ok(g && g.over && g.winner === WOOD);
  assert.equal(buildGame({ ...S, swap: false }, s + '1c'), null);
});

test('another player\'s copy is checked field by field', () => {
  assert.ok(readMatch(base()));
  assert.equal(readMatch(base({ c: 'kq7x' })), null);
  assert.equal(readMatch(base({ c: 'AEIO' })), null);
  assert.equal(readMatch(base({ r: 'x' })), null);
  assert.equal(readMatch(base({ n: 8 })), null);
  assert.equal(readMatch(base({ ck: 3 })), null);
  assert.equal(readMatch(base({ hs: 3 })), null);
  assert.equal(readMatch(base({ g: -1 })), null);
  assert.equal(readMatch(base({ mv: '<b>' })), null);
  assert.equal(readMatch(base({ mv: 'zz' })) !== null, true);   // a well-formed string: legality is checked when it is used
  assert.equal(readMatch([1, 2]), null);
  assert.equal(readMatch(null), null);
  const m = readMatch(base({ o: 'NOT AN ID', rq: [0, 0, '4'], tf: [0, 5], tm: [1, 2, 3], rs: 0 }));
  assert.equal(m.o, '');
  assert.equal(m.rq, null);
  assert.equal(m.tf, null);
  assert.deepEqual(m.tm, [1, 2, 3]);
  assert.equal(m.rs, 0);
  assert.deepEqual(readSettings(base()), { n: 7, swap: true, clock: 0, hs: WOOD });
});

test('sides swap with each game of the match', () => {
  assert.equal(hostSeat(WOOD, 0), WOOD);
  assert.equal(hostSeat(WOOD, 1), STONE);
  assert.equal(seatOf('g', WOOD, 0), STONE);
  assert.equal(seatOf('g', WOOD, 1), WOOD);
  assert.equal(seatOf('h', STONE, 2), STONE);
  assert.equal(moverAt(0), WOOD);
  assert.equal(moverAt(1), STONE);
});

test('reconcile: the other player\'s new move is taken, a stale copy is not', () => {
  const a = enc(7, ['d4']), b = enc(7, ['d4', 'c5']);
  const r = reconcile({ settings: S, mine: { e: 0, mv: a }, theirs: { e: 0, mv: b }, iAmHost: true });
  assert.equal(r.take, true);
  assert.equal(r.mv, b);
  assert.equal(r.game.moves.length, 2);
  assert.equal(reconcile({ settings: S, mine: { e: 0, mv: b }, theirs: { e: 0, mv: a }, iAmHost: true }).take, false);
  assert.equal(reconcile({ settings: S, mine: { e: 0, mv: b }, theirs: { e: 0, mv: b }, iAmHost: false }).take, false);
});

test('reconcile: an illegal list is never taken', () => {
  const r = reconcile({ settings: S, mine: { e: 0, mv: '00' }, theirs: { e: 0, mv: '0000' }, iAmHost: false });
  assert.equal(r.take, false);
  assert.equal(r.bad, true);
});

test('reconcile: a takeback (higher epoch) wins even though it is shorter', () => {
  const long = enc(7, ['d4', 'c5', 'e3']), short = enc(7, ['d4']);
  const r = reconcile({ settings: S, mine: { e: 0, mv: long }, theirs: { e: 1, mv: short }, iAmHost: true });
  assert.equal(r.take, true);
  assert.equal(r.e, 1);
  assert.equal(r.mv, short);
  // and the old copy, still at epoch 0, does not bring the taken-back move back
  assert.equal(reconcile({ settings: S, mine: { e: 1, mv: short }, theirs: { e: 0, mv: long }, iAmHost: false }).take, false);
});

test('reconcile: two lists that disagree are settled by the host', () => {
  const h = enc(7, ['d4', 'c5']), gst = enc(7, ['d4', 'e5']);
  assert.equal(reconcile({ settings: S, mine: { e: 0, mv: h }, theirs: { e: 0, mv: gst }, iAmHost: true }).take, false);
  const r = reconcile({ settings: S, mine: { e: 0, mv: gst }, theirs: { e: 0, mv: h }, iAmHost: false });
  assert.equal(r.take, true);
  assert.equal(r.mv, h);
});

test('takebacks cut back to before the asker\'s last move', () => {
  const s = enc(7, ['d4', 'c5', 'e3']);          // Woodsman, Mason, Woodsman
  assert.equal(takebackLength(s, WOOD), 4);       // the Woodsman takes back e3
  assert.equal(takebackLength(s, STONE), 2);      // the Mason takes back c5 and the Woodsman's reply
  assert.equal(takebackLength(enc(7, ['d4']), STONE), null);
  assert.equal(takebackLength('', WOOD), null);
});

test('codes and ids have their own shapes', () => {
  let r = 0;
  const rand = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  for (let k = 0; k < 200; k++) { assert.ok(isCode(makeCode(rand))); assert.ok(isId(makeId(rand))); }
  assert.equal(isCode('K7Q'), false);
  assert.equal(isId('ab'), false);
});

test('chosen names are tidied before anyone sees them', () => {
  assert.equal(cleanName('  Dana \u200b the\tBold  '), 'Dana the Bold');
  assert.equal(cleanName('a\u202eb\u0007c'), 'abc');            // no direction marks or control characters
  assert.equal(cleanName('x'.repeat(40)).length, 20);
  assert.equal(cleanName('nineteen characters a'), 'nineteen characters');   // no trailing space after the cut
  assert.equal(cleanName(null), '');
  assert.equal(cleanName(42), '42');
});

// ---- looking on --------------------------------------------------------------------------------

const copyOf = (r, mv, extra = {}) => readMatch({ c: 'BCDF', r, o: r === 'h' ? 'guest00' : 'host000', n: 7, sw: 1, ck: 5, hs: STONE, g: 0, e: 0, mv, ...extra });

test('looking on: the longer copy of the same game is the one shown', () => {
  const s = lookOn(copyOf('h', '000102'), copyOf('g', '00010203'));
  assert.equal(s.mv, '00010203'); assert.equal(s.game.moves.length, 4); assert.equal(s.hostSeat, STONE); assert.equal(s.game.over, false);
  assert.equal(lookOn(copyOf('h', '00010203'), copyOf('g', '000102')).mv, '00010203');
  assert.equal(lookOn(copyOf('h', '0001'), null).mv, '0001');
  assert.equal(lookOn(null, copyOf('g', '0001')).mv, '0001');
  assert.equal(lookOn(null, null), null);
});

test('looking on: a takeback, a new game and copies that disagree', () => {
  assert.equal(lookOn(copyOf('h', '000102'), copyOf('g', '00', { e: 1 })).mv, '00');
  const next = lookOn(copyOf('h', '00010203', { rs: 0 }), copyOf('g', '05', { g: 1 }));
  assert.equal(next.g, 1); assert.equal(next.mv, '05'); assert.equal(next.hostSeat, WOOD); assert.equal(next.game.over, false);
  assert.equal(lookOn(copyOf('h', '0001'), copyOf('g', '0002')).mv, '0001');          // the host's word stands
  assert.equal(lookOn(copyOf('h', '0000'), copyOf('g', '')), null);                     // no legal game to show
});

test('looking on: how a game ends, and each player\'s own clock', () => {
  const end = (h, g) => { const s = lookOn(copyOf('h', '0001', h), copyOf('g', '0001', g)); return [s.game.winner, s.game.reason]; };
  assert.deepEqual(end({ rs: 0 }, {}), [WOOD, 'resign']);        // the host is the Mason here
  assert.deepEqual(end({}, { rs: 0 }), [STONE, 'resign']);
  assert.deepEqual(end({}, { tf: [0, WOOD] }), [STONE, 'time']);
  assert.deepEqual(end({ cl: 0 }, {}), [STONE, 'left']);
  assert.deepEqual(end({ rs: 3 }, { cl: 2 }), [0, null]);         // about some other game of the match
  assert.deepEqual(lookOn(copyOf('h', '0001', { tm: [100000, 200000, 2] }), copyOf('g', '0001', { tm: [90000, 210000, 2] })).clocks, { [WOOD]: 90000, [STONE]: 200000 });
  assert.deepEqual(lookOn(copyOf('h', '0001'), null).clocks, { [WOOD]: null, [STONE]: null });
});
