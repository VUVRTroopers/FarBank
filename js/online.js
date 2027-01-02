// FarBank online: the lobby and the match, carried by the page's shared presence (the `room`
// capability of the Claude page FarBank runs in, or the same thing over Firebase elsewhere: see
// firebase-room.js). Every open copy of the page is in one room; each
// publishes a small object that the others read:
//
//   { fb: 1, cid, t0, m, mk } cid: this tab's player id (kept across reloads), t0: when the page loaded,
//                            m: the match this tab is in, if any (see netplay.js for its fields),
//                            cl: the player's mark, if they have one (see marks.js), for show only; and cr,
//                            the same for a page from when there were four levels
//                            q: a match by invitation, in place of m
//
// A host waiting for an opponent is simply a published match with no opponent yet, so the lobby is
// the list of such matches, and it is always current: presence clears when a page closes. A guest
// joins by publishing a match that names the host; the host names the guest back. From then on each
// side publishes its whole copy of the game, and reconciling the two copies (netplay.js) is all the
// syncing there is; a reload, a dropped connection or a new version of the page just means reading
// the other copy again. Anyone else in the room can look on in the same way, by reading both copies:
// the players are not told, and nothing is published about it.
//
// A match by invitation (invite.js) goes the same way, but under `q`, where the lobby doesn't look and a page
// from before there were invitations knows of nothing. Each side shows a seal only a holder of the link's key
// can make, and neither takes notice of anyone without one. Since presence goes when a page does, all that a
// friend needs to know is in the link itself: they can sit down while the host is away, and the match begins
// when both are here. The host's invitation stands until it is withdrawn, whatever else they do meanwhile.

import { rude } from './manners.js';
import { PROTOCOL, makeCode, makeId, isId, readMatch, readSettings, reconcile, takebackLength, seatOf, buildGame, encodeMoves, lookOn, cleanName } from './netplay.js';
import { WOOD, STONE, other } from './hex.js';
import { readMark, markOf, toFour } from './marks.js';
import { makeKey, isKey, codeOf, sealOf } from './invite.js';

const STORE = 'farbank.online.v1';
const SPENT_KEY = 'farbank.online.spent';
const TAB_KEY = 'farbank.online.tab';
const NAME_KEY = 'farbank.online.name';
const HIDE_KEY = 'farbank.online.names';      // which other players' names this one chose to hide, or to see after all
const BLIP = 2500;          // ms: a player missing for less than this is the platform reconnecting, not away
const JOIN_WAIT = 9000;     // ms: how long a guest waits for the host to answer
const KEEP_DAYS = 3;        // saved matches older than this are dropped…
const KEEP_INVITE = 14;     // …and invitations nobody has answered

// The match a page shows: an open one, or one by invitation.
const matchOf = p => readMatch(p.presence.m) || readMatch(p.presence.q);

const store = {
  get(k, session = false) { try { const s = session ? sessionStorage : localStorage; const v = s.getItem(k); return v ? JSON.parse(v) : null; } catch { return null; } },
  set(k, v, session = false) { try { (session ? sessionStorage : localStorage).setItem(k, JSON.stringify(v)); } catch { /* private mode: play on */ } },
};

// The matches this browser was in: the latest few, and whether one is recent enough to go back to.
const saved = () => { const s = store.get(STORE); return s && Array.isArray(s.list) ? s.list.filter(r => r && r.cid) : []; };
const fresh = r => !!r && isId(r.cid) && !!readMatch(r.m) && !!r.local && ['waiting', 'joining', 'playing', 'calling'].includes(r.local.phase)
  && Date.now() - (r.at || 0) < (r.local.key && r.local.phase === 'waiting' ? KEEP_INVITE : KEEP_DAYS) * 864e5;

// The keys of invitations that are over, as far as this browser knows: the latest few.
const spent = () => { const l = store.get(SPENT_KEY); return Array.isArray(l) ? l.filter(isKey) : []; };

export class Online {
  constructor() {
    this.status = 'idle';     // idle | connecting | ready | unavailable
    this.service = null;      // what carries the game: 'claude' | 'firebase' | null
    this.why = null;          // why it is unavailable: 'none' | 'unreachable'
    this.retryAt = 0;
    this.connected = false;   // the room connection, with brief blips smoothed over
    this.room = null;
    this.user = null;
    this.t0 = Date.now();
    const tab = store.get(TAB_KEY, true);
    this.cid = tab && isId(tab.cid) ? tab.cid : makeId();
    store.set(TAB_KEY, { cid: this.cid }, true);
    this.m = null;            // the match as this tab publishes it
    this.local = null;        // what only this tab needs: { phase, oppBy, since }
    this.peers = [];          // other FarBank pages in the room
    this.here = 0;            // other people's pages open now
    this.opp = null;          // the opponent's page and match, while present
    this.oppGoneAt = 0;
    this.away = false;
    this.seen = new Set();    // one-off notices already given
    this.names = new Map();   // platform id → display name
    this.listeners = new Set();
    this.lastPub = '';
    this.downAt = 0;
    this.mark = '';           // this player's mark, published for others to see
    this.look = null;         // someone else's match this tab is looking on at (see lookOn)
    this.by = '';             // this player's id, as the others see it
    this.busy = () => false;  // is the player in the middle of something else? A friend who comes is kept waiting (`caller`)
    this.caller = null;
  }

  setMark(mark) { this.mark = readMark(mark); this.publish(); }
  // The opponent's mark: as their page shows it now, or as last seen while they are away.
  get oppMark() { return this.local ? readMark(this.local.oppMark) : ''; }

  // The name this player goes by where players choose their own (Firebase); kept in this browser.
  get myName() { return typeof store.get(NAME_KEY) === 'string' ? store.get(NAME_KEY) : ''; }
  setMyName(n) {
    store.set(NAME_KEY, n);
    if (this.room && typeof this.room.setName === 'function') this.room.setName(n);
  }
  get choosesNames() { return this.service === 'firebase'; }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(type, detail = {}) { for (const fn of this.listeners) { try { fn(type, detail); } catch (err) { console.error(err); } } }

  // ---- connecting ------------------------------------------------------------------------------

  // Inside Claude the page's own room carries the game; anywhere else, the Firebase project named in
  // firebase-config.js, if there is one. `service` says which ('claude' | 'firebase' | null), and
  // `why` why online play is unavailable ('none': no service here; 'unreachable': it failed).
  async connect() {
    if (this.status === 'unavailable' && this.retryAt && Date.now() >= this.retryAt) this.status = 'idle';
    if (this.status !== 'idle') return;
    const use = typeof window !== 'undefined' && window.claude && typeof window.claude.use === 'function' ? window.claude.use.bind(window.claude) : null;
    this.setStatus('connecting');
    let room = null, user = null;
    if (use) {
      this.service = 'claude';
      try { [room, user] = await Promise.all([use('room'), use('user').catch(() => null)]); } catch { room = null; }
      if (!room) { this.why = 'none'; this.setStatus('unavailable'); return; }
    } else {
      let config = null;
      try { config = (await import('./firebase-config.js')).default; } catch { config = null; }
      if (!config || !config.databaseURL) { this.service = null; this.why = 'none'; this.setStatus('unavailable'); return; }
      this.service = 'firebase';
      try {
        const { firebaseRoom } = await import('./firebase-room.js');
        ({ room, user } = await Promise.race([
          firebaseRoom(config, { name: this.myName }),
          new Promise((_, no) => setTimeout(() => no(new Error('timed out')), 15000)),
        ]));
      } catch (err) {
        // try again by itself, less and less often, for as long as the page is open
        console.warn('FarBank: online play could not start:', err && (err.code || err.message || err));
        const wait = Math.min(60000, 5000 * 2 ** (this.tries = (this.tries || 0) + 1) / 2);
        this.why = 'unreachable'; this.retryAt = Date.now() + wait;
        clearTimeout(this.retryTimer);
        this.retryTimer = setTimeout(() => this.connect(), wait);
        this.setStatus('unavailable');
        return;
      }
    }
    let by = '';
    if (this.service === 'firebase') { try { by = await user.id(); } catch { by = ''; } }
    this.attach(this.service, room, user, by);
  }

  // The room is open: from here on everything goes through it.
  attach(service, room, user, by = '') {
    this.service = service;
    this.why = null; this.retryAt = 0; this.tries = 0;
    this.room = room;
    this.user = user;
    this.by = by;
    room.onPeers(ch => this.onPeers(ch.peers), err => this.lost(err));
    room.onConnection(c => this.onConnection(c), err => this.lost(err));
    this.connected = room.connected();
    if (this.connected) this.wasConnected = true;
    this.publish(true);
    this.setStatus('ready');
    this.timer = setInterval(() => this.tick(), 1000);
  }

  // Try again now (after a failure).
  retry() {
    if (this.status !== 'unavailable' || this.why !== 'unreachable') return;
    clearTimeout(this.retryTimer);
    this.retryAt = Date.now();
    this.connect();
  }

  setStatus(s) { if (this.status !== s) { this.status = s; this.emit('status'); } }

  lost(err) {
    if (err) console.warn('FarBank: the online room failed:', err.code || err.message || err);
    this.connected = false;
    this.why = 'unreachable';
    this.setStatus('unavailable');
    this.emit('connection');
  }

  onConnection(c) {
    if (c) {
      this.downAt = 0;
      this.wasConnected = true;
      if (!this.connected) { this.connected = true; this.emit('connection'); }
      this.publish(true);
    } else if (!this.downAt) this.downAt = Date.now();
  }

  // Once a second: brief connection blips pass unnoticed; longer ones, and players gone missing, show.
  tick() {
    const now = Date.now();
    if (this.downAt && this.connected && now - this.downAt > BLIP) { this.connected = false; this.emit('connection'); }
    this.evaluate();
    this.follow();
  }

  get usable() { return this.status === 'ready'; }

  publish(force = false) {
    if (!this.room) return;
    const p = { fb: PROTOCOL, cid: this.cid, t0: this.t0, m: this.m && !this.invited ? { ...this.m } : null, q: null };
    if (this.invited && this.phase !== 'calling') {
      p.q = { ...this.m, sl: this.seal };
      if (this.caller) p.q.bz = 1;
    }
    if (this.mark) { p.cl = this.mark; p.cr = toFour(this.mark); }
    const key = JSON.stringify(p);
    if (!force && key === this.lastPub) return;
    this.lastPub = key;
    this.room.presence(p).catch(() => {});
  }

  // ---- who is here -----------------------------------------------------------------------------

  onPeers(peers) {
    this.here = peers.filter(p => !p.isMe && p.kind === 'viewer').length;
    this.peers = peers.filter(p => !p.sameTab && p.presence && p.presence.fb === PROTOCOL && isId(p.presence.cid));
    // the first list of who is about: is the page that sent this browser's invitation still among them?
    if (!this.heard) { this.heard = true; this.pickUp(); }
    this.evaluate();
    this.follow();
    this.emit('lobby');
  }

  // Open games: hosts waiting for an opponent (never this tab's own).
  get lobby() {
    const out = [];
    for (const p of this.peers) {
      const m = readMatch(p.presence.m);
      if (!m || m.r !== 'h' || m.o || m.g !== 0 || m.mv !== '' || p.presence.cid === this.cid) continue;
      out.push({ code: m.c, cid: p.presence.cid, by: p.by, mine: p.isMe, settings: readSettings(m), since: Number(p.presence.t0) || 0, mark: markOf(p.presence) });
    }
    return out.sort((a, b) => a.since - b.since);
  }

  // Games being played now by other people, for anyone to look on at: both players here, not over yet.
  get tables() {
    const at = new Map(), out = [];
    for (const p of this.peers) {
      const m = readMatch(p.presence.m), cid = p.presence.cid, had = at.get(cid);
      if (m && m.o && cid !== this.cid && !(had && (Number(had.p.presence.t0) || 0) > (Number(p.presence.t0) || 0))) at.set(cid, { p, m });
    }
    for (const [host, { p, m }] of at) {
      const o = m.r === 'h' && at.get(m.o);
      if (!o || o.m.r !== 'g' || o.m.c !== m.c || o.m.o !== host) continue;
      const t = lookOn(m, o.m);
      if (!t || t.game.over) continue;
      const seats = { [t.hostSeat]: p, [other(t.hostSeat)]: o.p };
      out.push({
        code: m.c, host, guest: m.o, hostBy: p.by, guestBy: o.p.by, settings: t.settings, moves: t.game.moves.length,
        by: { [WOOD]: seats[WOOD].by, [STONE]: seats[STONE].by }, marks: { [WOOD]: markOf(seats[WOOD].presence), [STONE]: markOf(seats[STONE].presence) },
      });
    }
    return out.sort((a, b) => (a.code < b.code ? -1 : 1));       // an order that stays put as they play
  }

  // ---- looking on ------------------------------------------------------------------------------

  // Follow someone else's match (an entry of `tables`). `look.now` is then where it stands (netplay.js,
  // lookOn), with who sits where, and 'look' is emitted whenever it changes.
  watch(entry) {
    const seen = () => ({ peer: null, m: null, at: Date.now(), left: -1 });
    this.look = { code: entry.code, host: { cid: entry.host, by: entry.hostBy, r: 'h', ...seen() }, guest: { cid: entry.guest, by: entry.guestBy, r: 'g', ...seen() }, now: null, key: '' };
    this.follow();
    return !!this.look.now;
  }

  unwatch() { this.look = null; }

  // Clocks run on while both players are here.
  get lookLive() { const s = this.look && this.look.now; return !!s && this.connected && !s.game.over && !s.away[WOOD] && !s.away[STONE]; }

  follow() {
    const L = this.look;
    if (!L) return;
    const now = Date.now();
    for (const who of [L.host, L.guest]) {
      const peer = this.newest(who.cid, who.by);
      if (!peer) continue;                                // gone for the moment: what they last showed stands
      who.peer = peer; who.at = now;
      const m = matchOf(peer);
      if (m && m.c === L.code && m.r === who.r) { who.m = m; who.left = -1; }
      else if (who.m && who.left < 0) who.left = who.m.g;  // still here, but no longer in this match: they left it
    }
    const s = lookOn(L.host.m, L.guest.m);
    if (!s) return;
    const seats = { [s.hostSeat]: L.host, [other(s.hostSeat)]: L.guest };
    const waved = [];
    s.by = {}; s.marks = {}; s.away = {};
    for (const p of [WOOD, STONE]) {
      const who = seats[p];
      s.by[p] = who.by; s.marks[p] = markOf(who.peer && who.peer.presence);
      s.away[p] = who.left >= 0 || now - who.at > BLIP;
      const hi = who.m ? who.m.hi : 0;
      if (who.hi !== undefined && hi > who.hi && L.now) waved.push(p);
      who.hi = hi;
      if (who.left === s.g && s.game.resign(p)) s.game.reason = 'left';
    }
    L.now = s;
    const key = JSON.stringify([s.g, s.e, s.mv, s.game.winner, s.clocks, s.marks, s.away]);
    if (key !== L.key) { L.key = key; this.emit('look'); }
    for (const p of waved) this.emit('wave', { p });
  }

  // The newest page of the player with this id (a reload leaves the old one behind for a moment).
  newest(cid, by) {
    let best = null;
    for (const p of this.peers) {
      if (p.presence.cid !== cid || (by && p.by && p.by !== by)) continue;
      if (!best || (Number(p.presence.t0) || 0) > (Number(best.presence.t0) || 0)) best = p;
    }
    return best;
  }

  // A display name for a player id. On Claude it comes from the platform, looked up once, never from
  // what another page sends; on Firebase players choose their own, so it is always the latest.
  // '' while unknown, and for one that is hidden.
  nameOf(by) { const name = this.goesBy(by); return name && !this.hides(by, name) ? name : ''; }

  // Is that player's name kept off this screen? 'you' when this player hid it, 'rude' when it looks it
  // (manners.js), otherwise ''. Who you play in private is your own affair, and on Claude names are people's own.
  hides(by, name = this.goesBy(by)) {
    if (!name || !this.canHide(by)) return '';
    const said = (store.get(HIDE_KEY) || {})[by];
    return said === 0 ? 'you' : said !== name && this.choosesNames && rude(name) ? 'rude' : '';
  }
  canHide(by) { return !!by && !(this.local && this.local.key && by === this.local.oppBy); }
  // Kept by player, the latest 200: 0 for one to hide, whatever they call themselves next; or the very name to show.
  setHidden(by, hide) {
    const all = store.get(HIDE_KEY) || {}, name = this.goesBy(by);
    delete all[by];
    if (this.choosesNames && rude(name)) { if (!hide) all[by] = name; } else if (hide) all[by] = 0;
    store.set(HIDE_KEY, Object.fromEntries(Object.entries(all).slice(-200)));
    this.emit('names');
  }
  // The crest a player who is here shows.
  markBy(by) { const p = this.peers.filter(x => x.by === by).sort((a, b) => (Number(b.presence.t0) || 0) - (Number(a.presence.t0) || 0))[0]; return p ? markOf(p.presence) : ''; }
  // Would others be shown another name than this player's own?
  get nameIsHidden() { return this.choosesNames && rude(this.myName); }

  goesBy(by) {
    if (by && this.room && typeof this.room.nameOf === 'function') return this.room.nameOf(by);
    if (!by || !this.user || typeof this.user.profiles !== 'function') return '';
    if (this.names.has(by)) return this.names.get(by);
    this.names.set(by, '');
    this.user.profiles([by]).then(ps => {
      const name = ps && ps[by] && typeof ps[by].name === 'string' ? ps[by].name.trim().slice(0, 40) : '';
      if (name) { this.names.set(by, name); this.emit('names'); }
    }).catch(() => {});
    return '';
  }

  // ---- the match -------------------------------------------------------------------------------

  get phase() { return this.local ? this.local.phase : 'none'; }
  get settings() { return this.m ? readSettings(this.m) : null; }
  get seat() { return this.m ? seatOf(this.m.r, this.m.hs, this.m.g) : 0; }
  get oppSeat() { return other(this.seat); }
  get oppName() { return this.nameOf(this.local && this.local.oppBy) || (this.local && this.local.host) || ''; }
  get game() { return this.m ? buildGame(this.settings, this.m.mv) : null; }
  get oppPresent() { return !!this.opp && !this.away; }
  // Clocks run only while both players are here and connected.
  get live() { return this.phase === 'playing' && this.connected && this.oppPresent; }

  host({ n, swap, clock, side }, key = '') {
    const hs = side === 'random' ? (Math.random() < 0.5 ? WOOD : STONE) : side === 'stone' ? STONE : WOOD;
    this.m = { c: key ? codeOf(key) : makeCode(), r: 'h', o: '', n, sw: swap ? 1 : 0, ck: clock, hs, g: 0, e: 0, mv: '' };
    this.local = { phase: 'waiting', oppBy: null, since: Date.now() };
    if (key) { this.local.key = key; this.local.lots = side === 'random'; }
    this.resetPeerState();
    this.save();
    this.publish();
  }

  join(entry) {
    const s = entry.settings;
    this.m = { c: entry.code, r: 'g', o: entry.cid, n: s.n, sw: s.swap ? 1 : 0, ck: s.clock, hs: s.hs, g: 0, e: 0, mv: '' };
    this.local = { phase: 'joining', oppBy: entry.by || null, oppMark: readMark(entry.mark), since: Date.now() };
    this.resetPeerState();
    this.save();
    this.publish();
    this.evaluate();
  }

  resetPeerState() { this.opp = null; this.oppGoneAt = Date.now(); this.away = false; this.seen.clear(); this.oppHi = null; this.caller = null; }

  // ---- by invitation ---------------------------------------------------------------------------

  get canInvite() { return this.service === 'firebase'; }       // elsewhere a link has nowhere to lead
  get invited() { return !!(this.local && this.local.key); }
  // An invitation of this player's is out, and nobody has sat down yet.
  get outstanding() { return this.invited && this.phase === 'waiting'; }
  get seal() {
    const { key } = this.local, r = this.m.r, k = key + r + this.by;
    if (!this.sealed || this.sealed.k !== k) this.sealed = { k, seal: sealOf(key, r, this.by) };
    return this.sealed.seal;
  }

  // Ask a friend: the match waits as a hosted one does, but only for someone with its key.
  invite({ n, swap, clock, side }) {
    this.host({ n, swap, clock, side }, makeKey());
    return this.invitation;
  }

  // What the link to send says (invite.js).
  get invitation() {
    if (!this.invited) return null;
    const s = this.settings;
    return { n: s.n, swap: s.swap, clock: s.clock, hs: this.local.lots ? 0 : s.hs, key: this.local.key, name: this.m.r === 'h' ? this.myName : this.local.host };
  }

  // How an invitation stands, seen from here:
  //   mine     it was sent from this tab            seated   this tab has taken it up
  //   saved    a game of it this browser was in, to go back to (`rec`; `own` if it is the host's)
  //   spent    played or withdrawn already, in this browser
  // or, by who else is about (lookFor):
  //   open     the host is here and the seat free   taken    someone else has it: a game to look on at (`table`)
  //   away     no sign of the host
  standing({ key }) {
    if (this.local && this.local.key === key) return { state: this.m.r === 'h' ? 'mine' : 'seated', own: false };
    const at = this.lookFor(key), rec = saved().find(r => fresh(r) && r.local.key === key && r.cid !== this.cid);
    if (rec) return { ...at, state: 'saved', own: rec.m.r === 'h', rec };
    return at.state !== 'taken' && spent().includes(key) ? { state: 'spent', own: false } : at;
  }

  lookFor(key) {
    const code = codeOf(key);
    let host = null, m = null;
    for (const p of this.peers) {
      const pm = readMatch(p.presence.q);
      if (!pm || pm.c !== code || pm.r !== 'h' || pm.sl !== sealOf(key, 'h', p.by) || (host && (Number(host.presence.t0) || 0) > (Number(p.presence.t0) || 0))) continue;
      host = p; m = pm;
    }
    if (!host) return { state: 'away', own: false };
    const { cid } = host.presence, own = !!host.isMe;
    if (m.o && m.o !== this.cid) {
      const guest = this.newest(m.o);
      return { state: 'taken', own, table: { code, host: cid, hostBy: host.by, guest: m.o, guestBy: guest ? guest.by : '' } };
    }
    return { state: 'open', own, busy: m.bz, entry: { code, cid, by: host.by, settings: readSettings(m), mark: markOf(host.presence) } };
  }

  // Take the seat an invitation offers. If the host is away, wait for them.
  accept(inv) {
    this.m = { c: codeOf(inv.key), r: 'g', o: '', n: inv.n, sw: inv.swap ? 1 : 0, ck: inv.clock, hs: inv.hs || WOOD, g: 0, e: 0, mv: '' };
    this.local = { phase: 'calling', key: inv.key, lots: !inv.hs, host: inv.name, oppBy: null, oppMark: '', since: Date.now() };
    this.resetPeerState();
    this.save();
    this.publish();
    this.evaluate();
  }

  // Someone with the key, at the seat across from this host.
  findCaller() {
    const { key } = this.local;
    return this.peers.find(p => { const pm = readMatch(p.presence.q); return pm && pm.r === 'g' && pm.c === this.m.c && pm.o === this.cid && pm.sl === sealOf(key, 'g', p.by); });
  }

  // An invitation sent from a page that has since been closed is taken up again, so that the friend finds its
  // host here. Not if that page is still open in another tab.
  pickUp() {
    if (this.m) return false;
    const r = saved().find(r => fresh(r) && r.local.key && r.local.phase === 'waiting');
    if (!r || this.peers.some(p => p.isMe && p.presence.cid === r.cid)) return false;
    return this.adopt(r);
  }

  // The page is being looked at again after a while away.
  wake() {
    if (this.room && this.room.wake) this.room.wake();
    this.evaluate();
  }

  // ---- a wave ----------------------------------------------------------------------------------

  // Hello to the other player. Returns how many times now, or 0 if there is nobody to wave to.
  wave() {
    if (!this.m || this.phase !== 'playing' || !this.oppPresent) return 0;
    this.m.hi = (this.m.hi || 0) + 1;
    this.commit();
    return this.m.hi;
  }

  // Leave the match (after resigning it, if it was being played). The other player sees this page's
  // match vanish.
  leave() {
    if (!this.m) return;
    const cid = this.cid;
    if (this.invited && (this.m.r === 'h' || this.phase === 'playing')) store.set(SPENT_KEY, [this.local.key, ...spent()].slice(0, 20));
    this.m = null;
    this.local = null;
    this.resetPeerState();
    this.forget(cid);
    this.publish();
  }

  // ---- what this player does -------------------------------------------------------------------

  moved(game, clock) {
    if (!this.m) return;
    this.m.mv = encodeMoves(game.moves);
    this.m.tm = clock ? [Math.round(clock[WOOD]), Math.round(clock[STONE]), game.moves.length] : null;
    if (this.m.rq) this.m.rq = null;
    this.commit();
  }

  // Clocks as they stand, without a move (sent now and then so a reload or the opponent sees them).
  clocks(clock, plies) {
    if (!this.m || !clock) return;
    this.m.tm = [Math.round(clock[WOOD]), Math.round(clock[STONE]), plies];
    this.commit();
  }

  askTakeback() {
    if (!this.m || takebackLength(this.m.mv, this.seat) === null) return false;
    this.m.rq = [this.m.g, this.m.e, this.m.mv.length / 2];
    this.commit();
    return true;
  }

  cancelTakeback() { if (this.m && this.m.rq) { this.m.rq = null; this.commit(); } }
  get asking() { return !!(this.m && this.m.rq && this.m.rq[0] === this.m.g && this.m.rq[1] === this.m.e); }

  // The opponent's takeback request, if one is open now.
  get request() {
    const o = this.opp && this.opp.m;
    if (!o || !o.rq || !this.m) return null;
    const [g, e] = o.rq;
    if (g !== this.m.g || e !== this.m.e || o.g !== this.m.g || o.e !== this.m.e) return null;
    if (this.m.no && this.m.no.join() === o.rq.join()) return null;
    if (takebackLength(this.m.mv, this.oppSeat) === null) return null;
    return o.rq;
  }

  // Answer the opponent's takeback request. Allowing it shortens the game and raises the epoch, which
  // the other copy then adopts. Returns the game as it now stands.
  answerTakeback(allow) {
    const rq = this.request;
    if (!rq) return null;
    if (allow) {
      const cut = takebackLength(this.m.mv, this.oppSeat);
      this.m.mv = this.m.mv.slice(0, cut);
      this.m.e += 1;
      this.m.no = null;
      this.m.tm = null;
    } else this.m.no = rq.slice();
    this.commit();
    return this.game;
  }

  resign() { if (this.m) { this.m.rs = this.m.g; this.commit(); } }
  flag(seat) { if (this.m) { this.m.tf = [this.m.g, seat]; this.commit(); } }
  claim() { if (this.m) { this.m.cl = this.m.g; this.commit(); } }

  rematch() {
    if (!this.m) return;
    this.m.rm = this.m.g + 1;
    this.commit();
    this.evaluate();
  }
  get wantsRematch() { return !!(this.m && this.m.rm === this.m.g + 1); }
  get oppWantsRematch() { return !!(this.opp && this.opp.m && this.m && this.opp.m.rm === this.m.g + 1); }

  commit() { this.save(); this.publish(); }

  // The next game of the match: sides swap, the board clears.
  startGame(g) {
    const m = this.m;
    Object.assign(m, { g, e: 0, mv: '', tm: null, rq: null, no: null, rs: null, tf: null, rm: null, cl: null });
    this.local.phase = 'playing';
    this.seen.clear();
    this.commit();
    this.emit('next', { g, seat: this.seat });
  }

  // ---- reading the opponent --------------------------------------------------------------------

  // Called whenever the room changes and once a second. Works out where the match stands from the
  // opponent's copy and tells the page what changed.
  evaluate() {
    const m = this.m;
    if (!m || !this.local) return;
    this.yieldToNewerTab();
    if (!this.m) return;
    const now = Date.now();
    if (this.local.phase === 'waiting') {
      // a guest naming this host: take them
      const guest = this.invited ? this.findCaller() : this.peers.find(p => { const pm = readMatch(p.presence.m); return pm && pm.r === 'g' && pm.c === m.c && pm.o === this.cid; });
      if (this.invited) {
        // a friend is here, but the host isn't at the board: both are told, and the friend waits
        const held = guest && this.busy() ? { cid: guest.presence.cid, by: guest.by } : null, was = this.caller;
        if ((held && held.cid) !== (was && was.cid)) { this.caller = held; this.publish(); if (held || !guest) this.emit('caller', { here: !!held }); }
        if (held) return;
      }
      if (!guest) return;
      m.o = guest.presence.cid;
      this.local.oppBy = guest.by || null;
      this.local.phase = 'playing';
      this.resetPeerState();
      this.commit();
      this.emit('joined', { seat: this.seat });
    }
    if (this.local.phase === 'calling') {
      // waiting for the host of an invitation: go to them once they are here
      const at = this.lookFor(this.local.key);
      if (at.state === 'taken') { this.drop('seat-taken', at); return; }
      if (at.state !== 'open') return;
      const s = at.entry.settings;
      Object.assign(m, { o: at.entry.cid, n: s.n, sw: s.swap ? 1 : 0, ck: s.clock, hs: s.hs });
      Object.assign(this.local, { phase: 'joining', oppBy: at.entry.by || null, oppMark: readMark(at.entry.mark), since: now });
      this.resetPeerState();
      this.commit();
      this.emit('calling');
    }
    const opp = this.findOpponent();
    if (this.local.phase === 'joining') {
      const pm = opp && opp.m;
      this.hostBusy = !!(pm && pm.bz);
      if (pm && pm.c === m.c && pm.r === 'h' && pm.o === this.cid) {
        this.local.phase = 'playing';
        this.local.oppBy = opp.by || this.local.oppBy;
        this.resetPeerState();
        this.opp = opp;
        this.commit();
        this.emit('joined', { seat: this.seat });
      } else if (pm && pm.c === m.c && pm.o && pm.o !== this.cid) {
        if (this.invited) { this.local.phase = 'calling'; m.o = ''; return this.evaluate(); }     // someone was quicker: say so
        this.drop('taken');
        return;
      } else if (this.invited) {
        // the host of an invitation can take their time; if they go, wait for them to come back
        if (!opp || !pm || pm.c !== m.c) { m.o = ''; this.local.phase = 'calling'; this.commit(); }
        this.emit('calling');
        return;
      } else if ((opp && (!pm || pm.c !== m.c)) || (!opp && now - this.local.since > JOIN_WAIT)) {
        this.drop('gone');
        return;
      } else return;
    }
    // playing (or finished): follow the opponent's presence
    if (!opp) {
      if (this.opp) { this.opp = null; this.oppGoneAt = now; }
      if (!this.away && this.connected && now - this.oppGoneAt > BLIP) { this.away = true; this.emit('away'); }
      return;
    }
    const wasAway = this.away || !this.opp;
    this.opp = opp;
    if (opp.m && opp.m.c === m.c) {
      if (this.oppHi !== null && opp.m.hi > this.oppHi) this.emit('wave', { p: this.oppSeat });
      this.oppHi = opp.m.hi;
    }
    if (this.away) { this.away = false; this.emit('back'); }
    else if (wasAway && !this.seen.has('here')) this.emit('back', { quiet: true });
    this.seen.add('here');
    if (opp.by && !this.local.oppBy) { this.local.oppBy = opp.by; this.save(); }
    if (opp.mk !== readMark(this.local.oppMark)) { this.local.oppMark = opp.mk; this.save(); this.emit('names'); }
    const o = opp.m;
    if (!o || o.c !== m.c) {
      // their page no longer holds this match: they left it
      if (!this.seen.has('left')) { this.seen.add('left'); this.emit('left'); }
      return;
    }
    // a game of the match ahead of ours: a rematch both agreed to (or our copy fell behind)
    if (o.g > m.g) {
      this.startGame(o.g);
      return this.evaluate();
    }
    if (o.g < m.g) return;   // they will follow once they see ours
    // both asked for the next game
    if (m.rm === m.g + 1 && o.rm === m.g + 1) { this.startGame(m.g + 1); return; }
    if (o.rm === m.g + 1 && !this.seen.has('rm' + m.g)) { this.seen.add('rm' + m.g); this.emit('rematch'); }
    // the moves
    const r = reconcile({ settings: this.settings, mine: { e: m.e, mv: m.mv }, theirs: { e: o.e, mv: o.mv }, iAmHost: m.r === 'h' });
    if (r.take) {
      const tookBack = r.e > m.e;
      m.mv = r.mv; m.e = r.e;
      if (tookBack) { m.rq = null; m.tm = null; }
      this.save();
      this.publish();
      this.emit('sync', { game: r.game, tookBack, tm: o.tm });
    }
    // a time update with no move (their clock as of now)
    if (o.tm && o.tm[2] === m.mv.length / 2) {
      const key = 'tm' + o.tm.join();
      if (!this.seen.has(key)) { this.seen.add(key); this.emit('clock', { tm: o.tm }); }
    }
    // our takeback request turned down
    if (m.rq && o.no && o.no.join() === m.rq.join()) {
      m.rq = null;
      this.commit();
      this.emit('declined');
    }
    // their takeback request: open, or gone
    const rq = this.request;
    const rqKey = rq ? 'rq' + rq.join() : '';
    if (rqKey && !this.seen.has(rqKey)) { this.seen.add(rqKey); this.emit('request'); }
    if (this.openRequest && this.openRequest !== rqKey) this.emit('request-gone');
    this.openRequest = rqKey;
    if (o.rs === m.g && !this.seen.has('rs' + m.g)) { this.seen.add('rs' + m.g); this.emit('resigned'); }
    if (o.tf && o.tf[0] === m.g && !this.seen.has('tf' + m.g)) { this.seen.add('tf' + m.g); this.emit('flag', { seat: o.tf[1] }); }
    if (o.cl === m.g && !this.seen.has('cl' + m.g)) { this.seen.add('cl' + m.g); this.emit('claimed'); }
  }

  findOpponent() {
    const m = this.m;
    if (!m || !m.o) return null;
    const best = this.newest(m.o, this.local.oppBy);
    return best ? { peer: best.peer, by: best.by, m: matchOf(best), mk: markOf(best.presence) } : null;
  }

  // The same player id open in a newer tab (a duplicated tab, say): that tab plays on, this one
  // steps aside.
  yieldToNewerTab() {
    const twin = this.peers.find(p => p.isMe && p.presence.cid === this.cid && (Number(p.presence.t0) || 0) > this.t0);
    if (!twin) return;
    this.m = null;
    this.local = null;
    this.cid = makeId();
    store.set(TAB_KEY, { cid: this.cid }, true);
    this.resetPeerState();
    this.publish();
    this.emit('elsewhere');
  }

  drop(reason, more = {}) {
    const cid = this.cid;
    this.m = null;
    this.local = null;
    this.resetPeerState();
    this.forget(cid);
    this.publish();
    this.emit('failed', { reason, ...more });
  }

  // ---- saving ----------------------------------------------------------------------------------

  save() {
    if (!this.m) return;
    const all = (store.get(STORE) || { v: 1, list: [] }).list.filter(r => r && r.cid !== this.cid);
    const { phase, oppBy, oppMark, since, key, lots, host } = this.local;
    all.unshift({ cid: this.cid, m: this.m, local: { phase, oppBy, oppMark: readMark(oppMark), since, ...(key ? { key, lots: !!lots, host: host || '' } : {}) }, at: Date.now() });
    store.set(STORE, { v: 1, list: all.slice(0, 4) });
  }

  forget(cid) {
    const s = store.get(STORE);
    if (!s || !Array.isArray(s.list)) return;
    store.set(STORE, { v: 1, list: s.list.filter(r => r && r.cid !== cid) });
  }

  // The match this tab was in before a reload, or (for a new tab) the latest one left unfinished.
  // Returns 'resume' (this tab's own: carry on at once), 'offer' (another tab's: the menu can offer
  // it) or null.
  restore() {
    const list = saved();
    const own = list.find(r => r.cid === this.cid);
    if (fresh(own)) { this.adopt(own); return 'resume'; }
    const other_ = list.find(r => fresh(r) && r.local.phase !== 'calling' && !(r.local.key && r.local.phase === 'waiting'));     // an invitation still out is taken up by itself (pickUp)
    if (other_) { this.offered = other_; return 'offer'; }
    return null;
  }

  // Take up a saved match (as this tab's own).
  adopt(r) {
    if (!r) return false;
    this.cid = r.cid;
    store.set(TAB_KEY, { cid: this.cid }, true);
    this.m = { ...readMatch(r.m) };
    for (const k of ['rq', 'no', 'tm', 'rs', 'tf', 'rm', 'cl']) if (this.m[k] === null) delete this.m[k];
    for (const k of ['swap', 'clock', 'sl', 'bz']) delete this.m[k];
    this.local = { phase: r.local.phase, oppBy: r.local.oppBy || null, oppMark: readMark(r.local.oppMark), since: Date.now() };
    if (isKey(r.local.key)) Object.assign(this.local, { key: r.local.key, lots: !!r.local.lots, host: cleanName(r.local.host) });
    this.resetPeerState();
    this.publish(true);
    return true;
  }
}
