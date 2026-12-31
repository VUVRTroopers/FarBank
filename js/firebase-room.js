// FarBank online away from Claude (on GitHub Pages, say): the same `room` and `user` objects the
// Claude page offers, carried by a Firebase Realtime Database instead. Each open page keeps one node,
//
//   farbank/v1/peers/<uid>/<tab>  =  { p: '<its presence, as JSON>', n: '<player name>', t: <server time> }
//
// written by that page alone (the database rules check the signed-in uid; players sign in
// anonymously, once per browser) and removed by the server when the page's connection ends. Every
// page reads them all: that list is the lobby, and the match runs on it exactly as on Claude's room.
// The rules are in firebase/database.rules.json.

import { cleanName } from './netplay.js';

const SDK = 'https://www.gstatic.com/firebasejs/13.5.1/';
const ROOT = 'farbank/v1/peers';
const HEARTBEAT = 120000;     // ms: a page refreshes its node's time this often…
const STALE = 6 * 60000;      // …so a node this old is a leftover nobody holds (never shown)
const GHOST = 3600000;        // and one an hour old may be cleared away by anyone (the rules agree)

const tabKey = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');

export async function firebaseRoom(config, { name = '' } = {}) {
  const [appSdk, authSdk, dbSdk] = await Promise.all(['firebase-app.js', 'firebase-auth.js', 'firebase-database.js'].map(f => import(SDK + f)));
  const { initializeApp, getApps } = appSdk;
  const { initializeAuth, getAuth, browserLocalPersistence, inMemoryPersistence, signInAnonymously, connectAuthEmulator } = authSdk;
  const { getDatabase, ref, set, update, remove, onValue, onDisconnect, serverTimestamp, goOffline, goOnline, connectDatabaseEmulator } = dbSdk;

  const app = getApps().find(a => a.name === 'farbank') || initializeApp(config, 'farbank');
  // The anonymous sign-in is kept in localStorage: the default, IndexedDB, can time out on a busy page.
  let auth;
  try { auth = initializeAuth(app, { persistence: [browserLocalPersistence, inMemoryPersistence] }); } catch { auth = getAuth(app); }
  const db = getDatabase(app, config.databaseURL);
  if (config.emulator && !auth.emulatorConfig) {   // for tests only: local Firebase emulators
    const [host, port] = config.emulator.database.split(':');
    try { connectDatabaseEmulator(db, host, Number(port)); } catch { /* already pointed there */ }
    connectAuthEmulator(auth, config.emulator.auth, { disableWarnings: true });
  }
  const { user: me } = await signInAnonymously(auth);
  const uid = me.uid, tab = tabKey();
  const mine = ref(db, `${ROOT}/${uid}/${tab}`);

  let presence = {}, myName = cleanName(name), connected = false, offset = 0, swept = false;
  let peers = Object.freeze([]);
  const names = new Map();         // uid → the name on that player's newest node (kept once they go)
  const peerFns = new Set(), connFns = new Set();

  const node = () => ({ p: JSON.stringify(presence), n: myName, t: serverTimestamp() });
  const write = () => set(mine, node()).catch(() => {});

  onValue(ref(db, '.info/serverTimeOffset'), s => { offset = Number(s.val()) || 0; });
  // Each time the connection comes up: have the server remove this page's node when it goes down,
  // then put the node (back) up.
  onValue(ref(db, '.info/connected'), s => {
    const c = s.val() === true;
    if (c) onDisconnect(mine).remove().then(write, write);
    if (c !== connected) { connected = c; for (const f of connFns) f(c); }
  });
  setInterval(() => { if (connected) update(mine, { t: serverTimestamp() }).catch(() => {}); }, HEARTBEAT);

  let failed = null, gotFirst;
  const first = new Promise(r => { gotFirst = r; });
  const errFns = new Set();
  onValue(ref(db, ROOT), snap => {
    gotFirst();
    const now = Date.now() + offset, list = [], newest = new Map(), ghosts = [];
    snap.forEach(u => {
      u.forEach(t => {
        const v = t.val() || {}, at = Number(v.t) || 0;
        if (now - at > STALE) { if (now - at > GHOST) ghosts.push(`${ROOT}/${u.key}/${t.key}`); return; }
        let p = null;
        try { p = JSON.parse(v.p); } catch { /* not a FarBank page */ }
        if (!p || typeof p !== 'object' || Array.isArray(p)) return;
        const n = cleanName(v.n);
        if (!newest.has(u.key) || newest.get(u.key).at < at) newest.set(u.key, { at, n });
        list.push(Object.freeze({ peer: `${u.key}/${t.key}`, by: u.key, isMe: u.key === uid, sameTab: u.key === uid && t.key === tab, kind: 'viewer', guest: false, presence: Object.freeze(p), updatedAt: at }));
      });
    });
    for (const [k, v] of newest) names.set(k, v.n);   // a player who steps away keeps their name
    peers = Object.freeze(list);
    for (const f of peerFns) f({ peers, joined: [], left: [], updated: [] });
    // leftovers from pages that vanished without the server noticing: tidy them away, once
    if (!swept && ghosts.length) { swept = true; for (const g of ghosts.slice(0, 20)) remove(ref(db, g)).catch(() => {}); }
  }, err => { failed = err; gotFirst(); for (const f of errFns) f(err); });
  // the lobby is shown once the first list of pages is in (or after a few seconds without it)
  await Promise.race([first, new Promise(r => setTimeout(r, 6000))]);
  if (failed) throw failed;

  const room = {
    service: 'firebase',
    presence(patch) {
      for (const [k, v] of Object.entries(patch || {})) { if (v === null) delete presence[k]; else presence[k] = JSON.parse(JSON.stringify(v)); }
      return write();
    },
    peers: () => peers,
    onPeers(fn, onErr) {
      peerFns.add(fn); if (onErr) errFns.add(onErr);
      queueMicrotask(() => { if (failed && onErr) onErr(failed); else fn({ peers, joined: peers, left: [], updated: [] }); });
      return () => { peerFns.delete(fn); if (onErr) errFns.delete(onErr); };
    },
    onConnection(fn) { connFns.add(fn); queueMicrotask(() => fn(connected)); return () => connFns.delete(fn); },
    connected: () => connected,
    // names are chosen by the players themselves here, so they can change: always the latest
    nameOf: id => names.get(id) || '',
    setName(n) { const c = cleanName(n); if (c === myName) return; myName = c; write(); },
    // the page is being looked at again: a phone drops the connection while it isn't, and the next try can be a while off
    wake() { if (!connected) { goOffline(db); goOnline(db); } },
    // for tests: drop the connection and bring it back, as a lost network would
    _offline(off) { if (off) goOffline(db); else goOnline(db); },
  };
  const user = {
    id: async () => uid,
    me: async () => ({ id: uid, name: myName }),
    profiles: async ids => Object.fromEntries(ids.map(id => [id, { id, name: names.get(id) || '' }])),
  };
  return { room, user };
}
