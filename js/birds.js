// Birds of the gorge that come down to the board: on its rails and walls while it is still bare, and on
// the decks, towers and cranes as they go up.
//   • they fly the way small birds do: a burst of wingbeats, wings shut, a dip, another burst; crows row
//     along steadily, an owl glides. They lean into turns, climb nose up, flare to land and settle;
//   • a visit is several stops, not one: a hop, a peck, a preen, a song, a flit to the next piece;
//   • they notice things. A piece coming down beside one sends it up, and it may well come back to
//     another perch; further off, heads go down and turn to look, the nearest first; and when one goes
//     up in a fright its neighbours go with it.
// Every way in and out starts and ends beyond the edge of the screen, over whatever stands between.

import THREE from './three.js';
import { part, merge, box, clamp } from './geo.js';
import { WOOD, STONE } from './hex.js';
import { KERB } from './world.js';
import { sightings } from './sightings.js';

const TAU = Math.PI * 2, SIXTH = Math.PI / 3;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = list => list[Math.floor(Math.random() * list.length)];
const pickW = (list, w = s => s.w) => { let t = 0; for (const s of list) t += w(s); let r = Math.random() * t; for (const s of list) { r -= w(s); if (r <= 0) return s; } return list[list.length - 1]; };
const smooth = t => t * t * (3 - 2 * t);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (v, to, rate, dt) => v + (to - v) * Math.min(1, dt * rate);

// Plain colours only: nothing here may read as the Woodsman's red or the Mason's blue.
//   v: cruising speed, beat: wingbeats a second, bound: how far it dips between bursts (0: it rows on
//   steadily), flock: how many may come together, song: how readily it sings, nerve: how bold it is
const BIRDS = [
  { name: 'sparrow', w: 4, scale: 1, v: 3.1, beat: 11, bound: 0.05, flock: 4, song: 1, nerve: 0.55, body: 0x8a6440, belly: 0xd9c7a4, head: 0x6b4a2e, cheek: 0xcdb894, wing: 0x6e4f33, tail: 0x5a3f28, beak: 0xd6b46a },
  { name: 'chickadee', w: 3, scale: 0.92, v: 3, beat: 12, bound: 0.07, flock: 3, song: 1.4, nerve: 0.75, body: 0x8e9297, belly: 0xe8e0cc, head: 0x1f1f22, cheek: 0xf2f0ea, wing: 0x6f7378, tail: 0x5e6266, beak: 0x2a2a2a },
  { name: 'goldfinch', w: 2.4, scale: 0.9, v: 3, beat: 11, bound: 0.1, flock: 4, song: 1.6, nerve: 0.35, body: 0xe2bd38, belly: 0xefd665, head: 0x26241f, cheek: 0xe2bd38, wing: 0x2b2a26, tail: 0x2b2a26, beak: 0xe0a060 },
  { name: 'crow', w: 1.2, scale: 1.45, v: 2.6, beat: 3.6, bound: 0, flock: 2, song: 0.7, nerve: 0.85, body: 0x2a2c33, belly: 0x30333a, head: 0x24262c, cheek: 0x24262c, wing: 0x1f2126, tail: 0x1f2126, beak: 0x17181c, high: true, walks: true },
  // a wren: small, round and brown, its tail cocked straight up, and loud for its size
  { name: 'wren', w: 2, scale: 0.78, v: 3, beat: 15, bound: 0, flock: 1, song: 2.4, nerve: 0.5, body: 0x7a5a3a, belly: 0xc9ad86, head: 0x6e5034, cheek: 0xd9c6a2, wing: 0x5e4630, tail: 0x5a4230, beak: 0x3a3028, cocked: true },
  // the rare ones, which come by their own rules (w 0: never picked at random)
  { name: 'woodpecker', w: 0, scale: 1.05, v: 2.9, beat: 8, bound: 0.15, flock: 1, song: 0, nerve: 0.4, body: 0x26262b, belly: 0xe9e3d4, head: 0x232327, cheek: 0xf0eadc, wing: 0x2c2c31, tail: 0x1f1f23, beak: 0x55524c, cling: true, bars: 0xe9e3d4 },
  { name: 'magpie', w: 0, scale: 1.3, v: 2.6, beat: 7, bound: 0, flock: 1, song: 0.6, nerve: 0.7, body: 0x1d1f24, belly: 0xeeeae1, head: 0x1a1c20, cheek: 0x1a1c20, wing: 0x22252b, tail: 0x1b2420, beak: 0x15161a, long: true, bars: 0xeeeae1, walks: true },
  { name: 'owl', w: 0, scale: 1.4, v: 1.9, beat: 2.6, bound: 0, flock: 1, song: 0, nerve: 0.95, body: 0x7f6d55, belly: 0xc7b592, head: 0x7a6850, cheek: 0xd8caa8, wing: 0x6c5b45, tail: 0x5f503c, beak: 0x4a3e30, owl: true, high: true },
];
const BIRD = Object.fromEntries(BIRDS.map(b => [b.name, b]));
const SHUT = -1.4;                          // a wing folded down against its side

// An owl sits upright: a tall body, a big round head with a pale face, and eyes that catch the light.
function owlGeometry(sp) {
  return {
    body: merge([
      part(box(0.062, 0.078, 0.056), { color: sp.body, at: [0, 0.05, -0.004] }),
      part(box(0.05, 0.06, 0.012), { color: sp.belly, at: [0, 0.046, 0.026] }),
      part(box(0.01, 0.012, 0.012), { color: 0x4a3e30, at: [-0.014, 0.006, 0.014] }),
      part(box(0.01, 0.012, 0.012), { color: 0x4a3e30, at: [0.014, 0.006, 0.014] }),
    ]),
    tail: part(box(0.04, 0.03, 0.014), { color: sp.tail, at: [0, -0.004, -0.008], rot: [-0.3, 0, 0] }), tailAt: [0, 0.022, -0.026],
    head: merge([                                                       // pivot at the neck, which turns a long way
      part(box(0.06, 0.05, 0.052), { color: sp.head, at: [0, 0.028, 0] }),
      part(box(0.05, 0.036, 0.006), { color: sp.cheek, at: [0, 0.026, 0.027] }),
      part(box(0.012, 0.012, 0.004), { color: 0xe8b84a, at: [-0.012, 0.03, 0.031] }),
      part(box(0.012, 0.012, 0.004), { color: 0xe8b84a, at: [0.012, 0.03, 0.031] }),
      part(box(0.006, 0.006, 0.004), { color: 0x1a1612, at: [-0.012, 0.03, 0.0335] }),
      part(box(0.006, 0.006, 0.004), { color: 0x1a1612, at: [0.012, 0.03, 0.0335] }),
      part(box(0.008, 0.012, 0.006), { color: sp.beak, at: [0, 0.018, 0.031] }),
      part(box(0.012, 0.014, 0.01), { color: sp.wing, at: [-0.02, 0.058, 0.004], rot: [0, 0, 0.3] }),
      part(box(0.012, 0.014, 0.01), { color: sp.wing, at: [0.02, 0.058, 0.004], rot: [0, 0, -0.3] }),
    ]),
    wing: merge([part(box(0.05, 0.01, 0.06), { color: sp.wing, at: [0.025, 0, -0.008] }), part(box(0.034, 0.008, 0.046), { color: sp.tail, at: [0.064, 0, -0.012] })]),
  };
}

function birdGeometry(sp) {
  if (sp.owl) return owlGeometry(sp);
  return {
    // facing +z, feet at the origin
    body: merge([
      part(box(0.05, 0.045, 0.075), { color: sp.body, at: [0, 0.042, 0.001] }),
      part(box(0.034, 0.03, 0.024), { color: sp.body, at: [0, 0.046, -0.044] }),
      part(box(0.044, 0.02, 0.06), { color: sp.belly, at: [0, 0.027, 0.008] }),
      part(box(0.036, 0.024, 0.01), { color: sp.belly, at: [0, 0.04, 0.041] }),
      part(box(0.008, 0.022, 0.008), { color: 0x3a3028, at: [-0.012, 0.011, 0.004] }),
      part(box(0.008, 0.022, 0.008), { color: 0x3a3028, at: [0.012, 0.011, 0.004] }),
    ]),
    // from the rump, which flicks it
    tail: sp.cocked ? part(box(0.024, 0.05, 0.012), { color: sp.tail, at: [0, 0.026, -0.004], rot: [-0.25, 0, 0] })
      : sp.long ? part(box(0.026, 0.01, 0.1), { color: sp.tail, at: [0, -0.008, -0.045], rot: [0.22, 0, 0] })
      : part(box(0.03, 0.011, 0.046), { color: sp.tail, at: [0, -0.003, -0.018], rot: [0.32, 0, 0] }),
    tailAt: [0, 0.054, -0.048],
    head: merge([                                                       // pivot at the neck
      part(box(0.04, 0.038, 0.04), { color: sp.head, at: [0, 0.014, 0.01] }),
      part(box(0.042, 0.014, 0.03), { color: sp.cheek, at: [0, 0.006, 0.012] }),
      part(box(0.012, 0.01, 0.02), { color: sp.beak, at: [0, 0.01, 0.038] }),
    ]),
    // out along +x from the shoulder (a pale bar across it on the pied birds), narrowing to the tip
    wing: merge([
      part(box(0.036, 0.008, 0.058), { color: sp.wing, at: [0.018, 0, -0.006] }),
      part(box(0.026, 0.007, 0.042), { color: sp.wing, at: [0.047, 0, -0.012] }),
      ...(sp.bars ? [part(box(0.05, 0.009, 0.012), { color: sp.bars, at: [0.026, 0.001, 0.012] })] : []),
    ]),
  };
}

const _p = new THREE.Vector3(), _q = new THREE.Vector3(), _t = new THREE.Vector3();
const cubic = (out, [a, b, c, d], t) => {
  const u = 1 - t, A = u * u * u, B = 3 * u * u * t, C = 3 * u * t * t, D = t * t * t;
  return out.set(A * a.x + B * b.x + C * c.x + D * d.x, A * a.y + B * b.y + C * c.y + D * d.y, A * a.z + B * b.z + C * c.z + D * d.z);
};
const STEPS = 28;

export class Birds {
  constructor(wild) {
    this.wild = wild;
    this.list = [];
    this.geo = Object.fromEntries(BIRDS.map(sp => [sp.name, birdGeometry(sp)]));
  }

  build() { this.list = []; this.rails = null; this.next = rand(2.5, 6); this.since = 9; this.sung = 9; }
  drop() { for (const bd of this.list) this.wild.root.remove(bd.group); this.list = []; }

  get board() { return this.wild.board; }
  get fauna() { return this.wild.board.fauna; }

  // How far into the night it is: 0 by day, 1 once it is properly dark.
  nightness() { return clamp((this.board.world.tod.lamp - 0.7) / 0.9, 0, 1); }

  // ---- perches ---------------------------------------------------------------------------------------
  // Each is { cell, kind, local: [x, y, z] } on a piece, or { kind, at: [x, y, z] } on the board's rails.
  //   ground: flat enough to hop about on, room: how far from the spot, w: how good a perch it is

  // The timber kerbs, the Mason's battlements, and the posts at the corners: there from the first move.
  railPerches() {
    if (this.rails) return this.rails;
    const b = this.board, n = this.wild.n, out = [];
    const top = KERB.top + KERB.capH;
    for (const side of ['near', 'far', 'up', 'down']) {
      const line = b.edgeLine(side), [x0, z0] = line(0), [x1, z1] = line(1), l = Math.hypot(x1 - x0, z1 - z0), along = [(x1 - x0) / l, (z1 - z0) / l];
      const o = b.outward[side];
      const face = () => Math.atan2(-o[0], -o[1]) + rand(-0.9, 0.9);
      if (b.merlons[side]) b.merlons[side].forEach((at, k) => out.push({ key: `${side}${k}`, cell: -1, side, kind: 'rail', ground: true, w: 1, room: 0.09, along, at, face: face() }));
      else for (let k = 0; k < n; k++) {
        const [x, z] = line((k + 0.5 + rand(-0.3, 0.3)) / n);
        out.push({ key: `${side}${k}`, cell: -1, side, kind: 'rail', ground: true, w: 1, room: 0.16, along, at: [x, top, z], face: face() });
      }
    }
    b.lanterns.forEach(({ post }, k) => out.push({ key: `post${k}`, cell: -1, kind: 'post top', high: true, w: 1.6, room: 0, at: [post.position.x, 1.155, post.position.z] }));
    (b.banners || []).forEach((bn, k) => out.push({ key: `pole${k}`, cell: -1, kind: 'pole', high: true, w: 1.2, room: 0, at: [bn.pole.position.x, 1.575, bn.pole.position.z], pole: bn.pole }));
    return (this.rails = out);
  }

  // Free for bird `bd` to land on: standing still, and no other visitor on it.
  open(i, bd) { const w = this.wild, t = w.taken.get(i); return !!w.board.cells[i] && w.clock - w.placedAt[i] > 3 && (!t || t === bd); }

  // Where a bird can land: the corners and boards of a deck, tower roofs, the cranes, hoists and nests,
  // and the rails round the board.
  perches(bd = null) {
    const w = this.wild, b = this.board, S = b.shape, N = w.n * w.n, cells = b.cells, out = [];
    const f = w.towardCamera();
    for (let i = 0; i < N; i++) {
      if (!this.open(i, bd)) continue;
      if (cells[i] === WOOD) {
        // the deck's corners, away from the lantern (which stands between corners 0 and 1)
        for (let k = 2; k < 6; k++) { const [x, z] = w.corner(k, 0.32); out.push({ cell: i, kind: 'corner', ground: true, w: 0.4, room: 0.045, local: [x, S.deckTop, z] }); }
        // on the boards, clear of the lantern (front right) and of a crane's mast and crew
        const crane = w.craneOn(WOOD, i), [x, z] = crane ? w.deck(rand(-0.16, -0.04), rand(0.12, 0.2)) : w.deck(rand(-0.1, 0.06), rand(-0.1, 0.05));
        out.push({ cell: i, kind: 'plank', ground: true, w: 1.6, room: crane ? 0.04 : 0.15, local: [x, S.deckTop, z] });
      } else if (!w.craneOn(STONE, i)) {
        for (let k = 0; k < 6; k++) {
          const a = k * SIXTH + Math.PI / 6, dx = Math.sin(a), dz = Math.cos(a);
          if (dx * f.x + dz * f.z < -0.3) continue;     // behind the finial: out of sight
          const r = 0.25;
          out.push({ cell: i, kind: 'roof', ground: true, w: 0.6, room: 0.035, local: [dx * r, w.roofY(r, a), dz * r], face: a });
        }
      }
    }
    for (const p of [WOOD, STONE]) for (const c of b.st.cranes.pool[p]) {
      if (!c.on || c.s < 1 || !this.open(c.hub, bd)) continue;
      const nest = w.nests.find(n => n.c === c && n.s >= 1);
      // on the nest itself; once the chicks are out, on its rim, facing in to feed them
      if (nest) out.push(nest.hatched ? { cell: c.hub, kind: 'nest', w: 6, room: 0, parent: nest.mesh, local: [0.036, 0.026, -0.022], face: Math.atan2(-0.036, 0.022) + this.spotYaw({ parent: nest.mesh }), crane: c, high: true, feed: true }
        : { cell: c.hub, kind: 'nest', w: 5, room: 0, parent: nest.mesh, local: [0, 0.018, 0], crane: c, high: true });
      if (p === WOOD) {
        out.push({ cell: c.hub, kind: 'crane', w: 1.6, room: 0, parent: c.jib, local: [-0.105, 0.052, 0], crane: c, high: true });
        out.push({ cell: c.hub, kind: 'crane', w: 1.4, room: 0, parent: c.jib, local: [0.2, 0.064, 0], crane: c, high: true });
      } else out.push({ cell: c.hub, kind: 'crane', w: 2.4, room: 0, parent: c.frame, local: [0, 0.512, 0], crane: c, high: true });
    }
    for (const s of this.railPerches()) { const t = w.taken.get(s.key); if ((!t || t === bd) && this.spotValid(s)) out.push(s); }
    return out;
  }

  spotPos(s, out) {
    if (s.at) return out.set(s.at[0], s.at[1], s.at[2]);
    if (s.parent) { s.parent.updateWorldMatrix(true, false); return s.parent.localToWorld(out.set(s.local[0], s.local[1], s.local[2])); }
    return this.wild.cellPoint(s.cell, s.local[0], s.local[1], s.local[2], out);
  }

  // The way a perch faces, for a bird riding a turning crane.
  spotYaw(s) { if (!s.parent) return 0; const e = s.parent.matrixWorld.elements; return Math.atan2(e[8], e[10]); }

  spotValid(s) {
    if (s.at) return !s.pole || s.pole.visible;
    const b = this.board;
    if (!b.cells[s.cell]) return false;
    if (s.crane) { const c = s.crane; if (!c.on || c.s < 1 || c.hub !== s.cell) return false; }
    return true;
  }
  take(bd, s) { this.free(bd); bd.spot = s; this.wild.taken.set(s.key ?? s.cell, bd); }
  free(bd) { const s = bd.spot, t = this.wild.taken; if (s && t.get(s.key ?? s.cell) === bd) t.delete(s.key ?? s.cell); }

  // How much a perch is worth to someone looking on: little if it is off the screen.
  seen(s) { this.spotPos(s, _p); return this.fauna.inView(_p.x, _p.y, _p.z, 0.1, 6, false) ? 1 : this.fauna.stage.zoomed ? 0.04 : 0.4; }

  // ---- ways through the air ------------------------------------------------------------------------------

  // The top of whatever stands at (x, z).
  topAt(x, z) {
    const w = this.wild, b = this.board, i = w.runs.cellUnder(x, z);
    if (i < 0) return Math.max(b.world.heightAt(x, z), this.fauna.canopyAt(x, z)) + 0.12;
    const K = b.cells[i], S = b.shape;
    if (!K) return 0.05;
    return (b.lift[i] || 0) + (w.craneOn(K, i) ? 1.05 : K === STONE ? S.roofBase + S.roofH + 0.05 : S.deckTop + (w.hasLamp(i) ? 0.3 : 0.05));
  }

  // How far a path dips into things on its way (0: clear), leaving out what it starts from and ends on.
  snags(pts) {
    let bad = 0; const a = pts[0], d = pts[3];
    for (let k = 1; k < 24; k++) {
      cubic(_t, pts, k / 24);
      if (Math.hypot(_t.x - a.x, _t.z - a.z) < 0.3 || Math.hypot(_t.x - d.x, _t.z - d.z) < 0.3) continue;
      bad += Math.max(0, this.topAt(_t.x, _t.z) - _t.y);
    }
    return bad;
  }

  path(pts, land) {
    const at = new Float32Array(STEPS + 1); let len = 0;
    cubic(_p, pts, 0);
    for (let k = 1; k <= STEPS; k++) { cubic(_q, pts, k / STEPS); len += _q.distanceTo(_p); _p.copy(_q); at[k] = len; }
    return { pts, at, len, s: 0, land, v: land && !land.flit ? 3 : 0.6, beat: Math.random() * TAU, phase: Math.random() };
  }
  along(F, s, out) {
    s = clamp(s, 0, F.len); let k = 1; while (k < STEPS && F.at[k] < s) k++;
    const a = F.at[k - 1], b = F.at[k];
    return cubic(out, F.pts, (k - 1 + (b > a ? (s - a) / (b - a) : 0)) / STEPS);
  }

  // In from beyond the screen: a long slanting curve that comes over the rooftops and drops to the perch.
  wayIn(to, heading = null) {
    let best = null, bw = 1e9;
    for (let k = 0; k < 9; k++) {
      const p = heading && k < 5 ? this.entryAt(to, heading + rand(-0.35, 0.35)) : this.fauna.skyEntry(to.x, to.y, to.z);
      if (!p) continue;
      const dx = to.x - p.x, dz = to.z - p.z, d = Math.hypot(dx, dz) || 1, side = rand(-0.28, 0.28) * d;
      const p1 = { x: p.x + dx * 0.5 - (dz / d) * side, y: Math.max(to.y + 1.1, p.y - (p.y - to.y) * 0.7), z: p.z + dz * 0.5 + (dx / d) * side };
      const ex = to.x - p1.x, ez = to.z - p1.z, e = Math.hypot(ex, ez) || 1;
      const pts = [p, p1, { x: to.x - (ex / e) * 1.1, y: to.y + 0.42, z: to.z - (ez / e) * 1.1 }, { x: to.x, y: to.y, z: to.z }];
      const w = this.snags(pts) + d * 0.002;
      if (w < bw) { bw = w; best = pts; if (w < 0.05) break; }
    }
    return best;
  }
  entryAt(to, a) {
    for (let d = 7; d < 30; d += 0.8) { const p = { x: to.x + Math.sin(a) * d, y: to.y + 2.8 + d * 0.1, z: to.z + Math.cos(a) * d }; if (this.fauna.hidden(p.x, p.y, p.z, 0.2)) return p; }
    return null;
  }

  // Up and away, out of sight: leaning away from `from` if something gave it a fright.
  wayOut(P, yaw, from = null) {
    let best = null, bw = 1e9;
    const away = from ? Math.atan2(P.x - from.x, P.z - from.z) : yaw;
    for (let k = 0; k < 10; k++) {
      const a = away + rand(-0.5, 0.5) * (1 + k * 0.35), end = this.fauna.skyExit(P.x, P.y, P.z, a);
      const dx = Math.sin(a), dz = Math.cos(a);
      const pts = [P.clone(), { x: P.x + dx * 0.5, y: P.y + 0.6, z: P.z + dz * 0.5 }, { x: P.x + dx * 2.6, y: P.y + 1.7, z: P.z + dz * 2.6 }, end];
      const w = this.snags(pts) + k * 0.01;
      if (!best || w < bw) { bw = w; best = pts; if (w < 0.05) break; }
    }
    return best;
  }

  // A short hop through the air to another perch.
  wayOver(a, b) {
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 0.01, side = rand(-0.18, 0.18) * d;
    let best = null, bw = 1e9;
    for (const h of [0.16, 0.34, 0.6, 0.95]) {
      const up = Math.max(a.y, b.y) + h * Math.min(1, 0.4 + d * 0.4);
      const pts = [a.clone(), { x: a.x + dx * 0.25 - (dz / d) * side, y: up, z: a.z + dz * 0.25 + (dx / d) * side }, { x: a.x + dx * 0.75 - (dz / d) * side, y: up, z: a.z + dz * 0.75 + (dx / d) * side }, { x: b.x, y: b.y, z: b.z }];
      const w = this.snags(pts);
      if (!best || w < bw) { bw = w; best = pts; }
      if (w < 0.03) break;
    }
    return best;
  }

  // ---- coming ------------------------------------------------------------------------------------------

  spawn() {
    const w = this.wild, night = this.nightness();
    if (this.list.length >= 3 + Math.floor(w.n / 4)) return false;
    const spots = this.perches();
    if (!spots.length) return false;
    // the rare ones first: an owl after dark, by day a woodpecker on a stilt or a magpie at a lantern
    if (night > 0.6 && !this.list.some(b => b.sp.owl) && sightings.chance('owl', 0.45, 1)) { if (this.spawnOwl(spots)) return true; }
    if (night > 0.6 && Math.random() < 0.8) return false;          // few small birds about at night
    if (night < 0.35 && sightings.chance('woodpecker', 0.05, 2) && this.spawnWoodpecker()) return true;
    if (night < 0.35 && sightings.chance('magpie', 0.04, 3) && this.spawnMagpie()) return true;
    const sp = pickW(BIRDS.filter(b => b.w > 0));
    const first = this.choose(sp, spots);
    if (!first) return false;
    // more of its kind behind it, down on whatever is near
    const many = Math.random() < 0.55 ? 1 + Math.floor(Math.random() * sp.flock) : 1, heading = Math.random() * TAU, flock = { list: [], v: 1 };
    this.spotPos(first, _q); const at = _q.clone();
    const got = this.add(sp, first, { heading, flock });
    if (!got) return false;
    for (let k = 1; k < many; k++) {
      const near = this.perches().filter(s => !s.parent && s.kind !== 'pole' && this.spotPos(s, _p).distanceTo(at) < 2.4);
      const s = near.length && this.choose(sp, near);
      if (s) this.add(sp, s, { heading, flock, delay: k * rand(0.18, 0.5) });
    }
    return true;
  }

  // The kind of perch first (pieces before rails, once there are some), then the best of them.
  choose(sp, spots) {
    // crows keep to the high places (never a nest); the small birds like a crane too
    let pool = spots.filter(s => sp.high ? (s.high || s.kind === 'roof') && s.kind !== 'nest' : s.kind !== 'pole');
    if (sp.high && !pool.length) pool = spots.filter(s => s.kind !== 'nest');
    if (!pool.length) return null;
    const on = pool.filter(s => s.cell >= 0), off = pool.filter(s => s.cell < 0);
    const share = clamp(new Set(on.map(s => s.cell)).size / 9, 0, 0.8);
    pool = on.length && (Math.random() < share || !off.length) ? on : off.length ? off : on;
    const worth = new Map(pool.map(s => [s, s.w * this.seen(s)]));
    return pickW(pool, s => worth.get(s));
  }

  // An owl, once night has fallen: on a crane or the top of a tower, where it sits a long while.
  spawnOwl(spots) {
    const pool = spots.filter(s => (s.kind === 'crane' || s.kind === 'roof' || s.kind === 'post top') && this.seen(s) >= 0.4);
    if (!pool.length) return false;
    const bd = this.add(BIRD.owl, pickW(pool), {});
    if (!bd) return false;
    bd.stay = rand(26, 44); bd.stops = 0; bd.hootIn = rand(3, 7);
    sightings.saw('owl');
    return true;
  }

  // A woodpecker clinging to a lantern post, on the face the camera sees side on, drumming now and then.
  // (The stilts would be truer to life, but the deck above hides them from the camera.)
  spawnWoodpecker() {
    const w = this.wild, b = this.board, N = w.n * w.n, S = b.shape, f = w.towardCamera(), opts = [];
    // the post's faces (it is turned -30°); its crook reaches out over the -x' face, so not that one
    const faces = [[Math.cos(Math.PI / 6), Math.sin(Math.PI / 6)], [-0.5, Math.cos(Math.PI / 6)], [0.5, -Math.cos(Math.PI / 6)]];
    const face = faces.map(([x, z]) => ({ x, z, dot: x * f.x + z * f.z })).filter(o => o.dot > 0.2).sort((u, v) => Math.abs(u.dot - 0.5) - Math.abs(v.dot - 0.5))[0];
    if (!face) return false;
    for (let i = 0; i < N; i++) if (this.open(i) && w.hasLamp(i) && !w.craneOn(WOOD, i)) opts.push(i);
    if (!opts.length) return false;
    const i = pick(opts), q = b.layout.posOf(i), foot = b.st.lampPostAt(i), R = 0.025 + 0.004;
    const spot = { cell: i, kind: 'post', cling: true, w: 1, room: 0, local: [foot.x - q.x + face.x * R, S.deckTop + rand(0.1, 0.13), foot.z - q.z + face.z * R], face: Math.atan2(-face.x, -face.z), up: S.deckTop + 0.23 };
    const bd = this.add(BIRD.woodpecker, spot, { heading: Math.atan2(face.x, face.z) + rand(-0.6, 0.6) });
    if (!bd) return false;
    bd.stay = rand(12, 20); bd.stops = 0;
    sightings.saw('woodpecker');
    return true;
  }

  // A magpie, drawn by the lantern glass: it stands below one on the boards and peers up at it.
  spawnMagpie() {
    const w = this.wild, b = this.board, N = w.n * w.n, S = b.shape, opts = [];
    for (let i = 0; i < N; i++) if (this.open(i) && w.hasLamp(i) && !w.craneOn(WOOD, i)) opts.push(i);
    if (!opts.length) return false;
    const i = pick(opts), q = b.layout.posOf(i), g = b.st.glassAt(i, WOOD);
    const gx = g.x - q.x, gz = g.z - q.z, x = gx * 0.35, z = gz * 0.35 - 0.03;
    const spot = { cell: i, kind: 'lamp', ground: true, w: 1, room: 0.04, local: [x, S.deckTop, z], face: Math.atan2(gx - x, gz - z), peer: true };
    const bd = this.add(BIRD.magpie, spot, {});
    if (!bd) return false;
    bd.stay = rand(10, 16); bd.stops = 0;
    sightings.saw('magpie');
    return true;
  }

  add(sp, spot, { heading = null, delay = 0, flock = null } = {}) {
    const w = this.wild, target = this.spotPos(spot, new THREE.Vector3()), way = this.wayIn(target, heading);
    if (!way) return null;
    const g = this.geo[sp.name], group = new THREE.Group(), body = new THREE.Group();
    group.add(body);
    w.mesh(g.body, body);
    const head = new THREE.Group(); head.position.set(0, sp.owl ? 0.088 : 0.06, sp.owl ? 0 : 0.03); body.add(head); w.mesh(g.head, head);
    const tail = new THREE.Group(); tail.position.set(...g.tailAt); body.add(tail); w.mesh(g.tail, tail);
    const wings = [-1, 1].map(side => { const v = new THREE.Group(); v.position.set(side * (sp.owl ? 0.031 : 0.024), sp.owl ? 0.074 : 0.058, 0.002); v.scale.x = side; v.rotation.order = 'YXZ'; body.add(v); w.mesh(g.wing, v); return v; });
    group.rotation.order = 'YXZ';
    group.visible = false;
    w.root.add(group);
    const F = this.path(way, {});
    const bd = { sp, group, body, head, tail, wings, spot: null, state: 'in', t: -delay, flight: F, flock: flock || { list: [] }, nerve: clamp(sp.nerve + rand(-0.25, 0.25), 0, 1),
      yaw: Math.atan2(way[1].x - way[0].x, way[1].z - way[0].z), rel: 0, roll: 0, lean: 0, off: new THREE.Vector3(), prev: new THREE.Vector3(way[0].x, way[0].y, way[0].z), rate: 0,
      act: null, gap: 0.4, glance: 0.2, look: 0, tilt: 0, cock: 0, face: { yaw: 0, pitch: 0, roll: 0 }, low: 0, lowTo: 0, puff: 0, puffTo: 0, flick: 0, flickV: 0, wing: SHUT, sweep: 0, squash: 0,
      stay: rand(5, 11), stops: sp.high ? (Math.random() < 0.5 ? 1 : 0) : 1 + Math.floor(rand(0, 4)), cling: 0, leaveIn: -1, from: null, heed: null, hootIn: -1, songs: 0 };
    group.position.copy(bd.prev);
    bd.flock.list.push(bd);
    this.take(bd, spot);
    this.list.push(bd);
    w.counts.birds++;
    return bd;
  }

  // ---- going -------------------------------------------------------------------------------------------

  // Up it goes. Startled, it is off at once, away from the fright; otherwise it takes its time.
  takeOff(bd, startled = false, from = null) {
    if (bd.state === 'out') return;
    this.free(bd);
    if (bd.t < 0) { this.remove(bd); return; }                          // had not shown up yet
    const P = bd.group.position, way = this.wayOut(P, bd.yaw, from);
    this.launch(bd, way, null, startled);
    bd.state = 'out'; bd.spot = null;
    this.spook(bd, startled);
  }

  // Up, and down again on another piece: true if there was one to go to.
  flit(bd, { startled = false, from = null, near = 0.35, far = 3.2 } = {}) {
    if (bd.t < 0 || bd.state === 'out' || bd.sp.cling) return false;  // (a woodpecker has nowhere else to cling)
    const P = bd.group.position, list = [];
    for (const s of this.perches(bd)) {
      if (s === bd.spot || (bd.sp.high ? !(s.high || s.kind === 'roof') : s.kind === 'pole') || s.kind === 'nest' || (startled && bd.spot && s.cell >= 0 && s.cell === bd.spot.cell)) continue;
      const d = this.spotPos(s, _p).distanceTo(P);
      if (d < near || d > far) continue;
      if (from && Math.hypot(_p.x - from.x, _p.z - from.z) < 1.9) continue;
      list.push({ s, w: (s.w * this.seen(s)) / (0.5 + d) });
    }
    if (!list.length) return false;
    const s = pickW(list).s;
    this.take(bd, s);
    this.launch(bd, this.wayOver(P, this.spotPos(s, _p).clone()), { flit: true }, startled);
    bd.state = 'in';
    this.spook(bd, startled);
    return true;
  }

  launch(bd, way, land, startled) {
    bd.flight = this.path(way, land);
    bd.flight.crouch = startled ? 0.05 : 0.14;                          // down on its legs first, then up
    bd.flight.hurry = startled;
    bd.act = null; bd.t = 0; bd.leaveIn = -1; bd.heed = null; bd.off.set(0, 0, 0); bd.lowTo = 0; bd.tilt = 0; bd.cock = 0; bd.puffTo = 0;
    bd.prev.copy(bd.group.position);
    if (startled && !bd.sp.owl) {
      const P = bd.group.position;
      this.board.sound('wings', { big: bd.sp.scale > 1.25, pan: this.fauna.pan(P.x, P.y, P.z) });
      if (Math.random() < 0.4) this.feather(bd);
    }
  }

  // One gone up in a fright takes its neighbours with it, a beat behind; one just leaving calls its flock after it.
  spook(bd, startled) {
    const P = bd.group.position;
    for (const o of this.list) {
      if (o === bd || o.state !== 'perch' || o.leaveIn >= 0) continue;
      const d = o.group.position.distanceTo(P);
      if (startled ? d < 1.5 && Math.random() > o.nerve * 0.6 : bd.state === 'out' && o.flock === bd.flock && !o.sp.owl) { o.leaveIn = startled ? 0.06 + d * 0.12 + rand(0, 0.12) : rand(0.3, 1.4); o.fright = startled ? P.clone() : null; }
    }
  }

  // A feather comes loose and sails off to one side as it falls.
  feather(bd) {
    const P = bd.group.position, a = Math.random() * TAU, v = rand(0.3, 0.55);
    this.board.fx.emit(P.x, P.y + 0.08, P.z, { vx: Math.sin(a) * v, vy: rand(0.35, 0.6), vz: Math.cos(a) * v, color: Math.random() < 0.5 ? bd.sp.belly : bd.sp.wing, size: 1, life: rand(0.8, 1.2), gravity: 0.9, drag: 0.7 });
  }

  // A piece has come down (or gone) at q.
  disturb(q) {
    this.since = 0;
    for (const bd of [...this.list]) {
      if (bd.state === 'out' || bd.t < 0) { if (bd.t < 0 && bd.spot && this.near(bd.spot, q) < 1.35) this.takeOff(bd); continue; }
      const d = bd.state === 'in' ? this.near(bd.spot, q) : Math.hypot(bd.group.position.x - q.x, bd.group.position.z - q.z);
      if (d < 1.25) this.alarm(bd, q);
      else if (d < 5 && bd.state === 'perch') bd.heed = { in: 0.04 + d * 0.07, x: q.x, y: 0.2, z: q.z, d };
    }
  }
  near(s, q) { this.spotPos(s, _p); return Math.hypot(_p.x - q.x, _p.z - q.z); }

  // Too close: up at once, to a perch well away from it or right off the board.
  alarm(bd, from) {
    if (bd.stay - bd.t > 2 && Math.random() < 0.35 + bd.nerve * 0.5 && !bd.sp.cling && this.flit(bd, { startled: true, from, near: 1, far: 5 })) return;
    this.takeOff(bd, true, from);
  }

  // Tapped: it jumps out of its skin, gives its alarm and is gone.
  startle(bd) {
    if (bd.state === 'out') return;
    bd.squash = 1;
    const P = bd.group.position, c = this.wild.towardCamera();
    this.alarm(bd, { x: P.x + c.x + rand(-0.5, 0.5), z: P.z + c.z + rand(-0.5, 0.5) });
    if (this.list.includes(bd)) { this.feather(bd); this.feather(bd); }
  }

  vacate(i) { for (const bd of [...this.list]) if (bd.spot && bd.spot.cell === i && bd.state !== 'out' && !this.flit(bd, { startled: true, near: 0.7, far: 4 })) this.takeOff(bd, true); }
  // The victory walk: they all go up, one after another.
  scatter() { this.list.forEach((bd, k) => { if (bd.state !== 'out') { bd.leaveIn = 0.05 + k * 0.12; bd.fright = null; bd.stops = 0; bd.gone = true; } }); }
  resync() { for (const bd of [...this.list]) if (bd.state !== 'out' && !this.spotValid(bd.spot) && !this.flit(bd, { startled: true, near: 0.5, far: 5 })) this.takeOff(bd, true); }

  remove(bd) {
    this.free(bd);
    this.wild.root.remove(bd.group);
    const i = this.list.indexOf(bd); if (i >= 0) this.list.splice(i, 1);
    const f = bd.flock.list, k = f.indexOf(bd); if (k >= 0) f.splice(k, 1);
    bd.done = true;
  }

  // ---- per frame -----------------------------------------------------------------------------------------

  // `quiet`: nothing new turns up just now (a piece is still coming down, or the victory walk is on).
  update(dt, time, hold) {
    this.next -= dt; this.since += dt; this.sung += dt;
    if (this.next <= 0 && !hold && this.since > 0.9) {
      const got = this.spawn(), about = this.list.length;
      this.next = got ? rand(5, 11) + about * rand(1.5, 3.5) : rand(3, 6);
    }
    for (const bd of [...this.list]) this.move(bd, dt, time);
  }

  move(bd, dt, time) {
    bd.t += dt;
    if (bd.t < 0) return;
    if (bd.leaveIn >= 0 && (bd.leaveIn -= dt) < 0) {
      const f = bd.fright; bd.fright = null;
      if (!(f && !bd.gone && Math.random() < 0.5 && this.flit(bd, { startled: true, from: f, near: 1, far: 5 }))) this.takeOff(bd, !!f || bd.gone, f);
      if (bd.done) return;
    }
    if (bd.state !== 'out' && !this.spotValid(bd.spot)) { if (!this.flit(bd, { startled: true })) this.takeOff(bd, true); if (bd.done) return; }
    if (bd.state === 'perch') this.perched(bd, dt, time); else this.fly(bd, dt, time);
    if (!bd.done) this.pose(bd, dt, time);
  }

  // ---- in the air ----

  fly(bd, dt, time) {
    const F = bd.flight, sp = bd.sp, P = bd.group.position;
    bd.group.visible = true;
    if (F.crouch > 0) {                                                  // down, about to spring
      F.crouch -= dt; bd.low = ease(bd.low, 1, 30, dt); bd.wing = ease(bd.wing, -0.5, 18, dt);
      return;
    }
    if (F.land) {                                                        // its perch may be moving under it
      this.spotPos(bd.spot, _p); F.pts[3].x = _p.x; F.pts[3].y = _p.y; F.pts[3].z = _p.z;
    }
    const left = F.len - F.s, cruise = sp.v * (F.hurry ? 1.2 : 1) * (F.land && F.land.flit ? 0.75 : 1);
    let v = Math.min(cruise, F.v + dt * 5.5);
    if (F.land) v = Math.min(v, 0.5 + Math.max(0, left) * 2.4);
    F.v = v; F.s += v * dt;
    this.along(F, F.s, _p);
    // a burst of beats that lifts it, then wings shut and a dip; or steady rowing with a glide here and there
    const close = F.land ? clamp(left / 0.7, 0, 1) : 1, open = clamp(F.s / 0.7, 0, 1) * close;
    F.phase += dt * (sp.bound ? 2.3 : sp.owl ? 0.35 : 0.5);
    const c = F.phase % 1, shut = sp.bound > 0 && c > 0.62 && open > 0.5, glide = !sp.bound && c > (sp.owl ? 0.5 : 0.74) && open > 0.6;
    if (sp.bound) _p.y += sp.bound * open * (c < 0.62 ? smooth(c / 0.62) * 2 - 1 : 1 - 2 * smooth((c - 0.62) / 0.38));
    const flare = F.land ? smooth(clamp(1 - left / 0.4, 0, 1)) : 0;
    F.beat += dt * sp.beat * TAU * (F.hurry && F.s < 1.5 ? 1.25 : flare > 0.2 ? 1.15 : F.s < 0.8 ? 1.2 : 1);
    const beat = Math.sin(F.beat), wing = shut ? -1.15 : glide ? 0.12 + 0.05 * Math.sin(time * 3) : (beat > 0 ? 1 : 0.6) * (sp.owl ? 0.75 : 0.98) * beat + (flare ? 0.3 * flare : 0);
    bd.wing = ease(bd.wing, wing, shut ? 26 : 60, dt); bd.sweep = ease(bd.sweep, shut ? 0.9 : glide ? 0.12 : 0, 20, dt);
    // nose along the way it is going, up to climb and right up to land; leaning into the turns
    const dx = _p.x - bd.prev.x, dy = _p.y - bd.prev.y, dz = _p.z - bd.prev.z, h = Math.hypot(dx, dz);
    if (h > 1e-5) {
      const turn = wrap(Math.atan2(dx, dz) - bd.yaw), was = bd.yaw;
      bd.yaw += turn * Math.min(1, dt * 11);
      bd.rate = ease(bd.rate, wrap(bd.yaw - was) / Math.max(dt, 1e-3), 8, dt);
    }
    bd.roll = ease(bd.roll, clamp(-bd.rate * 0.42, -0.85, 0.85) * (1 - flare), 9, dt);
    bd.lean = ease(bd.lean, clamp(-Math.atan2(dy, h + 1e-5) * 0.75, -0.9, 0.6) * (1 - flare) - 0.75 * flare * (sp.cling ? 0 : 1), 14, dt);
    bd.look = 0; bd.cock = 0; bd.tilt = -bd.lean * 0.6;                 // the head stays level
    bd.low = ease(bd.low, 0, 12, dt); bd.flick = ease(bd.flick, flare ? 0.55 : 0.05, 12, dt); bd.flickV = 0;
    if (sp.cling) bd.cling = ease(bd.cling, F.land && left < 0.35 ? 1 : 0, 12, dt);
    bd.prev.copy(_p); P.copy(_p);
    if (F.s < F.len) return;
    if (F.land) this.alight(bd);
    else if (this.fauna.hidden(P.x, P.y, P.z, 0.1) || bd.t > 14) this.remove(bd);
    else {                                                               // the view has moved since: on it flies
      const e = F.pts[2], a = Math.atan2(P.x - e.x, P.z - e.z), q = this.fauna.skyExit(P.x, P.y, P.z, a), s = Math.sin(a), k = Math.cos(a);
      const beatAt = F.beat; bd.flight = this.path([P.clone(), { x: P.x + s * 2, y: P.y + 0.4, z: P.z + k * 2 }, { x: P.x + s * 5, y: P.y + 1, z: P.z + k * 5 }, q], null);
      bd.flight.v = v; bd.flight.beat = beatAt;
    }
  }

  // Down: a dip on its legs, a flick of the wings and tail, and a word or two.
  alight(bd) {
    const s = bd.spot, first = !bd.flight.land.flit, sp = bd.sp;
    bd.state = 'perch'; bd.t = 0; bd.low = 0.9; bd.flickV = 9; bd.roll = 0; bd.rate = 0;
    const c = this.wild.towardCamera();
    let yaw = s.face != null && (s.cling || s.peer || s.feed || Math.random() < 0.5) ? s.face : bd.yaw;
    if (s.kind === 'roof') yaw = s.face;
    // side on to the player, for choice, and not with its back to them
    else if (!s.cling && !s.peer && !s.feed && Math.cos(yaw - Math.atan2(c.x, c.z)) < -0.5) yaw = Math.atan2(c.x, c.z) + (Math.random() < 0.5 ? 1 : -1) * rand(0.7, 1.5);
    bd.turnTo = yaw - this.spotYaw(s); bd.rel = bd.yaw - this.spotYaw(s);
    bd.gap = rand(0.5, 1.1); bd.glance = 0.12; bd.fold = 0.34;
    if (!first) { bd.stay = rand(3, 8); return; }
    // an owl comes in without a sound; the others call as they land, now and then
    if (!sp.owl && !bd.flock.called && Math.random() < 0.6) { bd.flock.called = true; this.call(bd); }
    // heads turn to see who it is
    for (const o of this.list) if (o !== bd && o.state === 'perch' && !o.heed) { const d = o.group.position.distanceTo(bd.group.position); if (d < 2.4) o.heed = { in: 0.1 + d * 0.08, x: bd.group.position.x, y: bd.group.position.y, z: bd.group.position.z, d: 9 }; }
  }

  call(bd, song = false) {
    const P = bd.group.position, n = bd.sp.name;
    this.board.sound(n === 'magpie' ? 'rattle' : n === 'crow' ? 'caw' : song ? 'song' : 'chirp', { sp: n, pan: this.fauna.pan(P.x, P.y, P.z), at: song ? bd.songs++ : 0 });
  }

  // ---- on a perch ----

  perched(bd, dt, time) {
    const s = bd.spot, sp = bd.sp, P = bd.group.position;
    this.spotPos(s, P).add(bd.off);
    if (bd.fold > 0) { bd.fold -= dt; bd.wing = ease(bd.wing, bd.fold > 0.24 ? 0.5 : bd.fold > 0.14 ? -0.7 : bd.fold > 0.07 ? -0.35 : SHUT, 40, dt); } else bd.wing = ease(bd.wing, SHUT, 20, dt);
    bd.sweep = ease(bd.sweep, 0, 16, dt); bd.roll = ease(bd.roll, 0, 14, dt);
    if (sp.cling) bd.cling = ease(bd.cling, 1, 12, dt);
    bd.lowTo = 0; bd.puffTo = 0;
    let lean = sp.owl || sp.cling ? 0 : -0.16;
    if (sp.owl && (bd.hootIn -= dt) < 0) { bd.hootIn = rand(9, 17); this.board.sound('hoot'); }

    // something has caught its eye: down, and round to look, then either settle again or move off
    if (bd.heed && (bd.heed.in -= dt) <= 0) {
      const h = bd.heed; bd.heed = null; bd.act = { kind: 'heed', t: 0, dur: rand(0.7, 1.3), at: h, bold: h.d > 4.5 || Math.random() < bd.nerve };
    }
    if (!bd.act) {
      bd.glance -= dt;
      if (bd.glance <= 0) this.look(bd);
      if ((bd.gap -= dt) <= 0) this.begin(bd);
    }
    const A = bd.act;
    if (A) {
      A.t += dt;
      const u = clamp(A.t / A.dur, 0, 1);
      lean += this.act(bd, A, u, dt, time) || 0;
      if (u >= 1 && bd.act === A) { bd.act = null; bd.tilt = 0; bd.cock = 0; bd.gap = sp.owl ? rand(1.5, 4) : A.next ? 0 : rand(0.35, 1.7) * (Math.random() < 0.15 ? 2.5 : 1); bd.then = A.next; }
      if (bd.state !== 'perch') return;
    }
    bd.lean = ease(bd.lean, lean, 16, dt);
    bd.low = ease(bd.low, bd.lowTo, bd.lowTo > bd.low ? 22 : 9, dt);
    // the tail springs: flicked, it bobs once or twice
    bd.flickV += (-bd.flick * 220 - bd.flickV * 13) * dt; bd.flick += bd.flickV * dt;
    if (bd.turnTo != null) { const d = wrap(bd.turnTo - bd.rel); bd.rel += d * Math.min(1, dt * 14); if (Math.abs(d) < 0.03) bd.turnTo = null; }
    bd.yaw = bd.rel + this.spotYaw(s);
    if (bd.t > bd.stay && !(A && A.kind === 'heed')) {
      if (bd.stops > 0 && !bd.sp.cling && this.flit(bd)) { bd.stops--; return; }
      this.takeOff(bd);
    }
  }

  // Its head is never still for long: a snap to one side, a snap back, a tilt to use one eye.
  look(bd) {
    const owl = bd.sp.owl;
    bd.look = owl ? rand(-2.4, 2.4) : rand(-1.25, 1.25); bd.cock = owl ? 0 : Math.random() < 0.3 ? rand(-0.45, 0.45) : 0; bd.tilt = owl ? 0 : rand(-0.15, 0.22);
    bd.glance = owl ? rand(1.6, 4.5) : Math.random() < 0.4 ? rand(0.1, 0.25) : rand(0.4, 1.7);
    if (!owl && Math.random() < 0.16) bd.flickV += 6;
  }

  begin(bd) {
    const s = bd.spot, sp = bd.sp;
    let kind = bd.then; bd.then = null;
    if (!kind) {
      const w = sp.cling ? { drum: 4, climb: 2, glance: 1 }
        : sp.owl ? { ruffle: 1, glance: 4, blink: 2 }
        : { hop: s.room ? 4 : 0, peck: s.ground || s.feed ? 4 : 0, turn: 1.4, ruffle: 0.7, preen: 1.1, wipe: 0.7, stretch: 0.4, sing: this.nightness() < 0.4 && this.sung > 5 ? 1.2 * sp.song : 0, peer: s.peer ? 7 : 0, glance: 1 };
      if (s.feed) { w.peck = 9; w.sing = 0; }
      kind = pickW(Object.entries(w).filter(e => e[1] > 0), e => e[1])[0];
    }
    const A = bd.act = { kind, t: 0, dur: 0.3 };
    if (kind === 'hop') this.hop(bd, A);
    else if (kind === 'peck') { A.n = 1 + Math.floor(rand(1, 5)); A.dur = A.n * rand(0.15, 0.2); if (s.room && Math.random() < 0.6) A.next = 'hop'; }
    else if (kind === 'turn') { bd.turnTo = bd.rel + rand(0.7, 2) * (Math.random() < 0.5 ? -1 : 1); if (s.kind === 'roof') bd.turnTo = s.face + rand(-1, 1); A.dur = 0.18; }
    else if (kind === 'ruffle') A.dur = rand(0.45, 0.7);
    else if (kind === 'preen') { A.dur = rand(1.1, 2.4); A.side = Math.random() < 0.5 ? -1 : 1; if (Math.random() < 0.4) A.next = 'ruffle'; }
    else if (kind === 'wipe') A.dur = 0.55;
    else if (kind === 'stretch') { A.dur = rand(0.8, 1.2); A.side = Math.random() < 0.5 ? 0 : 1; }
    else if (kind === 'sing') {
      A.dur = sp.high ? 0.7 : rand(0.9, 1.5); this.call(bd, true); this.sung = 0;
      // and one of the others may answer
      const o = this.list.find(o => o !== bd && o.state === 'perch' && !o.sp.high && !o.sp.cling && !o.act && o.t > 0.5);
      if (o && !sp.high && !A.answer && Math.random() < 0.55) { o.gap = A.dur + rand(0.25, 0.6); o.then = 'sing'; }
    } else if (kind === 'peer') { A.dur = rand(0.8, 1.3); A.side = Math.random() < 0.5 ? -1 : 1; }
    else if (kind === 'drum') { A.dur = rand(0.45, 0.8); this.board.sound('drum'); }
    else if (kind === 'climb') { A.from = bd.off.clone(); A.dur = 0.22; const room = (s.up || 0) - s.local[1] - A.from.y; A.to = A.from.clone(); A.to.y += room > 0.02 ? 0.02 : -0.02; }
    else if (kind === 'glance') { this.look(bd); A.dur = 0.15; }
  }

  // A hop or three (or, for a crow, a stroll) to somewhere else on its perch, facing the way it goes.
  hop(bd, A) {
    const s = bd.spot, w = this.wild;
    A.from = bd.off.clone(); A.to = new THREE.Vector3();
    if (s.along) {
      const at = bd.off.x * s.along[0] + bd.off.z * s.along[1]; let to = at + rand(0.05, 0.14) * (Math.random() < 0.5 ? -1 : 1);
      if (Math.abs(to) > s.room) to = at - Math.sign(at) * rand(0.05, 0.12);
      A.to.set(s.along[0] * to, 0, s.along[1] * to);
    } else {
      const a = Math.random() * TAU, d = s.room * Math.sqrt(Math.random());
      A.to.set(Math.sin(a) * d, 0, Math.cos(a) * d);
      if (s.kind === 'roof') { const x = s.local[0] + A.to.x, z = s.local[2] + A.to.z; A.to.y = w.roofY(Math.hypot(x, z), Math.atan2(x, z)) - s.local[1]; }   // up or down the slope
    }
    const d = Math.hypot(A.to.x - A.from.x, A.to.z - A.from.z);
    if (d < 0.015) { A.dur = 0.05; A.kind = 'glance'; return; }
    bd.turnTo = Math.atan2(A.to.x - A.from.x, A.to.z - A.from.z);
    if (bd.sp.walks) { A.n = Math.max(2, Math.round(d / 0.035)); A.dur = A.n * 0.19; A.walk = true; } else { A.n = Math.max(1, Math.round(d / 0.05)); A.dur = A.n * 0.15; }
    A.wait = 0.08; A.dur += A.wait;                                      // it turns first
    if (Math.random() < 0.55 && s.ground) A.next = 'peck';
  }

  // One frame of what it is doing; returns how far its body leans forward for it.
  act(bd, A, u, dt, time) {
    const P = bd.group.position;
    switch (A.kind) {
      case 'hop': {
        const v = clamp((A.t - A.wait) / (A.dur - A.wait), 0, 1), k = v * A.n, f = k % 1, step = v >= 1 ? A.n : Math.floor(k) + (A.walk ? f : smooth(clamp(f * 1.35, 0, 1)));
        bd.off.lerpVectors(A.from, A.to, step / A.n);
        this.spotPos(bd.spot, P).add(bd.off);
        if (v <= 0 || v >= 1) { bd.lowTo = v < 1 ? 0.6 : 0; return 0.1; }
        if (A.walk) { bd.roll = 0.09 * Math.sin(k * Math.PI); bd.look = 0; bd.tilt = 0.2 * Math.sin(k * TAU); return 0.12; }
        const arc = Math.sin(clamp(f * 1.35, 0, 1) * Math.PI);
        P.y += 0.028 * arc; bd.lowTo = f > 0.74 ? 0.7 : 0; bd.wing = Math.max(bd.wing, SHUT + 0.25 * arc);
        return 0.15 - 0.2 * arc;
      }
      case 'peck': { const h = Math.abs(Math.sin(u * Math.PI * A.n)); bd.tilt = 0.95 * h; bd.look = ease(bd.look, 0, 20, dt); bd.cock = 0; return 0.16 + 0.42 * h; }
      case 'turn': P.y += 0.016 * Math.sin(u * Math.PI); return 0;
      case 'ruffle': bd.puffTo = Math.sin(u * Math.PI); bd.roll = 0.16 * Math.sin(A.t * 62) * Math.sin(u * Math.PI); bd.wing = ease(bd.wing, SHUT + 0.4, 20, dt); bd.flick = 0.2 * Math.sin(A.t * 62) * Math.sin(u * Math.PI); return 0.05;
      case 'preen': {
        // round to its own shoulder, and in under the wing it has lifted for it
        const on = smooth(clamp(Math.min(u, 1 - u) * 6, 0, 1));
        bd.look = A.side * 2.1 * on; bd.tilt = (0.45 + 0.22 * Math.sin(A.t * 34)) * on; bd.cock = -A.side * 0.4 * on; bd.puffTo = 0.5 * on; A.lift = 0.45 * on;
        return 0.05;
      }
      case 'wipe': bd.tilt = 0.8; bd.look = 0; bd.cock = 0.95 * Math.sign(Math.sin(u * TAU * 2.5)); return 0.42;
      case 'stretch': A.fan = Math.sin(u * Math.PI); bd.look = (A.side ? -1 : 1) * 0.5; bd.flick = ease(bd.flick, -0.25 * A.fan, 10, dt); return 0.12 * A.fan;
      case 'sing': {
        // chest out, beak up, the whole bird shaking with it
        const on = smooth(clamp(Math.min(u, 1 - u) * 8, 0, 1)), n = Math.abs(Math.sin(A.t * (bd.sp.high ? 9 : 24)));
        bd.look = bd.sp.high ? 0 : 0.35 * Math.sin(A.t * 2.1); bd.tilt = bd.sp.high ? 0.35 * n * on : -0.5 * on; bd.cock = 0; bd.puffTo = (0.4 + 0.4 * n) * on; bd.flick = 0.12 * n * on;
        return bd.sp.high ? 0.4 * n * on : -0.22 * on;
      }
      case 'heed': {
        const h = A.at, a = wrap(Math.atan2(h.x - P.x, h.z - P.z) - bd.yaw), max = bd.sp.owl ? 2.6 : 1.5;
        bd.look = clamp(a, -max, max); bd.tilt = 0.1; bd.cock = 0;
        bd.lowTo = h.d > 8 ? 0 : (1 - A.t / A.dur) * clamp(1.3 - h.d * 0.16, 0.2, 1);
        if (!bd.sp.cling && !bd.sp.owl && Math.abs(a) > 1.4 && A.t < 0.2) bd.turnTo = bd.rel + Math.sign(a) * 0.9;
        if (u >= 1 && !A.bold && h.d < 3.4) { if (!this.flit(bd, { from: h, near: 0.8, far: 5 })) this.takeOff(bd, false, h); }
        else if (u >= 1 && h.d < 3.4 && Math.random() < 0.4) A.next = 'ruffle';                  // shakes it off
        return 0.08;
      }
      // head on one side and then the other, looking up at the glass
      case 'peer': bd.cock = 0.42 * A.side * Math.sin(u * TAU); bd.tilt = -0.45 * Math.sin(u * Math.PI); bd.look = 0; return 0;
      case 'drum': bd.look = 0; bd.tilt = 0.6 * Math.abs(Math.sin(A.t * Math.PI * 15)); return 0;
      case 'climb': bd.off.lerpVectors(A.from, A.to, smooth(u)); return 0;
      default: return 0;
    }
  }

  // Everything it is up to, put on its parts.
  pose(bd, dt, time) {
    const G = bd.group, sp = bd.sp, B = bd.body, f = bd.face, A = bd.act;
    G.visible = true;
    bd.puff = ease(bd.puff, bd.puffTo, 14, dt); bd.squash = Math.max(0, bd.squash - dt * 5);
    const k = sp.scale * this.wild.minScale(0.09 * sp.scale), q = 0.35 * bd.squash * Math.sin(bd.squash * 12), low = 1 - 0.24 * bd.low + q;
    G.scale.set(k * (1 + 0.1 * bd.puff - q * 0.5), k * low * (1 + 0.05 * bd.puff), k * (1 + 0.06 * bd.puff - q * 0.5));
    G.rotation.set(-1.25 * bd.cling, bd.yaw, 0);
    B.rotation.set(bd.lean + 0.18 * bd.low, 0, bd.roll);
    const quick = sp.owl ? 3 : 24;
    f.yaw = ease(f.yaw, bd.look, quick, dt); f.pitch = ease(f.pitch, bd.tilt, A && (A.kind === 'drum' || A.kind === 'peck') ? 90 : quick, dt); f.roll = ease(f.roll, bd.cock, quick, dt);
    bd.head.rotation.set(f.pitch - (bd.state === 'perch' ? bd.lean : 0) * 0.8, f.yaw, f.roll);
    bd.tail.rotation.x = bd.flick;
    const [l, r] = bd.wings;
    l.rotation.z = -bd.wing; r.rotation.z = bd.wing; l.rotation.y = -bd.sweep; r.rotation.y = bd.sweep;
    if (bd.state === 'perch' && A) {
      if (A.lift) { if (A.side < 0) l.rotation.z -= A.lift; else r.rotation.z += A.lift; }
      if (A.fan) { const w = A.side ? r : l, k = A.side ? 1 : -1; w.rotation.z += k * 1.25 * A.fan; w.rotation.y = k * 0.8 * A.fan; }
    }
  }

  // ---- for tests -----------------------------------------------------------------------------------------

  state() { return this.list.map(b => ({ name: b.sp.name, state: b.state, act: b.act && b.act.kind, cell: b.spot && b.spot.cell, kind: b.spot && b.spot.kind, x: b.group.position.x, y: b.group.position.y, z: b.group.position.z })); }
  get kinds() { return BIRD; }
}
