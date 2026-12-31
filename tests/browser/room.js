// A stand-in for the online service, so that the checks never touch the real lobby. The page's
// js/firebase-room.js is replaced by a module that talks to this process, which passes each page's
// presence on to the others after a short delay, as the real one does. A page can be cut off and let back
// in, and a reload is a new visit by the same player.

const PAGE = by => `export async function firebaseRoom() {
  const mine = {}, peerFns = new Set(), lineFns = new Set();
  let peers = [], connected = false, names = {}, myName = '';
  let heard; const first = new Promise(r => { heard = r; });
  window.__roomDown = json => {
    const s = JSON.parse(json);
    if (s.connected !== connected) { connected = s.connected; for (const f of lineFns) f(connected); }
    names = s.names; peers = s.peers;
    for (const f of peerFns) f({ peers, joined: [], left: [], updated: [] });
    heard();
  };
  const up = () => window.__roomUp(JSON.stringify({ p: mine, n: myName }));
  try { myName = JSON.parse(localStorage.getItem('farbank.online.name')) || ''; } catch { /* no name yet */ }
  await window.__roomHello(); connected = true; up(); await first;
  return {
    room: {
      service: 'firebase',
      presence(patch) { for (const [k, v] of Object.entries(patch)) { if (v === null) delete mine[k]; else mine[k] = JSON.parse(JSON.stringify(v)); } up(); return Promise.resolve(); },
      peers: () => peers,
      onPeers(fn) { peerFns.add(fn); queueMicrotask(() => fn({ peers, joined: peers, left: [], updated: [] })); return () => peerFns.delete(fn); },
      onConnection(fn) { lineFns.add(fn); queueMicrotask(() => fn(connected)); return () => lineFns.delete(fn); },
      connected: () => connected,
      nameOf: id => names[id] || '',
      setName(n) { myName = n; up(); },
      wake() {},
    },
    user: { id: async () => ${JSON.stringify(by)}, me: async () => ({ id: ${JSON.stringify(by)}, name: myName }), profiles: async () => ({}) },
  };
}
`;

export class Room {
  constructor() { this.pages = new Map(); this.seq = 0; this.names = {}; }

  async attach(page, by) {
    await page.route(/\/js\/firebase-room\.js/, r => r.fulfill({ body: PAGE(by), contentType: 'text/javascript' }));
    await page.exposeBinding('__roomHello', () => { this.pages.set(page, { id: `t${++this.seq}`, by, on: true, presence: {}, chain: Promise.resolve() }); this.cast(); });
    await page.exposeBinding('__roomUp', (_, json) => {
      const e = this.pages.get(page), s = JSON.parse(json);
      if (!e) return;
      e.presence = s.p; this.names[by] = s.n; this.cast();
    });
    page.on('close', () => { this.pages.delete(page); this.cast(); });
    page.on('request', q => { if (q.isNavigationRequest() && q.frame() === page.mainFrame() && this.pages.delete(page)) this.cast(); });
  }

  cast() {
    const live = [...this.pages.values()].filter(e => e.on);
    for (const [page, e] of this.pages) if (e.on) this.tell(page, e, { connected: true, names: this.names, peers: live.map(x => ({ peer: x.id, by: x.by, isMe: x.by === e.by, sameTab: x === e, kind: 'viewer', presence: x.presence })) });
  }

  tell(page, e, state) {
    const json = JSON.stringify(state);
    e.chain = e.chain.then(() => new Promise(r => setTimeout(r, 15 + Math.random() * 60))).then(() => page.evaluate(j => window.__roomDown && window.__roomDown(j), json)).catch(() => {});
  }

  drop(page) { const e = this.pages.get(page); e.on = false; this.tell(page, e, { connected: false, names: this.names, peers: [] }); this.cast(); }
  back(page) { this.pages.get(page).on = true; this.cast(); }
}
