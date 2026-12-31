// The match by invitation, and the wave, between pages in a stand-in for the shared room.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { Online } from '../js/online.js';
import { readInvite, toInvite, makeKey, isKey, codeOf, sealOf, sha256, joinPage } from '../js/invite.js';
import { WOOD, STONE, HexGame } from '../js/hex.js';

// Each page has a browser's storage of its own (or shares one, for two tabs of the same browser).
class Store { constructor() { this.m = new Map(); } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } removeItem(k) { this.m.delete(k); } }
const at = page => { globalThis.localStorage = page.local; globalThis.sessionStorage = page.session; };

class Room {
  constructor() { this.pages = []; this.tick = 1; }
  open(by, { local = new Store(), session = new Store(), name = by } = {}) {
    const page = { by, name, local, session, up: true, said: [] };
    at(page);
    const o = page.o = new Online();
    o.t0 = ++this.tick;
    page.presence = {};
    page.room = {
      service: 'firebase', connected: () => page.up, onConnection() {}, nameOf: id => (this.pages.find(p => p.by === id) || {}).name || '', setName: n => { page.name = n; },
      onPeers: fn => { page.tell = fn; },
      presence: patch => { for (const [k, v] of Object.entries(patch)) if (v === null) delete page.presence[k]; else page.presence[k] = JSON.parse(JSON.stringify(v)); this.dirty = true; return Promise.resolve(); },
    };
    o.on((type, d) => { if (type !== 'lobby') page.said.push([type, d]); });
    this.pages.push(page);
    page.start = o.restore();
    o.attach('firebase', page.room, null, by);
    clearInterval(o.timer);
    this.settle();
    return page;
  }
  drop(page) { page.up = false; this.dirty = true; this.settle(); }
  back(page) { page.up = true; this.dirty = true; this.settle(); }
  close(page) { this.pages = this.pages.filter(p => p !== page); this.dirty = true; this.settle(); }
  // everyone hears of everyone until nothing more changes
  settle() {
    for (let k = 0; k < 40 && (this.dirty || k === 0); k++) {
      this.dirty = false;
      for (const to of this.pages.slice()) {
        if (!to.up) continue;
        at(to);
        to.tell({ peers: this.pages.filter(p => p.up).map(p => ({ peer: p.by, by: p.by, isMe: p.by === to.by, sameTab: p === to, kind: 'viewer', presence: JSON.parse(JSON.stringify(p.presence)) })) });
      }
    }
    assert.ok(!this.dirty, 'the pages never came to rest');
  }
  do(page, fn) { at(page); const r = fn(page.o); this.dirty = true; this.settle(); return r; }
}
const HOW = { n: 9, swap: true, clock: 10, side: 'wood' };
const sees = (page, inv) => { at(page); return page.o.standing(inv); };
const heard = (page, type) => page.said.filter(([t]) => t === type).length;

test('an invitation goes into a link and comes out again', () => {
  const key = makeKey();
  assert.ok(isKey(key));
  for (const inv of [{ n: 9, hs: WOOD, clock: 10, swap: true, name: 'Dr. O_Neil *!~ é' }, { n: 13, hs: STONE, clock: 0, swap: false, name: '' }, { n: 7, hs: 0, clock: 20, swap: true, name: 'Bob' }]) {
    const link = toInvite('https://example.org/FarBank/index.html?sw#x', { ...inv, key });
    assert.ok(link.startsWith(`https://example.org/FarBank/${joinPage(inv.n, inv.hs)}#${key}`), link);
    assert.ok(!/[\s*~_]/.test(link), 'nothing a messaging app would take for markup');
    assert.ok(!/[.!)]$/.test(link));
    assert.deepEqual(readInvite(link), { ...inv, key });
    assert.deepEqual(readInvite(`Come and play: ${link} (tonight?)`), { ...inv, key });
    // as the page for the preview hands it on
    const [page, rest] = link.split('/join/')[1].split('/#');
    assert.deepEqual(readInvite(`https://example.org/FarBank/#join=${page}.${rest}`), { ...inv, key });
  }
  assert.equal(joinPage(9, WOOD), 'join/9x9-mason/');       // named for the seat that is offered
  for (const bad of ['', null, 'https://example.org/FarBank/', `#join=8x8.${key}.0n`, `#join=9x7.${key}.0n`, `#join=9x9-king.${key}.0n`, `#join=9x9.${key}.7n`, '#join=9x9.SHORT.0n', `#join=9x9.${key}`]) assert.equal(readInvite(bad), null, String(bad));
  assert.equal(readInvite(`#join=9x9.${key}.0n.%E0%A4%A`).name, '');      // a name cut in half
});

test('the seal needs the key, and is another for each player and seat', () => {
  for (const s of ['', 'abc', 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(64), 'é'.repeat(200)]) assert.equal(sha256(s), createHash('sha256').update(s).digest('hex'));
  const key = makeKey(), all = new Set([sealOf(key, 'h', 'a'), sealOf(key, 'g', 'a'), sealOf(key, 'h', 'b'), sealOf(makeKey(), 'h', 'a')]);
  assert.equal(all.size, 4);
  assert.match(codeOf(key), /^[BCDFGHJKLMNPQRSTVWXZ2-9]{4}$/);
});

test('a friend with the link sits down, and nobody else sees or hears of it', () => {
  const R = new Room(), alice = R.open('alice'), bob = R.open('bob'), cara = R.open('cara');
  const inv = R.do(alice, o => o.invite(HOW));
  assert.equal(inv.name, '');
  at(cara); assert.deepEqual(cara.o.lobby, []);
  assert.equal(alice.presence.m, undefined);              // a page from before there were invitations finds nothing at all
  assert.ok(!JSON.stringify(alice.presence).includes(inv.key), 'the key itself is never shown');
  assert.equal(sees(bob, inv).state, 'open');
  assert.equal(sees(alice, inv).state, 'mine');
  R.do(bob, o => o.accept(inv));
  at(alice); assert.equal(alice.o.phase, 'playing'); assert.equal(alice.o.seat, WOOD); assert.equal(alice.o.oppName, 'bob');
  at(bob); assert.equal(bob.o.phase, 'playing'); assert.equal(bob.o.seat, STONE); assert.deepEqual(bob.o.settings, { n: 9, swap: true, clock: 10, hs: WOOD });
  assert.equal(heard(alice, 'joined'), 1); assert.equal(heard(bob, 'joined'), 1);
  at(cara); assert.deepEqual(cara.o.tables, []);          // not to be looked on at from the lobby either
  // the moves go back and forth as ever
  R.do(alice, o => { const g = o.game; g.play(40); o.moved(g, null); });
  at(bob); assert.equal(bob.o.game.moves.length, 1);
});

test('without the key there is no sitting down, whatever a page claims', () => {
  const R = new Room(), alice = R.open('alice'), eve = R.open('eve');
  const inv = R.do(alice, o => o.invite(HOW)), q = alice.presence.q;
  // she copies everything in plain sight, and even borrows the host's own seal
  eve.presence = { fb: 1, cid: 'eve123456', t0: 1, q: { ...q, r: 'g', o: alice.o.cid } };
  R.dirty = true; R.settle();
  assert.equal(alice.o.phase, 'waiting');
  // nor can she pass for the host
  R.close(alice);
  const bob = R.open('bob');
  eve.presence.q = { ...q };
  R.dirty = true; R.settle();
  assert.equal(sees(bob, inv).state, 'away');
});

test('the host can be away when the friend sits down: it begins when they are back', () => {
  const R = new Room(), alice = R.open('alice'), bob = R.open('bob');
  const inv = { ...R.do(alice, o => o.invite({ ...HOW, side: 'random' })), name: 'Alice' };
  assert.equal(inv.hs, 0);
  R.drop(alice);
  assert.equal(sees(bob, inv).state, 'away');
  R.do(bob, o => o.accept(inv));
  assert.equal(bob.o.phase, 'calling'); assert.equal(bob.o.oppName, 'Alice');
  R.back(alice);
  assert.equal(alice.o.phase, 'playing'); assert.equal(bob.o.phase, 'playing');
  assert.equal(alice.o.seat, 3 - bob.o.seat);
});

test('a host whose page was closed finds the invitation still out', () => {
  const R = new Room(), alice = R.open('alice');
  const inv = R.do(alice, o => o.invite(HOW));
  // a second tab leaves the first one's invitation alone…
  const tab = R.open('alice', { local: alice.local });
  assert.equal(tab.start, null); assert.equal(tab.o.phase, 'none');
  R.close(tab); R.close(alice);
  // …but once that is closed, the next to open takes it up
  const again = R.open('alice', { local: alice.local });
  assert.ok(again.o.outstanding);
  const bob = R.open('bob');
  R.do(bob, o => o.accept(inv));
  assert.equal(again.o.phase, 'playing');
  // the same tab, reloaded, goes straight back to it
  R.close(bob);
  const cara = R.open('cara'), mine = R.do(cara, o => o.invite(HOW));
  R.close(cara);
  const back = R.open('cara', { local: cara.local, session: cara.session });
  assert.equal(back.start, 'resume'); assert.equal(back.o.invitation.key, mine.key);
});

test('a second friend with the same link is told, and can look on', () => {
  const R = new Room(), alice = R.open('alice'), bob = R.open('bob'), cara = R.open('cara');
  const inv = R.do(alice, o => o.invite(HOW));
  R.do(bob, o => o.accept(inv));
  const s = sees(cara, inv);
  assert.equal(s.state, 'taken');
  assert.ok(R.do(cara, o => o.watch(s.table)));
  R.do(alice, o => { const g = o.game; g.play(3); o.moved(g, null); });
  assert.equal(cara.o.look.now.game.moves.length, 1);
  // one who was waiting for the host hears it once the host is back with someone else
  const dan = R.open('dan');
  R.drop(alice);
  R.do(dan, o => o.accept(inv));
  assert.equal(dan.o.phase, 'calling');
  R.back(alice);
  assert.equal(dan.o.phase, 'none');
  assert.equal(dan.said.find(([t]) => t === 'failed')[1].reason, 'seat-taken');
});

test('a host in the middle of something else is told, and the friend waits', () => {
  const R = new Room(), alice = R.open('alice'), bob = R.open('bob');
  const inv = R.do(alice, o => o.invite(HOW));
  let busy = true;
  alice.o.busy = () => busy;
  R.do(bob, o => o.accept(inv));
  assert.equal(alice.o.phase, 'waiting'); assert.equal(bob.o.phase, 'joining');
  assert.equal(heard(alice, 'caller'), 1); assert.equal(alice.o.caller.by, 'bob'); assert.equal(bob.o.hostBusy, true);
  // the friend goes, and comes back
  R.drop(bob);
  assert.equal(alice.o.caller, null); assert.equal(alice.said.filter(([t]) => t === 'caller').at(-1)[1].here, false);
  R.back(bob);
  assert.equal(alice.o.caller.by, 'bob');
  busy = false;
  R.do(alice, o => o.evaluate());
  assert.equal(alice.o.phase, 'playing'); assert.equal(bob.o.phase, 'playing'); assert.equal(bob.o.hostBusy, false);
});

test('a friend who opens the link again goes back to the game', () => {
  const R = new Room(), alice = R.open('alice'), bob = R.open('bob');
  const inv = R.do(alice, o => o.invite(HOW));
  R.do(bob, o => o.accept(inv));
  R.do(alice, o => { const g = o.game; g.play(3); o.moved(g, null); });
  R.close(bob);
  const again = R.open('bob', { local: bob.local }), s = sees(again, inv);
  assert.equal(s.state, 'saved');
  R.do(again, o => o.adopt(s.rec));
  assert.equal(again.o.phase, 'playing'); assert.equal(again.o.game.moves.length, 1); assert.equal(again.o.seat, STONE);
});

test('withdrawn, the invitation is gone', () => {
  const R = new Room(), alice = R.open('alice'), bob = R.open('bob');
  const inv = R.do(alice, o => o.invite(HOW));
  R.do(alice, o => o.leave());
  assert.equal(sees(bob, inv).state, 'away');
  R.close(alice);
  const again = R.open('alice', { local: alice.local });
  assert.equal(again.o.phase, 'none');
});

test('a wave reaches the other player once, and not one from before', () => {
  const R = new Room(), alice = R.open('alice'), bob = R.open('bob');
  assert.equal(R.do(alice, o => o.wave()), 0);              // nobody there
  const inv = R.do(alice, o => o.invite(HOW));
  R.do(bob, o => o.accept(inv));
  assert.equal(R.do(alice, o => o.wave()), 1);
  assert.equal(heard(bob, 'wave'), 1); assert.equal(heard(alice, 'wave'), 0);
  R.settle(); assert.equal(heard(bob, 'wave'), 1);
  // a page opened again isn't greeted by old waves
  R.close(bob);
  const again = R.open('bob', { local: bob.local, session: bob.session });
  assert.equal(again.start, 'resume'); assert.equal(heard(again, 'wave'), 0);
  R.do(alice, o => o.wave());
  assert.equal(heard(again, 'wave'), 1);
});

test('open games are as they were', () => {
  const R = new Room(), alice = R.open('alice'), bob = R.open('bob');
  R.do(alice, o => o.host(HOW));
  at(bob); assert.equal(bob.o.lobby.length, 1);
  R.do(bob, o => o.join(o.lobby[0]));
  assert.equal(alice.o.phase, 'playing'); assert.equal(bob.o.phase, 'playing'); assert.equal(alice.o.invited, false);
  assert.ok(alice.presence.m && !alice.presence.q);
  assert.ok(new HexGame({ n: 9, swap: true }));
});
