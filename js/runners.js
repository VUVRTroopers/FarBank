// Squirrels and marmots: small animals that cross the board on their own four feet.
//
// A runner lives on the banks, under a bush, a pine or a log pile, or up a broad tree, and that is the only
// place it ever comes from or goes to. From there it is over the kerb and across the board: bounding over
// open tiles, along gangways and wall tops, up a stilt or a leap onto a deck, round the rim of a roof. A
// squirrel is drawn to the Woodsman's decks and a marmot to the Mason's towers, and each does what it came
// for (looks about, nibbles, climbs a lantern post, whistles, basks) before it heads home by whichever bank
// it likes, or, frightened, by the nearest.
//
// Nothing is planned further ahead than the next cell. Each hop is chosen from the board as it stands, so a
// piece that lands or goes changes its mind, not its shape: if one comes down where it is, it leaps aside;
// if the boards go from under it, it drops to the stone below; then it runs. It never passes through
// anything, and never fades: it leaves the world behind a bush, up in the leaves or beyond the screen's edge.

import THREE from './three.js';
import { clamp, SQ3 } from './geo.js';
import { WOOD, STONE, DIRS } from './hex.js';
import { GANGPLANK, DECK_A } from './timber.js';
import { KERB } from './world.js';
import { sightings } from './sightings.js';

const rand = (a, b) => a + Math.random() * (b - a);
const pick = list => list[Math.floor(Math.random() * list.length)];
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const bez = (out, a, b, c, t) => { const u = 1 - t; return out.set(u * u * a.x + 2 * u * t * b.x + t * t * c.x, u * u * a.y + 2 * u * t * b.y + t * t * c.y, u * u * a.z + 2 * u * t * b.z + t * t * c.z); };
const GROUND = 1.02;                     // the grass just past the kerb, out from an edge cell's middle
const KERB_MID = (KERB.kerbIn + KERB.out) / 2, KERB_TOP = KERB.top + KERB.capH;
const RIM = 0.25;                        // how far out it goes round on a roof
const EDGE = 0.31;                       // where it jumps to and from on a deck
const FALLING = 0.55;                    // a piece takes about this long to come down (s)
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _w = new THREE.Vector3();

// How each goes: pace, the length and height of a bound, and how fast it runs for its life.
const GAIT = {
  [WOOD]: { pace: [1.05, 1.6], flee: 2.5, bound: 0.17, hop: 0.03, buck: 0.34, stretch: 0.16, pause: 0.45 },
  [STONE]: { pace: [0.55, 0.75], flee: 1.7, bound: 0.12, hop: 0.012, buck: 0.12, stretch: 0.06, pause: 0.3 },
};

export class Runners {
  constructor(wild) {
    this.wild = wild; this.board = wild.board;
    this.list = [];
    this.ways = new Map();               // edge cell → its ways off to the bank
  }

  get fauna() { return this.board.fauna; }

  build() { this.list = []; this.ways.clear(); }
  drop() { for (const r of this.list) this.wild.root.remove(r.group); this.list = []; }

  // ---- the lie of the board ------------------------------------------------------------------------------

  kind(c) { return this.board.cells[c]; }
  // the cell a point is over (its nearest middle), or -1 if it is off the board
  cellUnder(x, z) {
    const L = this.board.layout, N = this.wild.n * this.wild.n;
    let best = -1, bd = 0.36;
    for (let c = 0; c < N; c++) { const q = L.posOf(c), d = (q.x - x) ** 2 + (q.z - z) ** 2; if (d < bd) { bd = d; best = c; } }
    return best;
  }
  neighbours(c) {
    const n = this.wild.n, r = Math.floor(c / n), k = c % n, out = [];
    for (const [dr, dc] of DIRS) { const rr = r + dr, cc = k + dc; if (rr >= 0 && cc >= 0 && rr < n && cc < n) out.push(rr * n + cc); }
    return out;
  }
  dir(a, c) { const L = this.board.layout, p = L.posOf(a), q = L.posOf(c), d = Math.hypot(q.x - p.x, q.z - p.z) || 1; return [(q.x - p.x) / d, (q.z - p.z) / d]; }
  linked(a, c) {
    for (const l of this.board.links.values()) if (l.edge == null && ((l.a === a && l.b === c) || (l.a === c && l.b === a))) return (l.s ?? 1) >= 0.99;
    return false;
  }
  landing(c) { return !!this.kind(c) && this.wild.clock - this.wild.placedAt[c] < FALLING; }   // still coming down
  topOf(c, r = RIM, ang = 0) { const k = this.kind(c), S = this.board.shape; return k === WOOD ? S.deckTop : k === STONE ? this.wild.roofY(r, ang) : 0; }

  // What it costs runner r to go from cell a to its neighbour c.
  cost(r, a, c) {
    const A = this.kind(a), C = this.kind(c), own = r.p, calm = !r.hurry;
    let w = 1;
    if (A === C) w = A === STONE ? 1.3 : 1;
    else if (C === 0) w = 1.5;
    else if (C === WOOD) w = 1.8;
    else w = 2.1;
    if (calm && C === own) w *= 0.6;                         // it likes its own side's work
    if (r.p === STONE && C === WOOD) w += 2;                 // a marmot is no climber
    if (C === STONE && this.wild.craneOn(STONE, c)) w += 30; // a hoist stands on that roof
    if (this.landing(c)) w += 60;
    return w;
  }

  // Every cell's cost from `from`, and the way there.
  field(r, from) {
    const N = this.wild.n * this.wild.n, dist = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), done = new Uint8Array(N);
    dist[from] = 0;
    for (;;) {
      let c = -1, bd = Infinity;
      for (let i = 0; i < N; i++) if (!done[i] && dist[i] < bd) { bd = dist[i]; c = i; }
      if (c < 0) break;
      done[c] = 1;
      for (const d of this.neighbours(c)) { const w = bd + this.cost(r, c, d); if (w < dist[d]) { dist[d] = w; prev[d] = c; } }
    }
    return { dist, prev };
  }
  firstStep(prev, from, to) { let c = to; while (c >= 0 && prev[c] !== from) c = prev[c]; return c; }

  // ---- the banks -----------------------------------------------------------------------------------------

  // The ways off the board from edge cell c: over the kerb of its bank to a hiding place across open ground.
  waysOff(c) {
    if (this.ways.has(c)) return this.ways.get(c);
    const n = this.wild.n, k = c % n, out = [], b = this.board;
    for (const [side, col] of [['near', 0], ['far', n - 1]]) {
      if (k !== col) continue;
      const o = b.outward[side], q = b.layout.posOf(c), lat = side === 'far' ? 0.17 : 0;     // clear of the banner poles
      const x = q.x + o[0] * GROUND - o[1] * lat, z = q.z + o[1] * GROUND + o[0] * lat;
      if (b.world.heightAt(x, z) < -0.2) continue;
      out.push({ c, side, o, lat, x, z, covers: this.coversNear(x, z, o) });
    }
    this.ways.set(c, out);
    return out;
  }

  // Hiding places a short run from (x, z), nearest first: pines, bushes, log piles, broad trees to climb.
  coversNear(x, z, o) {
    const w = this.board.world, F = w.flora, fa = this.fauna, out = [];
    if (!F || !fa) return out;
    const piles = (w.covers || []).map(c => [c.x, w.heightAt(c.x, c.z), c.z, c.s]);
    fa.habitat();
    for (const [kind, list] of [['pine', F.pines], ['round', F.rounds], ['bush', F.bushes], ['pile', piles]]) for (const t of list) {
      const dx = t[0] - x, dz = t[2] - z, d = Math.hypot(dx, dz), s = t[3];
      if (d > 4.2 || d < 0.35 || dx * o[0] + dz * o[1] < 0.2 * d) continue;                  // out on its own bank, away from the board
      const near = Math.max(0, d - (kind === 'pine' ? 0.62 : 0.34) * s) / d;
      let open = true;
      for (let k = 1; k <= 12 && open; k++) { const u = near * k / 12, y = w.heightAt(x + dx * u, z + dz * u); if (y < -0.12) open = false; }   // no gorge or stream between
      if (!open || !fa.line(x + o[0] * 0.25, z + o[1] * 0.25, x + dx * near, z + dz * near, k => k >= 0 && fa.hab.kind[k] === 1 && fa.hab.room[k] > -0.05)) continue;
      out.push({ kind, x: t[0], y: kind === 'pine' ? t[1] + 0.05 : t[1], z: t[2], s, d });
    }
    return out.sort((p, q) => p.d - q.d).slice(0, 4);
  }

  // Which way home from the cell it is on: the quickest when it is frightened, any it likes when not.
  exitFrom(r, from) {
    const n = this.wild.n, { dist } = this.field(r, from), list = [];
    for (let row = 0; row < n; row++) for (const c of [row * n, row * n + n - 1]) for (const way of this.waysOff(c)) {
      const cov = way.covers.length ? (r.hurry ? way.covers[0] : pick(way.covers)) : null;
      list.push({ ...way, cov, s: (dist[c] + (cov ? cov.d : 5)) * (r.hurry ? 1 : rand(0.6, 1.6)) * (r.home === way.side && !r.hurry ? 1.25 : 1) });
    }
    // no cover there: it has to be able to run right off, out of sight
    for (const way of list.sort((a, b) => a.s - b.s)) if (way.cov || (way.pts = this.wayOut(way.x, way.z))) return way;
    return null;
  }
  wayOut(x, z) { return this.fauna.routeOut(x, z, 0.05, 0) || this.fauna.routeOut(x, z, 0, 0); }

  // ---- coming --------------------------------------------------------------------------------------------

  // A squirrel (WOOD) or a marmot (STONE) sets out. `opts.start`: a cell to visit first; `lamp`, `chase`:
  // force or forbid those; `side`: the bank it comes from (tests).
  spawn(side = 0, opts = {}) {
    const w = this.wild, b = this.board;
    if (!this.fauna || !b.world.flora) return false;
    if (this.list.length >= (side ? 4 : 2)) return false;
    const day = b.world.tod.lamp < 1.2;                       // squirrels keep to the daylight; marmots are out till dusk
    const sides = side ? [side] : Math.random() < 0.58 ? [WOOD, STONE] : [STONE, WOOD];
    for (const p of sides) {
      if (p === WOOD && !day && !side) continue;
      if (!side && this.list.some(r => r.p === p)) continue;
      const goals = this.goals(p, opts);
      if (!goals.length) continue;
      const from = this.entrance(p, goals[0].c, opts.side);
      if (!from) continue;
      const lead = this.add(p, from, goals, opts);
      if (p === WOOD && (opts.chase ?? sightings.chance('squirrel-chase', 0.12))) {
        // now and then a second comes tearing after the first, all the way round and home again
        sightings.saw('squirrel-chase');
        lead.chased = true;
        this.add(p, from, [], { follow: lead });
      }
      return true;
    }
    return false;
  }

  // Where it is going: a few pieces of its own side's work, each not far from the last, in view if the player
  // has come up close. Before there is any, it crosses the open stone.
  goals(p, opts) {
    const w = this.wild, n = w.n, N = n * n, L = this.board.layout, fa = this.fauna, zoomed = this.board.closeness > 22;
    const seen = c => { const q = L.posOf(c); return fa.inView(q.x, 0.3, q.z, 0, 20, !zoomed); };
    const ok = c => this.kind(c) === p && w.settled(c) && !(p === STONE && w.craneOn(STONE, c));
    let all = [];
    for (let c = 0; c < N; c++) if (ok(c)) all.push(c);
    const view = all.filter(seen);
    if (view.length) all = view;
    let bare = false;
    if (!all.length) {
      bare = true;
      for (let c = 0; c < N; c++) { const r = Math.floor(c / n), k = c % n; if (!this.kind(c) && r > 0 && k > 0 && r < n - 1 && k < n - 1) all.push(c); }
      if (!all.length) return [];
    }
    const out = [opts.start != null && this.kind(opts.start) === p ? opts.start : pick(all)];
    const want = bare ? 1 + (Math.random() < 0.4 ? 1 : 0) : 1 + Math.floor(Math.random() * 3);
    while (out.length < want) {
      const q = L.posOf(out[out.length - 1]);
      const near = all.filter(c => { const t = L.posOf(c), d = Math.hypot(t.x - q.x, t.z - q.z); return !out.includes(c) && d > 0.5 && d < 4.2; });
      if (!near.length) break;
      out.push(pick(near));
    }
    return out.map(c => ({ c, k: this.kind(c) }));
  }

  entrance(p, to, side = null) {
    const n = this.wild.n, probe = { p, hurry: false }, { dist } = this.field(probe, to);
    const list = [];
    for (let row = 0; row < n; row++) for (const c of [row * n, row * n + n - 1]) for (const way of this.waysOff(c)) if (way.covers.length && (!side || way.side === side) && !this.landing(c)) list.push({ ...way, cov: pick(way.covers), s: (dist[c] + 2) * rand(0.7, 1.5) });
    if (!list.length) return null;
    return list.sort((a, b) => a.s - b.s)[Math.random() < 0.7 || list.length < 3 ? 0 : 2];
  }

  add(p, way, goals, opts) {
    const w = this.wild, g = p === WOOD ? w.geo.squirrel : w.geo.marmot, group = new THREE.Group();
    group.rotation.order = 'YXZ';
    const legs = new THREE.Group(); group.add(legs); w.mesh(g.feet, legs);
    const torso = new THREE.Group(); torso.position.set(0, 0.012, -0.03); group.add(torso);
    const body = w.mesh(g.torso, torso); body.position.set(0, -0.012, 0.03);
    const head = new THREE.Group(); head.position.set(0, p === WOOD ? 0.046 : 0.054, p === WOOD ? 0.085 : 0.09); torso.add(head); w.mesh(g.head, head);
    // the squirrel's plume stands behind it whether it runs or sits up; the marmot's stub goes with its body
    const tail = new THREE.Group();
    if (p === WOOD) { tail.position.set(0, 0.02, -0.032); group.add(tail); } else { tail.position.set(0, 0.03, -0.002); torso.add(tail); }
    w.mesh(g.tail, tail);
    w.root.add(group);
    const r = { p, group, legs, torso, head, tail, goals, steps: [], k: 0, t: 0, v: 0, gone: 0, phase: Math.random(), yaw: 0, pitch: 0, roll: 0, look: 0, lookUp: 0, squash: 0, air: false,
      cell: -1, lx: 0, lz: 0, leg: null, out: false, hurry: false, exit: null, home: way.side, trail: [], follow: opts.follow || null, read: 0, lamp: opts.lamp, pace: rand(...GAIT[p].pace), alertIn: 0, alertTo: null, state: 'go' };
    this.enter(r, way);
    if (opts.follow) r.steps.unshift({ type: 'wait', dur: 0.55 });
    const s = r.steps.find(x => x.from);
    if (s) s.from.fn(group.position);
    this.list.push(r);
    w.counts.runners++;
    sightings.saw(p === WOOD ? 'squirrel' : 'marmot');
    return r;
  }

  // ---- points and steps ----------------------------------------------------------------------------------

  // A point in cell c's own frame, moving with the piece on it.
  at(c, x, z, y) { return { fn: out => { const q = this.board.layout.posOf(c); return out.set(q.x + x, (this.board.lift[c] || 0) + y, q.z + z); } }; }
  // A point a fraction f of the way from cell a's middle to c's (and `lat` to the side), taking each one's lift near it.
  between(a, c, f, y, lat = 0) {
    return { fn: out => {
      const L = this.board.layout, p = L.posOf(a), q = L.posOf(c), la = this.board.lift[a] || 0, lc = this.board.lift[c] || 0;
      const u = clamp((f - DECK_A) / (1 - 2 * DECK_A), 0, 1);
      return out.set(p.x + (q.x - p.x) * f - (q.z - p.z) * lat, y + la + (lc - la) * u, p.z + (q.z - p.z) * f + (q.x - p.x) * lat);
    } };
  }
  ground(x, z, up = 0) { const w = this.board.world; return { fn: out => out.set(x, w.heightAt(x, z) + up, z) }; }

  // Things to go round on a deck: the lantern's post, a crane's mast and crew.
  inTheWay(c) {
    if (this.kind(c) !== WOOD) return [];
    const out = [];
    if (this.board.st.lamp.post[c] > 0) out.push([0.24, 0.15, 0.06]);
    if (this.wild.craneOn(WOOD, c)) out.push([0, 0, 0.17]);
    return out;
  }

  // How far to one side of the straight line it keeps from cell c to its neighbour d (along u), so that a
  // lantern's post at the edge of either deck is passed, not run through.
  lane(c, d, u) {
    const inLane = (cell, sx, sz, lat) => this.inTheWay(cell).some(([ox, oz, rad]) => {
      const k = clamp(ox * sx + oz * sz, 0.28, 0.6);
      return Math.hypot(ox - (sx * k - u[1] * lat), oz - (sz * k + u[0] * lat)) < rad + 0.005;
    });
    for (const lat of [0, 0.1, -0.1, 0.13, -0.13]) if (!inLane(c, u[0], u[1], lat) && !inLane(d, -u[0], -u[1], lat)) return lat;
    return 0;
  }

  // Run to (x, z) on the cell it is on, going round whatever is in the way.
  walk(r, x, z, more = {}) {
    const c = r.cell, k = this.kind(c);
    if (k === STONE) return this.round(r, Math.atan2(x, z));
    const y = this.topOf(c);
    for (const [ox, oz, rad] of this.inTheWay(c)) {
      const dx = x - r.lx, dz = z - r.lz, len = dx * dx + dz * dz;
      if (len < 1e-4) break;
      const u = clamp(((ox - r.lx) * dx + (oz - r.lz) * dz) / len, 0, 1), px = r.lx + dx * u, pz = r.lz + dz * u;
      let ax = px - ox, az = pz - oz, d = Math.hypot(ax, az);
      if (d >= rad) continue;
      if (d < 0.01) { ax = -dz; az = dx; d = Math.hypot(ax, az); if ((ox + ax) ** 2 + (oz + az) ** 2 > (ox - ax) ** 2 + (oz - az) ** 2) { ax = -ax; az = -az; } }
      const wx = ox + ax / d * (rad + 0.05), wz = oz + az / d * (rad + 0.05), m = Math.hypot(wx, wz), f = m > 0.33 ? 0.33 / m : 1;
      r.steps.push({ type: 'run', to: this.at(c, wx * f, wz * f, y), ...more });
      r.lx = wx * f; r.lz = wz * f;
    }
    if (Math.hypot(x - r.lx, z - r.lz) > 0.02) r.steps.push({ type: 'run', to: this.at(c, x, z, y), ...more });
    r.lx = x; r.lz = z;
  }

  // Round the rim of a roof to the side facing `a`.
  round(r, a) {
    const c = r.cell, a0 = Math.atan2(r.lx, r.lz), d = wrap(a - a0), n = Math.max(1, Math.round(Math.abs(d) / 0.4));
    if (Math.abs(d) > 0.06) for (let j = 1; j <= n; j++) { const t = a0 + (d * j) / n; r.steps.push({ type: 'run', to: this.at(c, Math.sin(t) * RIM, Math.cos(t) * RIM, this.wild.roofY(RIM, t)), slow: 0.8 }); }
    r.lx = Math.sin(a) * RIM; r.lz = Math.cos(a) * RIM;
  }

  jump(r, to, dur, more = {}) { r.steps.push({ type: 'jump', to, dur: r.p === STONE ? dur * 1.2 : dur, h: 0.03, ...more }); }

  // A place to stop on cell c.
  spot(c) {
    if (this.kind(c) === WOOD) return this.wild.craneOn(WOOD, c) ? this.wild.deck(-0.16, 0.2) : this.wild.deck(rand(-0.12, 0.08), rand(-0.12, 0.08));
    return [rand(-0.16, 0.16), rand(-0.16, 0.16)];
  }

  // ---- from cell to cell ---------------------------------------------------------------------------------

  // Queue the steps from the cell it is on to its neighbour d.
  hop(r, d) {
    const c = r.cell, A = this.kind(c), D = this.kind(d), S = this.board.shape, u = this.dir(c, d), w = this.wild;
    r.leg = { a: c, b: d, ka: A, kb: D };
    r.trail.push(d); if (r.trail.length > 60) { r.trail.shift(); r.base = (r.base || 0) + 1; }
    if (w.taken.get(c) === r) w.taken.delete(c);
    if (!w.taken.has(d)) w.taken.set(d, r);
    const land = (x, z) => { r.cell = d; r.lx = x; r.lz = z; };
    const rimIn = () => { const a = Math.atan2(-u[0], -u[1]); return { p: this.at(d, Math.sin(a) * RIM, Math.cos(a) * RIM, w.roofY(RIM, a)), x: -u[0] * RIM, z: -u[1] * RIM }; };
    const lat = A === WOOD || D === WOOD ? this.lane(c, d, u) : 0, px = -u[1] * lat, pz = u[0] * lat;
    if (!A && !D) {                                                       // open stone to open stone: straight across
      const [x, z] = this.spot(d);
      r.steps.push({ type: 'run', to: this.at(d, x, z, 0) });
      land(x, z);
      return;
    }
    if (A === WOOD && D === WOOD && this.linked(c, d)) {
      // to the edge of the boards, a little hop down onto the gangway (it lies a step lower), along it, and up
      this.walk(r, u[0] * (DECK_A - 0.04) + px, u[1] * (DECK_A - 0.04) + pz);
      this.jump(r, this.between(c, d, DECK_A + 0.06, S.walkTop, lat), 0.13, { h: 0.014, small: true });
      r.steps.push({ type: 'run', to: this.between(c, d, 1 - DECK_A - 0.06, S.walkTop, lat) });
      this.jump(r, this.between(c, d, 1 - DECK_A + 0.04, S.deckTop, lat), 0.14, { h: 0.022, small: true });
      land(-u[0] * (DECK_A - 0.04) + px, -u[1] * (DECK_A - 0.04) + pz);
      return;
    }
    if (A === STONE && D === STONE) {
      this.round(r, Math.atan2(u[0], u[1]));
      const to = rimIn();
      if (this.linked(c, d)) {
        const mid = this.between(c, d, 0.5, S.wallTop);
        this.jump(r, mid, 0.34, { h: 0.05 });
        if (!r.hurry && Math.random() < 0.4) r.steps.push({ type: 'sit', dur: rand(0.6, 1.7), whistle: r.p === STONE && Math.random() < 0.25 });
        this.jump(r, to.p, 0.38, { h: 0.09 });
      } else this.jump(r, to.p, 0.44, { h: 0.13 });
      land(to.x, to.z);
      return;
    }
    // now and then a squirrel climbs the stilt rather than leap
    const climb = r.p === WOOD && !r.hurry && Math.random() < 0.5 && ((!A && D === WOOD) || (A === WOOD && !D)) ? this.stilt(A === WOOD ? c : d, A === WOOD ? d : c) : null;
    if (climb) return A === WOOD ? this.climbDown(r, d, climb, land) : this.climbUp(r, d, climb, land);
    // everything else is a leap, up, down or across, clear of the edges of both
    const from = A === STONE ? null : A === WOOD ? EDGE : 0.33;
    if (from == null) this.round(r, Math.atan2(u[0], u[1])); else this.walk(r, u[0] * from + px, u[1] * from + pz);
    const top = Math.max(this.topOf(c), this.topOf(d)), hi = this.topOf(d) >= this.topOf(c);
    let to, x, z;
    if (D === STONE) { const t = rimIn(); to = t.p; x = t.x; z = t.z; } else { const e = D === WOOD ? 0.27 : 0.3; x = -u[0] * e + px; z = -u[1] * e + pz; to = this.at(d, x, z, D === WOOD ? S.deckTop : 0); }
    const f = !A ? 0.53 : !D ? 0.47 : 0.5;                                // the bend in the leap: over open stone, outside the taller one's edge
    this.jump(r, to, hi ? 0.4 : 0.36, { via: this.between(c, d, f, top + (A && D ? 0.2 : 0.22), lat) });
    land(x, z);
  }

  // The corner of deck c it could climb from open cell o: one of the two either side of the way between them,
  // with nothing of the Woodsman's built against it. As a direction out from the deck's middle.
  stilt(c, o) {
    const u = this.dir(c, o), f = this.wild.towardCamera(), l = this.wild.gangplankOf(c), out = [];
    for (const s of [-1, 1]) {
      const a = Math.atan2(u[1], u[0]) + s * Math.PI / 6, x = Math.cos(a), z = Math.sin(a);
      if (l && l.dir[0] * x + l.dir[1] * z > 0.95) continue;             // that stilt stands under the gangplank
      const other = this.neighbours(c).filter(j => { const v = this.dir(c, j); return v[0] * x + v[1] * z > 0.8; });
      if (other.some(j => this.kind(j) === WOOD)) continue;
      if (x * f.x + z * f.z < -0.3) continue;                            // not round the back
      out.push([x, z]);
    }
    return out.length ? pick(out) : null;
  }
  climbUp(r, d, [cx, cz], land) {
    const S = this.board.shape, R = S.stilt.r + S.stilt.w / 2 + 0.008, face = Math.atan2(-cx, -cz);
    const q = this.at(d, cx * (R + 0.05), cz * (R + 0.05), 0.002);
    r.steps.push({ type: 'run', to: q }, { type: 'run', to: this.at(d, cx * R, cz * R, 0.03), slow: 0.4, face });
    r.steps.push({ type: 'climb', to: this.at(d, cx * R, cz * R, S.frame.bot - 0.1), speed: 0.7, pitch: -Math.PI / 2, face });
    // the leap goes out round the frame's corner, never through it
    this.jump(r, this.at(d, cx * 0.32, cz * 0.32, S.deckTop), 0.34, { via: this.at(d, cx * 0.58, cz * 0.58, 0.46), small: true });
    land(cx * 0.32, cz * 0.32);
  }
  climbDown(r, d, [cx, cz], land) {
    const c = r.cell, S = this.board.shape, R = S.stilt.r + S.stilt.w / 2 + 0.008, face = Math.atan2(cx, cz);
    this.walk(r, cx * 0.32, cz * 0.32);
    this.jump(r, this.at(c, cx * R, cz * R, S.frame.bot - 0.1), 0.32, { via: this.at(c, cx * 0.58, cz * 0.58, 0.46), pitch: Math.PI / 2, face, small: true });
    r.steps.push({ type: 'climb', to: this.at(c, cx * R, cz * R, 0.03), speed: 0.85, pitch: Math.PI / 2, face });
    r.steps.push({ type: 'run', to: this.at(c, cx * (R + 0.06), cz * (R + 0.06), 0.002), slow: 0.6 });
    const [x, z] = this.spot(d);
    r.steps.push({ type: 'run', to: this.at(d, x, z, 0) });
    land(x, z);
  }

  // ---- over the kerb -------------------------------------------------------------------------------------

  // The steps from the edge cell it is on, over its bank's kerb, and across the grass to where it hides.
  leave(r, way) {
    const c = r.cell, K = this.kind(c), S = this.board.shape, [ox, oz] = way.o;
    const O = (d, y, l = way.lat) => this.at(c, ox * d - oz * l, oz * d + ox * l, y);
    r.leg = { a: c, b: c, ka: K, kb: K };
    const plank = K === WOOD && this.wild.gangplankOf(c);
    if (plank) {
      const y = x => this.plankY(x);
      this.walk(r, ox * 0.3, oz * 0.3);
      this.jump(r, O(0.5, y(0.5), 0), 0.24, { via: O(0.6, 0.47, 0), small: true });
      r.steps.push({ type: 'run', to: O(0.77, y(0.77), 0) });
    } else {
      if (K === STONE) { this.round(r, Math.atan2(ox, oz)); this.jump(r, O(KERB_MID, KERB_TOP), 0.42, { via: O(0.55, 0.68) }); }
      else if (K === WOOD) { this.walk(r, ox * EDGE, oz * EDGE); this.jump(r, O(KERB_MID, KERB_TOP), 0.32, { via: O(0.6, 0.5) }); }
      else { this.walk(r, ox * 0.42 - oz * way.lat * 0.7, oz * 0.42 + ox * way.lat * 0.7); this.jump(r, O(KERB_MID, KERB_TOP), 0.3, { h: 0.12 }); }
    }
    this.jump(r, this.ground(way.x, way.z), 0.24, { h: 0.05, off: true, small: true });
    this.homeward(r, way);
  }

  plankY(x) { const G = GANGPLANK; return G.y0 + (x - G.x0) / (G.x1 - G.x0) * (G.y1 - G.y0); }

  // Across the grass from the kerb to its cover, or (none near) by a clear way to beyond the edge of the screen.
  homeward(r, way) {
    if (way.cov) this.toCover(r, way.x, way.z, way.cov); else this.runOff(r, way.x, way.z, way.pts || this.wayOut(way.x, way.z));
  }
  runOff(r, x, z, pts) {
    for (const p of pts || []) { this.overGround(r, x, z, p.x, p.z); x = p.x; z = p.z; }
    r.steps.push({ type: 'gone', beyond: true, off: true });
  }

  overGround(r, x0, z0, x1, z1) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.18));
    for (let k = 1; k <= n; k++) r.steps.push({ type: 'run', to: this.ground(x0 + (x1 - x0) * k / n, z0 + (z1 - z0) * k / n), off: true });
  }

  // Where it is out of sight in its cover: well in under the branches, or up a broad tree in the leaves.
  den(cov, x, z) {
    const f = this.wild.towardCamera(), dx = cov.x - x, dz = cov.z - z, l = Math.hypot(dx, dz) || 1;
    if (cov.kind === 'round') { const R = 0.1 * cov.s + 0.02; return { x: cov.x - dx / l * R, z: cov.z - dz / l * R, top: cov.y + 0.95 * cov.s, face: Math.atan2(dx, dz) }; }
    const back = cov.kind === 'pine' ? 0.16 : 0.05;
    return { x: cov.x - f.x * back * cov.s, z: cov.z - f.z * back * cov.s };
  }

  toCover(r, x, z, cov) {
    const d = this.den(cov, x, z);
    this.overGround(r, x, z, d.x, d.z);
    if (d.top) r.steps.push({ type: 'climb', to: { fn: out => out.set(d.x, d.top, d.z) }, speed: 0.8, pitch: -Math.PI / 2, face: d.face, off: true });
    r.steps.push({ type: 'gone', off: true });
  }

  // Out of its cover, over the grass and the kerb, onto edge cell way.c.
  enter(r, way) {
    const c = way.c, K = this.kind(c), S = this.board.shape, [ox, oz] = way.o, d = this.den(way.cov, way.x, way.z);
    const O = (e, y, l = way.lat) => this.at(c, ox * e - oz * l, oz * e + ox * l, y);
    const start = d.top ? { fn: out => out.set(d.x, d.top, d.z) } : this.ground(d.x, d.z);
    r.yaw = d.top ? d.face + Math.PI : Math.atan2(way.x - d.x, way.z - d.z);
    if (d.top) { r.pitch = Math.PI / 2; r.steps.push({ type: 'climb', from: start, to: this.ground(d.x, d.z, 0.04), speed: 0.8, pitch: Math.PI / 2, face: d.face + Math.PI, off: true }); }
    else r.steps.push({ type: 'wait', dur: 0.1, from: start, off: true });
    this.overGround(r, d.x, d.z, way.x, way.z);
    // a look about from the edge of the cover before it trusts the open
    if (!r.follow) r.steps.splice(Math.min(4, r.steps.length), 0, { type: 'sit', dur: rand(0.5, 1.3), off: true });
    this.jump(r, K === WOOD && this.wild.gangplankOf(c) ? O(0.77, this.plankY(0.77), 0) : O(KERB_MID, KERB_TOP), 0.26, { h: 0.09, off: true, small: true });
    r.leg = { a: c, b: c, ka: K, kb: K };
    if (K === WOOD && this.wild.gangplankOf(c)) {
      r.steps.push({ type: 'run', to: O(0.5, this.plankY(0.5), 0) });
      this.jump(r, this.at(c, ox * 0.3, oz * 0.3, S.deckTop), 0.3, { via: O(0.62, 0.47, 0), small: true });
      r.lx = ox * 0.3; r.lz = oz * 0.3;
    } else if (K === WOOD) { this.jump(r, this.at(c, ox * 0.27, oz * 0.27, S.deckTop), 0.34, { via: O(0.55, 0.52) }); r.lx = ox * 0.27; r.lz = oz * 0.27; }
    else if (K === STONE) { const a = Math.atan2(ox, oz); this.jump(r, this.at(c, Math.sin(a) * RIM, Math.cos(a) * RIM, this.wild.roofY(RIM, a)), 0.42, { via: O(0.54, 0.72) }); r.lx = Math.sin(a) * RIM; r.lz = Math.cos(a) * RIM; }
    else { this.jump(r, this.at(c, ox * 0.38, oz * 0.38, 0), 0.28, { h: 0.06 }); r.lx = ox * 0.38; r.lz = oz * 0.38; }
    r.cell = c;
    r.trail.push(c);
  }

  // ---- making up its mind --------------------------------------------------------------------------------

  // Nothing queued: what next?
  think(r) {
    r.steps = []; r.k = 0; r.t = 0;
    if (r.cell < 0) { this.finish(r); return; }
    const g = GAIT[r.p];
    if (r.follow && !r.hurry) {
      // after the other, cell for cell, all the way home
      const l = r.follow, i = r.read - (l.base || 0), gone = !this.list.includes(l);
      if (i < l.trail.length) {
        const d = l.trail[Math.max(0, i)];
        r.read = Math.max(0, i) + (l.base || 0) + 1;
        if (d === r.cell) return this.think(r);
        if (this.neighbours(r.cell).includes(d)) { this.hop(r, d); return; }
        const next = this.firstStep(this.field(r, r.cell).prev, r.cell, d);
        if (next >= 0) { r.read--; this.hop(r, next); return; }
      }
      if (!gone && !l.out) { r.steps.push({ type: 'sit', dur: 0.25, low: true }); return; }
      r.out = true; r.follow = null; r.exit = l.exit && this.waysOff(l.exit.c).length ? l.exit : null;
    }
    for (;;) {
      if (r.out || !r.goals.length) break;
      const goal = r.goals[0];
      if (this.kind(goal.c) !== goal.k || this.landing(goal.c)) { r.goals.shift(); continue; }
      if (r.cell === goal.c) { r.goals.shift(); this.act(r); if (r.steps.length) return; continue; }
      const next = this.firstStep(this.field(r, r.cell).prev, r.cell, goal.c);
      if (next < 0) { r.goals.shift(); continue; }
      this.rest(r, g);
      this.hop(r, next);
      return;
    }
    if (!r.out) { r.out = true; r.exit = null; }
    if (!r.exit) r.exit = this.exitFrom(r, r.cell);
    if (!r.exit) { r.steps.push({ type: 'sit', dur: 1.5 }); return; }        // nowhere to go just now: it waits
    if (r.cell === r.exit.c) { this.leave(r, r.exit); return; }
    const next = this.firstStep(this.field(r, r.cell).prev, r.cell, r.exit.c);
    if (next < 0) { r.exit = null; r.steps.push({ type: 'sit', dur: 1 }); return; }
    this.rest(r, g);
    this.hop(r, next);
  }

  // Between dashes it stops dead, looks, and is off again at a pace of its own.
  rest(r, g) {
    if (r.hurry || r.chased || r.follow || Math.random() > g.pause) return;
    const up = Math.random() < 0.3;
    r.steps.push({ type: 'sit', dur: up ? rand(0.5, 1.3) : rand(0.15, 0.6), low: !up });
    r.pace = rand(...g.pace);
  }

  // It has come to a place it meant to visit.
  act(r) {
    const c = r.cell, k = this.kind(c);
    if (r.chased || r.follow) { this.walk(r, ...this.spot(c)); return; }
    if (r.p === WOOD) {
      if (k === WOOD && this.hasLamp(c) && !r.climbed && (r.lamp ?? sightings.chance('squirrel-lamp', 0.4))) { r.climbed = true; sightings.saw('squirrel-lamp'); this.lampSteps(r); return; }
      if (k !== STONE) this.walk(r, ...this.spot(c)); else this.round(r, Math.atan2(r.lx, r.lz) + rand(-1.6, 1.6));
      r.steps.push({ type: 'sit', dur: rand(0.9, 2.8), nibble: Math.random() < 0.45 });
      return;
    }
    if (k === STONE) this.round(r, Math.atan2(r.lx, r.lz) + rand(-1.8, 1.8)); else this.walk(r, ...this.spot(c));
    r.steps.push({ type: 'sit', dur: rand(1.4, 3), whistle: Math.random() < 0.4 });
    // a warm afternoon: it may stretch out flat on the sun-warmed slates for a good while
    const tod = this.board.world.tod.label;
    if (k === STONE && !r.basked && (tod === 'Afternoon' || tod === 'Golden hour') && sightings.chance('marmot-bask', 0.35)) { r.basked = true; sightings.saw('marmot-bask'); r.steps.push({ type: 'sit', dur: rand(5, 9), bask: true }); }
  }

  hasLamp(c) { const lp = this.board.st.lamp; return this.kind(c) === WOOD && lp.p[c] === WOOD && lp.post[c] >= 0.99; }

  // Up the lantern's post on the side the camera sees, a sit on top to look round, and back down head first.
  lampSteps(r) {
    const c = r.cell, b = this.board, S = b.shape, f = this.wild.towardCamera(), foot = b.st.lampPostAt(c), q = b.layout.posOf(c);
    const fx = foot.x - q.x, fz = foot.z - q.z;
    // the crook reaches in towards (-cos 30°, -sin 30°); climb a side across from it, facing the camera
    const sides = [[0.5, -SQ3 / 2], [-0.5, SQ3 / 2]];
    const [sx, sz] = sides[0][0] * f.x + sides[0][1] * f.z > sides[1][0] * f.x + sides[1][1] * f.z ? sides[0] : sides[1];
    const P = (d, y) => this.at(c, fx + sx * d, fz + sz * d, y), toward = Math.atan2(-sx, -sz), away = Math.atan2(sx, sz), top = S.deckTop + 0.345;
    this.walk(r, fx + sx * 0.1, fz + sz * 0.1);
    r.steps.push(
      { type: 'run', to: P(0.034, S.deckTop + 0.012), slow: 0.4, face: toward },
      { type: 'climb', to: P(0.034, top - 0.07), speed: 0.6, pitch: -Math.PI / 2, face: toward, lamp: true },
      { type: 'jump', to: P(0, top), dur: 0.3, h: 0.03, small: true, lamp: true },
      { type: 'sit', dur: rand(1.8, 3.4), face: Math.atan2(f.x, f.z) + rand(-0.6, 0.6), lamp: true },
      { type: 'jump', to: P(0.034, top - 0.06), dur: 0.26, h: 0.015, pitch: Math.PI / 2, face: away, small: true, lamp: true },
      { type: 'climb', to: P(0.034, S.deckTop + 0.03), speed: 0.75, pitch: Math.PI / 2, face: away, lamp: true },
      { type: 'run', to: P(0.1, S.deckTop), slow: 0.6 });
    r.lx = fx + sx * 0.1; r.lz = fz + sz * 0.1;
  }

  // ---- frights -------------------------------------------------------------------------------------------

  // Run for it: whatever it was about to do, it finishes the bound it is in and makes for the nearest cover.
  flee(r) {
    if (r.hurry) return;
    r.hurry = true; r.out = true; r.exit = null; r.goals = []; r.follow = null;
    r.nibble = false; r.scold = 0;
    r.steps = r.steps.filter((s, k) => k <= r.k || s.type !== 'sit');
    const st = r.steps[r.k];
    if (st && st.type === 'sit') st.dur = Math.min(st.dur, r.t + 0.08);
    if (st && st.off && r.steps.some(s => !s.off) && st.type !== 'gone') this.turnBack(r);       // still on the grass, coming: back it goes
  }

  // On the grass and no longer wanting the board: to cover from where it stands.
  turnBack(r) {
    const P = r.group.position, fa = this.fauna;
    r.steps = []; r.k = 0; r.t = 0; r.cell = -1; r.leg = null; r.out = true;
    fa.habitat();
    // the nearest hiding place with a clear run to it, else off out of sight
    let best = null, bd = 6;
    const n = this.wild.n;
    for (let row = 0; row < n; row++) for (const c of [row * n, row * n + n - 1]) for (const w of this.waysOff(c)) for (const cov of w.covers) {
      const d = Math.hypot(cov.x - P.x, cov.z - P.z), u = Math.max(0, d - 0.5 * cov.s) / (d || 1);
      if (d < bd && fa.line(P.x, P.z, P.x + (cov.x - P.x) * u, P.z + (cov.z - P.z) * u, k => k >= 0 && fa.hab.kind[k] === 1)) { bd = d; best = cov; }
    }
    if (best) this.toCover(r, P.x, P.z, best); else this.runOff(r, P.x, P.z, this.wayOut(P.x, P.z));
  }

  // The board changed where it stands or was going. It leaps, from exactly where it is, to the nearest place
  // that will hold it: out from under a piece coming down, or down to the stone if the boards have gone.
  upset(r) {
    const P = r.group.position, c = this.cellUnder(P.x, P.z);
    r.hurry = true; r.out = true; r.exit = null; r.goals = []; r.follow = null; r.nibble = false; r.scold = 0;
    if (c < 0) { this.turnBack(r); return; }                              // on the kerb or past it
    const L = this.board.layout, q = L.posOf(c), top = this.topOf(c, Math.hypot(P.x - q.x, P.z - q.z), Math.atan2(P.x - q.x, P.z - q.z));
    let d = c;
    if (this.landing(c)) {
      const open = this.neighbours(c).filter(j => !this.landing(j));
      const cost = j => { const t = L.posOf(j); return Math.hypot(t.x - P.x, t.z - P.z) + (this.kind(j) ? 0.6 : 0); };
      if (open.length) d = open.sort((i, j) => cost(i) - cost(j))[0];
    } else if (this.kind(c) && P.y < top - 0.03) P.y = top;                // the position jumped and a piece stands here now
    const t = L.posOf(d), K = this.kind(d), dx = P.x - t.x, dz = P.z - t.z, l = Math.hypot(dx, dz) || 1, was = this.wild.taken;
    for (const [k, v] of [...was]) if (v === r) was.delete(k);
    r.steps = []; r.k = 0; r.t = 0; r.air = true;
    const e = K === STONE ? RIM : K === WOOD ? 0.27 : 0.2, x = d === c && !K ? clamp(dx, -0.25, 0.25) : dx / l * e, z = d === c && !K ? clamp(dz, -0.25, 0.25) : dz / l * e;
    const y = K === STONE ? this.wild.roofY(RIM, Math.atan2(x, z)) : K === WOOD ? this.board.shape.deckTop : 0;
    const more = d === c ? { h: P.y > y + 0.1 ? 0.3 : 0.08 } : { via: this.between(c, d, 0.5, Math.max(y, P.y) + 0.16) };
    this.jump(r, this.at(d, x, z, y), d === c && P.y > y + 0.1 ? 0.46 : 0.24, { ...more, now: true });
    r.cell = d; r.lx = x; r.lz = z; r.leg = { a: d, b: d, ka: K, kb: K };
    if (!was.has(d)) was.set(d, r);
  }

  // A piece has landed on cell i, `q` its middle. Close by, they run; further off they stop and stare.
  disturb(i, q) {
    for (const r of [...this.list]) {
      const P = r.group.position, d = Math.hypot(P.x - q.x, P.z - q.z);
      if (d < 1.3) this.flee(r);
      else if (d < 4.5 && !r.hurry) { r.alertIn = 0.05 + d * 0.07; r.alertTo = { x: q.x, z: q.z }; }
    }
  }
  scatter() { for (const r of this.list) this.flee(r); }

  // Something in the way of the hand: a tap. It starts, and goes (fauna's reactions show it).
  startle(r) { r.squash = 1; this.flee(r); }

  // It is out of sight (or as good as).
  finish(r) {
    const i = this.list.indexOf(r);
    if (i >= 0) this.list.splice(i, 1);
    this.wild.root.remove(r.group);
    for (const [k, v] of [...this.wild.taken]) if (v === r) this.wild.taken.delete(k);
    r.done = true;
  }

  // ---- per frame -----------------------------------------------------------------------------------------

  update(dt, time) {
    for (const r of [...this.list]) this.move(r, dt, time);
  }

  move(r, dt, time) {
    const b = this.board, G = r.group, P = G.position, g = GAIT[r.p], full = this.wild.minScale(0.13);
    const leg = r.leg, st0 = r.steps[r.k];
    if (leg && !(st0 && st0.off) && (this.kind(leg.a) !== leg.ka || this.kind(leg.b) !== leg.kb)) this.upset(r);
    else if (leg && st0 && st0.off && !r.out && this.kind(leg.b) !== leg.kb) { r.hurry = true; this.turnBack(r); }   // the place it was coming to has changed
    let st = r.steps[r.k];
    if (!st) { this.think(r); if (r.done) return; st = r.steps[r.k]; if (!st) return; }
    r.t += dt;
    // a thud a way off: it stops where it is and looks
    if (r.alertIn > 0 && (r.alertIn -= dt) <= 0 && !r.hurry && (st.type === 'run' || st.type === 'sit')) {
      const to = Math.atan2(r.alertTo.x - P.x, r.alertTo.z - P.z);
      if (st.type === 'sit') { st.dur = Math.max(st.dur, r.t + 0.8); st.low = false; r.look = clamp(wrap(to - r.yaw), -1.3, 1.3); st.next = 0.9; r.nibble = false; st.nibble = false; } else if (r.k + 1 <= r.steps.length) r.steps.splice(r.k + 1, 0, { type: 'sit', dur: rand(0.5, 1), lookTo: to, off: st.off });
    }
    if (st.type === 'gone') {
      // beyond the edge of the screen, unless the view has moved: then on it goes
      if (st.beyond && !this.fauna.hidden(P.x, P.y, P.z, 0.15) && (r.tries = (r.tries || 0) + 1) < 5) { this.turnBack(r); return; }
      this.finish(r); return;
    }
    if (st.type === 'wait') { G.visible = false; if (st.from) st.from.fn(P); if (r.t >= st.dur) { r.k++; r.t = 0; } return; }
    G.visible = true;
    const quick = r.hurry || r.chased || r.follow;
    let pose = 'run', u = 0, pitch = st.pitch ?? 0, up = 0, long = 0;
    if (st.type === 'run' || st.type === 'climb') {
      if (!st.start) { st.start = P.clone(); st.start.y -= r.up || 0; r.gone = 0; if (st.from) { st.from.fn(st.start); P.copy(st.start); } }
      const to = st.to.fn(_b), flat = Math.hypot(to.x - st.start.x, to.z - st.start.z), dist = Math.max(0.001, st.type === 'climb' ? st.start.distanceTo(to) : Math.hypot(flat, to.y - st.start.y));
      const next = r.steps[r.k + 1], stop = next && next.type === 'sit' && dist - r.gone < 0.09;
      let want = st.type === 'climb' ? st.speed * (quick ? 1.9 : 0.75 + 0.5 * Math.abs(Math.sin(r.gone * 26))) : (r.hurry ? g.flee : quick ? g.flee * 0.72 : r.pace) * (st.slow || 1);
      if (stop) want *= 0.5;
      r.v += (want - r.v) * Math.min(1, dt * (want > r.v ? 9 : 14));
      r.gone += Math.max(0.05, r.v) * dt;
      u = clamp(r.gone / dist, 0, 1);
      P.lerpVectors(st.start, to, u);
      if (st.type === 'run') {
        // in bounds: up and out, stretched, nose up; down, gathered, nose down
        const stride = g.bound * (0.7 + 0.45 * r.v);
        r.phase = (r.phase + (r.v * dt) / stride) % 1;
        const a = r.phase * Math.PI, e = Math.min(1, r.v / 1.1);
        up = Math.sin(a) * g.hop * (0.4 + 0.75 * r.v);
        long = (Math.sin(a) - 0.45) * g.stretch * e;
        pitch = -Math.cos(a) * g.buck * e;
        r.roll += ((r.p === STONE ? Math.sin(r.phase * Math.PI * 2) * 0.12 * e : 0) - r.roll) * Math.min(1, dt * 14);
        if (flat > 1e-4) pitch -= Math.atan2(to.y - st.start.y, flat) * 0.8;
      }
      if (st.face == null && flat > 0.004) r.yaw += wrap(Math.atan2(to.x - st.start.x, to.z - st.start.z) - r.yaw) * Math.min(1, dt * 15);
    } else if (st.type === 'jump') {
      if (!st.start) { st.start = P.clone(); st.start.y -= r.up || 0; }
      const to = st.to.fn(_b), dur = st.now ? st.dur : st.dur / (quick ? 1.5 : 1), gather = st.now || st.small || quick ? 0 : 0.1;   // it gathers itself for a real leap
      u = clamp((r.t - gather) / dur, 0, 1);
      _w.copy(P);
      if (st.via) bez(P, st.start, st.via.fn(_a), to, u); else { P.lerpVectors(st.start, to, u); P.y += st.h * 4 * u * (1 - u); }
      const flat = Math.hypot(to.x - st.start.x, to.z - st.start.z);
      if (st.face == null && flat > 0.02) r.yaw += wrap(Math.atan2(to.x - st.start.x, to.z - st.start.z) - r.yaw) * Math.min(1, dt * 18);
      if (u <= 0) { pose = 'crouch'; r.v = 0; } else {
        pose = 'leap'; long = 0.2 * Math.sin(u * Math.PI);
        if (st.pitch == null && dt > 0) { _c.subVectors(P, _w); pitch = clamp(-Math.atan2(_c.y, Math.hypot(_c.x, _c.z) + 1e-5), -1.1, 1.1) * 0.75; }
      }
      if (u >= 1 && !st.small) r.squash = Math.max(r.squash, 0.7);         // it lands and gives at the knees
      r.v = Math.max(r.v, u > 0 ? flat / dur * 0.7 : 0);
    } else if (st.type === 'sit') {
      if (!st.start) { st.start = P.clone(); st.start.y -= r.up || 0; }
      u = clamp(r.t / st.dur, 0, 1); r.v = 0;
      P.copy(st.start);
      pose = st.bask ? 'bask' : st.low ? 'low' : 'sit';
      if (st.whistle && !st.whistled && r.t > 0.4) { st.whistled = true; b.sound('whistle'); }
      if (st.next == null) { st.next = st.lookTo != null ? 1.2 : 0.25; if (st.lookTo != null) r.look = clamp(wrap(st.lookTo - r.yaw), -1.3, 1.3); }
      st.next -= dt;
      if (st.next <= 0) { r.look = st.bask ? rand(-0.3, 0.3) : rand(-1.1, 1.1); r.lookUp = rand(-0.15, 0.15); st.next = st.bask ? rand(1.5, 3) : rand(0.3, 1.1); }
      if (r.p === WOOD) this.sits(r, st, dt, time);
      r.phase = 0;
    }
    if (st.face != null) r.yaw += wrap(st.face - r.yaw) * Math.min(1, dt * 18);
    r.up = up; P.y += up;
    // nose up a post or a trunk, nose down coming back; tipping with each bound along the flat
    r.pitch += (pitch - r.pitch) * Math.min(1, dt * (st.type === 'jump' ? 16 : st.type === 'run' ? 24 : 14));
    if (st.type !== 'run') r.roll *= Math.exp(-dt * 10);
    r.squash *= Math.exp(-dt * 11);
    // sitting up on the haunches, flat to the boards between dashes, stretched out basking, or bounding along
    const rear = pose === 'sit' ? (r.p === WOOD ? -0.7 : -0.95) : pose === 'bask' ? 0.08 : pose === 'leap' ? -0.12 : pose === 'crouch' ? 0.16 : pose === 'low' ? -0.06 : 0;
    r.torso.rotation.x += (rear - r.torso.rotation.x) * Math.min(1, dt * 12);
    r.head.rotation.x = pose === 'bask' ? 0.25 : -r.torso.rotation.x * 0.8 - (st.type === 'climb' ? 0.3 : r.pitch * 0.6) + (r.nibble ? 0.18 * Math.max(0, Math.sin(time * 26)) : pose === 'sit' || pose === 'low' ? r.lookUp : 0);
    const turn = (pose === 'sit' || pose === 'bask' || pose === 'low' ? r.look * (pose === 'low' ? 0.6 : 1) : 0) - r.head.rotation.y;
    r.head.rotation.y += turn * Math.min(1, dt * 16);                      // quick glances, each held a while
    // the plume follows a beat behind the body, streams out along a leap, and flicks while it sits (hard, when it scolds)
    const flick = r.scold > 0 ? 0.45 * Math.sin(time * 30) : 0, breath = Math.sin(time * 5 + r.pace * 9);
    const tail = r.p === WOOD ? (pose === 'sit' || pose === 'low' ? 0.1 * breath + (Math.sin(time * 1.7 + r.pace * 7) > 0.9 ? 0.4 : 0) + flick - (pose === 'low' ? 0.15 : 0) : pose === 'leap' ? -0.95 : pose === 'crouch' ? -0.2 : -0.5 - r.pitch * 0.9)
      : (pose === 'sit' ? 0.25 * breath : pose === 'bask' ? 0.05 : 0.14 * Math.sin(r.phase * Math.PI * 2));
    r.tail.rotation.x += (tail - r.tail.rotation.x) * Math.min(1, dt * (r.scold > 0 ? 30 : 11));
    const low = pose === 'bask' ? 0.82 : pose === 'crouch' ? 0.8 : pose === 'low' ? 0.93 : 1, idle = pose === 'sit' ? 1 + 0.02 * breath : 1, sq = 1 - 0.28 * r.squash;
    G.scale.set(full * (1 + 0.14 * r.squash), full * low * idle * sq, full * (1 + long + 0.08 * r.squash));
    r.legs.scale.z = 1 + long * 1.6;                                       // the feet reach out and gather with each bound
    G.rotation.set(r.pitch, r.yaw, r.roll);
    // any bird it blunders into thinks better of staying
    if (st.type !== 'sit') for (const bd of this.wild.birds) if (bd.state === 'perch' && !bd.sp.high) { const Q = bd.group.position; if (Math.hypot(Q.x - P.x, Q.z - P.z) < 0.32 && Math.abs(Q.y - P.y) < 0.3) this.wild.takeOff(bd, true); }
    if (u >= 1) { r.k++; r.t = 0; r.nibble = false; r.scold = 0; }
  }

  // While a squirrel sits it may nibble at something it found, and it scolds a bird that lands too close:
  // a small bird thinks better of it; a crow or a magpie sends the squirrel off instead.
  sits(r, st, dt) {
    if (st.nibble && r.t > 0.3 && r.t < st.dur - 0.2) {
      r.nibble = true;
      if (Math.random() < dt * 3) this.crumbs(r);
    } else r.nibble = false;
    if (r.scold > 0) {
      r.scold -= dt;
      if (r.scoldAt && !r.scoldAt.done && r.scold < 0.9) {
        r.scoldAt.done = true;
        const bd = r.scoldAt.bird;
        if (bd.sp.high) { r.scold = 0; this.flee(r); } else if (this.wild.birds.includes(bd) && bd.state === 'perch') this.wild.takeOff(bd, true);
      }
      return;
    }
    if (st.scolded || r.follow || r.hurry || st.off) return;
    const P = r.group.position;
    for (const bd of this.wild.birds) {
      if (bd.state !== 'perch' || bd.t < 0.6) continue;
      const Q = bd.group.position;
      if (Math.hypot(Q.x - P.x, Q.z - P.z) < 0.85 && Math.abs(Q.y - P.y) < 0.35) {
        st.scolded = true;
        r.scold = 1.5; r.scoldAt = { bird: bd };
        r.look = wrap(Math.atan2(Q.x - P.x, Q.z - P.z) - r.yaw);
        this.board.sound('chatter');
        sightings.saw('squirrel-scold');
        st.dur = Math.max(st.dur, r.t + 1.7);
        return;
      }
    }
  }

  crumbs(r) {
    const P = r.group.position, a = r.yaw;
    this.board.fx.emit(P.x + Math.sin(a) * 0.03, P.y + 0.06, P.z + Math.cos(a) * 0.03, { vx: rand(-0.15, 0.15), vy: 0.25, vz: rand(-0.15, 0.15), color: pick([0x8a6a3e, 0xb08a52]), size: 1, life: 0.5, gravity: 2.2 });
  }

  state() {
    return this.list.map(r => { const st = r.steps[r.k] || {}; return { p: r.p, cell: r.cell, step: r.k, of: r.steps.length, type: st.type, off: !!st.off, lamp: !!st.lamp, out: r.out, hurry: r.hurry, pitch: +r.pitch.toFixed(2), scale: +r.group.scale.x.toFixed(3), visible: r.group.visible, follower: !!r.follow, x: r.group.position.x, y: r.group.position.y, z: r.group.position.z }; });
  }
}
