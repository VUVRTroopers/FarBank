// Field notes: what this player has seen of the gorge's life over all their games. The rare moments use
// them to stay rare (some wait until a player has played a good many games) and to turn up a little more
// readily while they have never been seen, so someone on their hundredth game still meets something new.
// They weigh the dice, and the old man's notebook draws from them (book.js).

const KEY = 'farbank-sightings';
const memory = new Map();          // where notes live when the browser keeps none (private windows, tests)

function store() {
  try { if (globalThis.localStorage) return globalThis.localStorage; } catch { /* blocked */ }
  return { getItem: k => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, String(v)), removeItem: k => memory.delete(k) };
}

export class Sightings {
  constructor(key = KEY) {
    this.key = key;
    this.notes = null;
    this.recent = new Map();       // id → times seen in the game being played
    this.heard = null;             // told of each one
  }

  load() {
    if (this.notes) return this.notes;
    let n = null;
    try { n = JSON.parse(store().getItem(this.key)); } catch { n = null; }
    if (!n || typeof n !== 'object') n = {};
    const seen = {};
    if (n.seen && typeof n.seen === 'object') for (const [k, v] of Object.entries(n.seen)) if (Number(v) > 0) seen[k] = Math.floor(Number(v));
    this.notes = { games: Math.max(0, Math.floor(Number(n.games) || 0)), seen, last: Number.isFinite(n.last) ? n.last : null };
    return this.notes;
  }

  save() {
    try { store().setItem(this.key, JSON.stringify(this.notes)); } catch { /* full or blocked: fine */ }
  }

  get games() { return this.load().games; }

  // A game has been played far enough to count (once: the same tag again, as after a reload, is not new).
  countGame(tag = null) {
    const n = this.load();
    if (tag != null && n.last === tag) return;
    n.games++; n.last = tag; this.save();
  }

  // A new game: what turned up in the last one may turn up again.
  newGame() { this.recent.clear(); }

  seen(id) { return this.load().seen[id] || 0; }
  get all() { return { ...this.load().seen }; }

  // Take in the tally from a copy of the notebook: whichever has more of each.
  merge(seen) {
    const n = this.load();
    for (const [id, c] of Object.entries(seen)) n.seen[id] = Math.max(n.seen[id] || 0, c);
    this.save();
  }

  saw(id) {
    const n = this.load();
    n.seen[id] = (n.seen[id] || 0) + 1;
    this.recent.set(id, (this.recent.get(id) || 0) + 1);
    this.save();
    if (this.heard) this.heard(id);
  }

  // How much likelier than its plain chance a moment is right now: a little more while never seen, much
  // less if it already happened in this game, and not at all before `after` games.
  boost(id, after = 0) {
    if (this.games < after) return 0;
    const never = this.seen(id) ? 1 : 1.6;
    const again = this.recent.get(id) ? 0.25 : 1;
    return never * again;
  }

  // Does moment `id`, with plain chance p, happen now?
  chance(id, p, after = 0, rnd = Math.random) {
    const k = this.boost(id, after);
    return k > 0 && rnd() < p * k;
  }

  // Pick one of [{ id, w, after? }] by weight (weights boosted as above); null if none can happen.
  choose(list, rnd = Math.random) {
    let total = 0;
    const ws = list.map(o => { const w = Math.max(0, o.w) * this.boost(o.id, o.after || 0); total += w; return w; });
    if (total <= 0) return null;
    let r = rnd() * total;
    for (let i = 0; i < list.length; i++) { r -= ws[i]; if (r <= 0 && ws[i] > 0) return list[i]; }
    for (let i = list.length - 1; i >= 0; i--) if (ws[i] > 0) return list[i];
    return null;
  }
}

export const sightings = new Sightings();
