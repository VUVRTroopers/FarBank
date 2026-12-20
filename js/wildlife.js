// Life on the board: visitors from the gorge that come and go as the game unfolds, and the slow
// return of nature to pieces that have stood a long time.
//   • birds fly in and perch on a deck post, a tower roof or a crane, hop and peck and look about,
//     then leave; a move beside them sends them off;
//   • a squirrel runs the Woodsman's gangways and a marmot the Mason's walls, only ever along links
//     that have been built, so they trace the connections and never cross empty ground;
//   • moths circle the lanterns of a lit chain after dusk, and by day a butterfly visits (up close);
//   • pieces that have stood a while gather moss, ferns, ivy and mushrooms, so every board shows the
//     story of its game, and a crane that has stood long enough gets a bird's nest.
// Everything is small, plainly coloured and inside the cells it belongs to: nothing grows over a
// piece's coloured rim, an empty cell or a wall, and nothing new arrives while a piece is landing,
// so the board reads exactly as before.

import THREE from './three.js';
import { part, merge, box, clamp } from './geo.js';
import { WOOD, STONE, DIRS } from './hex.js';

const rand = (a, b) => a + Math.random() * (b - a);
const pick = list => list[Math.floor(Math.random() * list.length)];
const pickW = list => { let t = 0; for (const s of list) t += s.w; let r = Math.random() * t; for (const s of list) { r -= s.w; if (r <= 0) return s; } return list[list.length - 1]; };
const smooth = t => t * t * (3 - 2 * t);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const bez = (out, a, b, c, t) => { const u = 1 - t; return out.set(u * u * a.x + 2 * u * t * b.x + t * t * c.x, u * u * a.y + 2 * u * t * b.y + t * t * c.y, u * u * a.z + 2 * u * t * b.z + t * t * c.z); };
// a seeded random for each cell's growth, so a piece always grows the same way
const seeded = seed => { let s = (Math.imul(seed, 2654435761) >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };
const SIXTH = Math.PI / 3;
const DECK_TURN = Math.PI / 6;           // the frame deck() offsets are given in: along the boards, and across

// Plain colours only: nothing here may read as the Woodsman's red or the Mason's blue.
const BIRDS = [
  { name: 'sparrow', w: 4, scale: 1, body: 0x8a6440, belly: 0xd9c7a4, head: 0x6b4a2e, cheek: 0xcdb894, wing: 0x6e4f33, tail: 0x5a3f28, beak: 0xd6b46a },
  { name: 'chickadee', w: 3, scale: 0.92, body: 0x8e9297, belly: 0xe8e0cc, head: 0x1f1f22, cheek: 0xf2f0ea, wing: 0x6f7378, tail: 0x5e6266, beak: 0x2a2a2a },
  { name: 'goldfinch', w: 2, scale: 0.9, body: 0xe2bd38, belly: 0xefd665, head: 0x26241f, cheek: 0xe2bd38, wing: 0x2b2a26, tail: 0x2b2a26, beak: 0xe0a060 },
  { name: 'crow', w: 1.2, scale: 1.45, body: 0x2a2c33, belly: 0x30333a, head: 0x24262c, cheek: 0x24262c, wing: 0x1f2126, tail: 0x1f2126, beak: 0x17181c, high: true },
];
const MOSS = [0x4f6d32, 0x5e7f38, 0x668a3c, 0x759a44];
const FERN = [0x6f9a3e, 0x5e8a34, 0x7aa848];
const FUNGUS = [0xc9a46a, 0xd8b98a];
// toadstools are pale on the Woodsman's red boards and brown against the Mason's grey stone (the
// geometry is cream; this tints it)
const CAP = { [WOOD]: 0xffffff, [STONE]: 0xc4946a };
const MOTH = 0xf4ecd6;
const AGES = [7, 13, 19, 27, 36];        // moves a piece must stand before each stage of growth
const NEST_AFTER = 9;                    // moves a crane must stand before a bird nests on it
const PER = { moss: 16, mush: 4 };       // growth instances per cell
const CALM = 2.6;                        // seconds after a move before anything new turns up
// Growth is a close-up detail, like the cranes' crews: at the whole-board view it would only be specks
// of green, so it shows from this closeness (art pixels per world unit) in, and goes again below the
// lower one (lower, so it never flickers at the edge).
const GROW_SHOW = 34, GROW_HIDE = 29;

function critterGeometries() {
  const g = { birds: {} };
  for (const sp of BIRDS) {
    g.birds[sp.name] = {
      // facing +z, feet at the origin
      body: merge([
        part(box(0.05, 0.045, 0.085), { color: sp.body, at: [0, 0.042, -0.004] }),
        part(box(0.044, 0.02, 0.064), { color: sp.belly, at: [0, 0.027, 0.006] }),
        part(box(0.032, 0.012, 0.05), { color: sp.tail, at: [0, 0.056, -0.064], rot: [0.4, 0, 0] }),
        part(box(0.008, 0.022, 0.008), { color: 0x3a3028, at: [-0.012, 0.011, 0.004] }),
        part(box(0.008, 0.022, 0.008), { color: 0x3a3028, at: [0.012, 0.011, 0.004] }),
      ]),
      head: merge([                                                     // pivot at the neck
        part(box(0.04, 0.038, 0.04), { color: sp.head, at: [0, 0.014, 0.01] }),
        part(box(0.042, 0.014, 0.03), { color: sp.cheek, at: [0, 0.006, 0.012] }),
        part(box(0.012, 0.01, 0.02), { color: sp.beak, at: [0, 0.01, 0.038] }),
      ]),
      wing: part(box(0.056, 0.008, 0.058), { color: sp.wing, at: [0.028, 0, -0.006] }),   // out along +x from the shoulder
    };
  }
  // a grey squirrel and a marmot: the torso pivots at the hips so it can sit up; head and tail move
  const runner = c => ({
    feet: merge([-1, 1].flatMap(s => [part(box(0.014, 0.014, 0.022), { color: c.foot, at: [s * 0.017, 0.007, 0.03] }), part(box(0.016, 0.016, 0.026), { color: c.foot, at: [s * 0.019, 0.008, -0.026] })])),
    torso: merge([
      part(box(c.w, c.h, c.l), { color: c.body, at: [0, c.h / 2 + 0.012, c.l / 2 - 0.03] }),
      part(box(c.w - 0.006, 0.012, c.l * 0.7), { color: c.belly, at: [0, 0.016, c.l / 2 - 0.028] }),
    ]),
    head: merge([
      part(box(0.04, 0.036, 0.042), { color: c.head, at: [0, 0.006, 0.016] }),
      part(box(0.024, 0.016, 0.012), { color: c.face, at: [0, -0.002, 0.04] }),
      part(box(0.01, 0.016, 0.01), { color: c.ear, at: [-0.013, 0.03, 0.006] }),
      part(box(0.01, 0.016, 0.01), { color: c.ear, at: [0.013, 0.03, 0.006] }),
      part(box(0.008, 0.006, 0.006), { color: 0x2a2420, at: [0, 0.004, 0.047] }),
    ]),
    tail: c.tail,
  });
  // the squirrel is mostly tail: a big plume rising behind it and curling forward over its back
  g.squirrel = runner({ w: 0.04, h: 0.036, l: 0.075, body: 0x8a7f74, belly: 0xd8d0c4, head: 0x928679, face: 0xb8afa6, ear: 0x6f655c, foot: 0x6d6660,
    tail: merge([
      part(box(0.03, 0.026, 0.045), { color: 0x958a7e, at: [0, 0.014, -0.02], rot: [0.75, 0, 0] }),
      part(box(0.044, 0.08, 0.036), { color: 0x9a8f83, at: [0, 0.064, -0.046] }),
      part(box(0.046, 0.028, 0.052), { color: 0x9a8f83, at: [0, 0.104, -0.03] }),
      part(box(0.048, 0.012, 0.03), { color: 0xc9c0b4, at: [0, 0.12, -0.01] }),
    ]) });
  g.marmot = runner({ w: 0.058, h: 0.048, l: 0.09, body: 0x8a6a42, belly: 0xc9a872, head: 0x6e5234, face: 0xb89a70, ear: 0x5a432a, foot: 0x4a3a28,
    tail: part(box(0.026, 0.022, 0.04), { color: 0x5a432a, at: [0, 0.004, -0.016], rot: [0.3, 0, 0] }) });
  g.butterfly = {
    body: part(box(0.008, 0.008, 0.032), { color: 0x3a3026 }),
    wings: [0xf2df7a, 0xf3efe2, 0xe9c58a].map(col => merge([
      part(box(0.048, 0.005, 0.036), { color: col, at: [0.027, 0, 0.008] }),
      part(box(0.03, 0.005, 0.026), { color: col, at: [0.019, 0, -0.022] }),
    ])),
  };
  g.mush = merge([
    part(box(0.016, 0.034, 0.016), { color: 0xf2ece0, at: [0, 0.017, 0] }),
    part(box(0.048, 0.016, 0.048), { color: 0xf0e4c8, at: [0, 0.04, 0] }),
    part(box(0.03, 0.008, 0.03), { color: 0xe2cfa6, at: [0, 0.051, 0] }),
  ]);
  g.nest = merge([
    part(box(0.085, 0.022, 0.085), { color: 0x5a3d22, at: [0, 0.011, 0] }),
    part(box(0.1, 0.014, 0.02), { color: 0x7a5a36, at: [0, 0.022, 0.036] }),
    part(box(0.1, 0.014, 0.02), { color: 0x6e4f2e, at: [0, 0.022, -0.036] }),
    part(box(0.02, 0.014, 0.1), { color: 0x7a5a36, at: [0.036, 0.024, 0] }),
    part(box(0.02, 0.014, 0.1), { color: 0x6e4f2e, at: [-0.036, 0.02, 0] }),
    part(box(0.016, 0.014, 0.016), { color: 0xe6e0cc, at: [-0.01, 0.026, 0.004] }),
    part(box(0.016, 0.014, 0.016), { color: 0xe6e0cc, at: [0.012, 0.026, -0.006] }),
  ]);
  return g;
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const _o = new THREE.Object3D(), _col = new THREE.Color(), _zero = new THREE.Matrix4().makeScale(0, 0, 0);

export class Wildlife {
  constructor(board) {
    this.board = board;
    this.geo = critterGeometries();
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    this.growMat = new THREE.MeshLambertMaterial({ flatShading: true });
    this.root = new THREE.Group();
    this.birds = []; this.runners = []; this.flutters = []; this.moths = []; this.nests = [];
    this.now = -1;                 // moves played in the position shown (-1: not known, nothing grows)
    this.born = null;              // per cell: the move that placed its piece
    this.counts = { birds: 0, runners: 0, butterflies: 0 };   // visitors so far (for tests)
  }

  // ---- lifecycle ---------------------------------------------------------------------------------

  build(n) {
    const b = this.board, N = n * n;
    this.n = n;
    b.root.add(this.root);
    for (const o of [...this.root.children]) this.root.remove(o);
    if (this.mossI) { this.mossI.geometry.dispose(); this.mossI.dispose(); this.mushI.dispose(); }
    this.birds = []; this.runners = []; this.flutters = []; this.moths = [];
    this.taken = new Map();        // cell → the visitor on it
    this.placedAt = new Float32Array(N).fill(-99);
    this.clock = 0;
    this.calm = 4;
    this.hold = 0;                 // a quiet spell (the victory walk)
    this.next = { bird: rand(5, 11), runner: rand(16, 30), butterfly: rand(14, 30) };
    this.born = null; this.now = -1;
    // the six neighbour directions, and which face of a cell (k·60° round from +z) each one leaves by
    const L = b.layout, o = L.pos(0, 0);
    this.dirs = DIRS.map(([dr, dc]) => { const q = L.pos(dr, dc); const len = Math.hypot(q.x - o.x, q.z - o.z); return { x: (q.x - o.x) / len, z: (q.z - o.z) / len }; });
    this.faceOf = this.dirs.map(d => ((Math.round(Math.atan2(d.x, d.z) / SIXTH) % 6) + 6) % 6);
    // growth: instanced moss, fern, ivy and lichen boxes and mushrooms, a fixed range of slots per cell
    const moss = this.mossI = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), this.growMat, N * PER.moss);
    const mush = this.mushI = new THREE.InstancedMesh(this.geo.mush, this.mat, N * PER.mush);
    for (const m of [moss, mush]) {
      m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true;
      for (let k = 0; k < m.count; k++) { m.setMatrixAt(k, _zero); m.setColorAt(k, _col.setRGB(1, 1, 1)); }
      m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true;
      this.root.add(m);
    }
    this.growth = new Array(N).fill(null);
    this.dimSeen = 1;
    this.close = false; this.show = 0;   // growth shows up close (see GROW_SHOW)
    this.growSnap = true;
    // nests on the cranes (made afresh with them)
    this.nests = [];
    for (const p of [WOOD, STONE]) for (const c of b.st.cranes.pool[p]) {
      const m = new THREE.Mesh(this.geo.nest, b.st.cranes.mat[p]);
      m.castShadow = false; m.receiveShadow = true; m.visible = false;
      if (p === WOOD) { m.position.set(0, 0.15, 0); c.jib.add(m); } else { m.position.set(0, 0.507, 0); c.frame.add(m); }
      this.nests.push({ c, mesh: m, s: 0, since: -1 });
    }
  }

  // The position jumped (a game loaded, review stepped, the board rebuilt): visitors go at once.
  resync() {
    if (!this.growth) return;
    this.dropVisitors();
    this.moths = [];
    this.calm = Math.max(this.calm, 2);
    for (let i = 0; i < this.growth.length; i++) this.clearGrowth(i);
    this.growSnap = true;            // the next ages arrive grown, not growing
  }

  dropVisitors() {
    for (const list of [this.birds, this.runners, this.flutters]) for (const v of list) this.root.remove(v.group);
    this.birds = []; this.runners = []; this.flutters = [];
    this.taken.clear();
  }

  // Moves since each piece was placed, from the game's history (main.js keeps this up to date).
  setAges(born, now) {
    if (this.now >= 0 && now < this.now) this.growSnap = true;    // taken back: what had grown goes at once
    this.born = born; this.now = now;
  }

  // A piece has just landed on cell i: anything close by is startled, and nothing new comes for a moment.
  disturb(i) {
    if (!this.growth) return;
    this.placedAt[i] = this.clock;
    this.calm = Math.max(this.calm, CALM);
    const q = this.board.layout.posOf(i);
    const near = (v, r) => Math.hypot(v.group.position.x - q.x, v.group.position.z - q.z) < r;
    for (const bd of [...this.birds]) if (bd.state !== 'out' && (near(bd, 1.35) || (bd.spot && bd.spot.cell === i))) this.takeOff(bd, true);
    for (const r of this.runners) if (r.state !== 'gone' && near(r, 1.25)) this.bolt(r);
    for (const f of this.flutters) if (near(f, 1.2)) this.flutterOff(f);
  }

  // The piece on cell i is going: whatever stands on it leaves now, and its growth goes with it.
  vacate(i) {
    if (!this.growth) return;
    for (const bd of [...this.birds]) if (bd.spot && bd.spot.cell === i && bd.state !== 'out') this.takeOff(bd, true);
    for (const r of this.runners) if (r.cells.includes(i)) this.bolt(r, true);
    for (const f of this.flutters) if (f.spot.cell === i) this.flutterOff(f);
    this.moths = this.moths.filter(m => m.cell !== i);
    this.clearGrowth(i);
    this.calm = Math.max(this.calm, CALM);
  }

  // The victory walk: birds lift off and the critters duck away, and the board stays quiet a while.
  scatter() {
    if (!this.growth) return;
    this.birds.forEach((bd, k) => { if (bd.state !== 'out') bd.leaveIn = k * 0.12; });
    for (const r of this.runners) this.bolt(r);
    for (const f of this.flutters) this.flutterOff(f);
    this.hold = 9;
  }

  // ---- per frame -----------------------------------------------------------------------------------

  update(dt, time) {
    const b = this.board;
    if (!this.n || !this.growth) return;
    this.clock += dt;
    const reduced = !!b.reduced;
    this.updateGrowth(dt, reduced);
    this.updateNests(dt, reduced);
    this.growSnap = false;
    if (reduced) {                                   // no comings and goings with reduced motion
      if (this.birds.length || this.runners.length || this.flutters.length) this.dropVisitors();
      this.moths = [];
      return;
    }
    this.calm -= dt; this.hold -= dt;
    const quiet = this.calm > 0 || this.hold > 0;
    for (const k of Object.keys(this.next)) this.next[k] -= dt;
    if (!quiet) {
      if (this.next.bird <= 0) this.next.bird = this.spawnBird() ? rand(13, 30) : rand(4, 8);
      if (this.next.runner <= 0) this.next.runner = this.spawnRunner() ? rand(26, 48) : rand(8, 14);
      if (this.next.butterfly <= 0) this.next.butterfly = this.spawnButterfly() ? rand(30, 60) : rand(8, 16);
    }
    for (const bd of [...this.birds]) this.updateBird(bd, dt, time);
    for (const r of [...this.runners]) this.updateRunner(r, dt, time);
    for (const f of [...this.flutters]) this.updateFlutter(f, dt, time);
    this.updateMoths(dt, time, quiet);
  }

  // Tiny things are drawn at least this many art pixels long, so they never flicker in and out.
  minScale(len, px = 2.5) { const c = this.board.artCloseness || this.board.closeness || 17; return Math.max(1, px / (len * c)); }

  mesh(geo, parent, mat = this.mat) { const m = new THREE.Mesh(geo, mat); m.castShadow = false; m.receiveShadow = true; parent.add(m); return m; }

  settled(i) { return !!this.board.cells[i] && this.clock - this.placedAt[i] > 3 && !this.taken.has(i); }

  cellPoint(i, dx, y, dz, out) { const q = this.board.layout.posOf(i); return out.set(q.x + dx, (this.board.lift[i] || 0) + y, q.z + dz); }

  towardCamera() { const y = this.board.yaw || 0; return { x: Math.sin(y), z: Math.cos(y) }; }

  // A point given in a deck's own frame (a across the boards, b along them), as an offset from the cell.
  deck(a, b) { const cr = Math.cos(DECK_TURN), sr = Math.sin(DECK_TURN); return [a * cr + b * sr, -a * sr + b * cr]; }
  // A point r out from a deck's middle towards its corner k (corners at k·60° from +x).
  corner(k, r, turn = 0) { const a = k * SIXTH + turn; return [Math.cos(a) * r, Math.sin(a) * r]; }

  // Height of a tower's roof r out from its middle, in the direction `ang` (atan2(x, z)): the six-sided
  // cone's ridges run out at 30° + k·60°, its faces between them.
  roofY(r, ang) {
    const S = this.board.shape, off = wrap(ang - Math.round(ang / SIXTH) * SIXTH);
    const edge = (S.roofR * Math.cos(Math.PI / 6)) / Math.cos(off);
    return S.roofBase + Math.max(0, 1 - r / edge) * S.roofH;
  }

  craneOn(p, i) { return this.board.st.cranes.pool[p].some(c => c.on && c.hub === i); }

  // The side of a deck a squirrel climbs: of the six sides (each facing a neighbour), the one most
  // towards the camera with no gangway leaving it. Returns its outward direction.
  sideToCamera(i) {
    const b = this.board, f = this.towardCamera(), n = this.n, r = Math.floor(i / n), c = i % n;
    const opts = this.dirs.map((d, k) => ({ k, x: d.x, z: d.z, dot: d.x * f.x + d.z * f.z })).filter(o => o.dot > 0.2).sort((u, v) => v.dot - u.dot);
    for (const o of opts) {
      const rr = r + DIRS[o.k][0], cc = c + DIRS[o.k][1];
      if (!(rr >= 0 && cc >= 0 && rr < n && cc < n && b.cells[rr * n + cc] === WOOD)) return o;
    }
    return null;
  }

  // ---- perches ---------------------------------------------------------------------------------------

  // Where a bird can land: the corners and boards of a deck, tower roofs, and the cranes, hoists and nests.
  perches() {
    const b = this.board, S = b.shape, N = this.n * this.n, cells = b.cells, out = [];
    const f = this.towardCamera();
    for (let i = 0; i < N; i++) {
      if (!this.settled(i)) continue;
      if (cells[i] === WOOD) {
        // the deck's corners, away from the lantern (which stands between corners 0 and 1)
        for (let k = 2; k < 6; k++) { const [x, z] = this.corner(k, 0.32); out.push({ cell: i, kind: 'corner', ground: true, w: 0.6, local: [x, S.deckTop, z] }); }
        // on the boards, clear of the lantern (front right) and of a crane's mast and crew
        const [x, z] = this.craneOn(WOOD, i) ? this.deck(rand(-0.16, -0.04), rand(0.12, 0.2)) : this.deck(rand(-0.14, 0.12), rand(-0.14, 0.08));
        out.push({ cell: i, kind: 'plank', ground: true, w: 1.2, local: [x, S.deckTop, z] });
      } else if (!this.craneOn(STONE, i)) {
        for (let k = 0; k < 6; k++) {
          const a = k * SIXTH + Math.PI / 6, dx = Math.sin(a), dz = Math.cos(a);
          if (dx * f.x + dz * f.z < -0.3) continue;     // behind the finial: out of sight
          const r = 0.25;
          out.push({ cell: i, kind: 'roof', ground: true, w: 0.7, local: [dx * r, this.roofY(r, a), dz * r], face: a });
        }
      }
    }
    for (const p of [WOOD, STONE]) for (const c of b.st.cranes.pool[p]) {
      if (!c.on || c.s < 1 || !this.settled(c.hub)) continue;
      const nest = this.nests.find(n => n.c === c && n.s >= 1);
      if (nest) out.push({ cell: c.hub, kind: 'nest', w: 5, parent: nest.mesh, local: [0, 0.018, 0], crane: c, high: true });
      if (p === WOOD) {
        out.push({ cell: c.hub, kind: 'crane', w: 1.6, parent: c.jib, local: [-0.105, 0.052, 0], crane: c, high: true });
        out.push({ cell: c.hub, kind: 'crane', w: 1.4, parent: c.jib, local: [0.2, 0.064, 0], crane: c, high: true });
      } else out.push({ cell: c.hub, kind: 'crane', w: 2.4, parent: c.frame, local: [0, 0.512, 0], crane: c, high: true });
    }
    return out;
  }

  spotPos(s, out) {
    if (s.parent) { s.parent.updateWorldMatrix(true, false); return s.parent.localToWorld(out.set(s.local[0], s.local[1], s.local[2])); }
    return this.cellPoint(s.cell, s.local[0], s.local[1], s.local[2], out);
  }

  // The way a perch faces, for a bird riding a turning crane.
  spotYaw(s) { if (!s.parent) return 0; const e = s.parent.matrixWorld.elements; return Math.atan2(e[8], e[10]); }

  spotValid(s) {
    const b = this.board;
    if (!b.cells[s.cell]) return false;
    if (s.crane) { const c = s.crane; if (!c.on || c.s < 1 || c.hub !== s.cell) return false; }
    return true;
  }

  // ---- birds -------------------------------------------------------------------------------------------

  spawnBird() {
    if (this.birds.length >= 3) return false;
    const spots = this.perches();
    if (!spots.length) return false;
    const sp = pickW(BIRDS);
    // crows keep to the high places; the small birds like a crane too
    let pool = sp.high ? spots.filter(s => s.high || s.kind === 'roof') : spots;
    if (!pool.length) pool = spots;
    const first = pickW(pool);
    const flock = !sp.high && Math.random() < 0.3 ? 1 + (Math.random() < 0.4 ? 1 : 0) : 0;
    const chosen = [first];
    if (flock) {
      // others of the flock settle on neighbouring pieces
      const q0 = this.board.layout.posOf(first.cell);
      const near = spots.filter(s => s.cell !== first.cell && !s.parent && (() => { const q = this.board.layout.posOf(s.cell); return Math.hypot(q.x - q0.x, q.z - q0.z) < 2.3; })());
      for (let k = 0; k < flock && near.length; k++) {
        const s = pick(near);
        if (chosen.some(c => c.cell === s.cell)) continue;
        chosen.push(s);
      }
    }
    // they all come in from the same side of the sky
    const a = Math.random() * Math.PI * 2;
    chosen.forEach((s, k) => this.addBird(k ? pickW(BIRDS.filter(x => !x.high)) : sp, s, a + rand(-0.25, 0.25), k * rand(0.25, 0.6)));
    return true;
  }

  addBird(sp, spot, angle, delay = 0) {
    const g = this.geo.birds[sp.name], group = new THREE.Group();
    this.mesh(g.body, group);
    const head = new THREE.Group(); head.position.set(0, 0.06, 0.03); group.add(head); this.mesh(g.head, head);
    const wings = [-1, 1].map(side => { const w = new THREE.Group(); w.position.set(side * 0.024, 0.058, 0.002); w.scale.x = side; group.add(w); this.mesh(g.wing, w); return w; });
    group.visible = false;
    this.root.add(group);
    const target = this.spotPos(spot, new THREE.Vector3());
    const dist = rand(7, 9.5);
    const p0 = new THREE.Vector3(target.x + Math.sin(angle) * dist, target.y + rand(3.5, 5), target.z + Math.cos(angle) * dist);
    const p1 = new THREE.Vector3((p0.x + target.x) / 2, target.y + rand(1.2, 2), (p0.z + target.z) / 2);
    const bd = { sp, group, head, wings, spot, state: 'in', t: -delay, dur: rand(2.3, 3), p0, p1, p2: null, yaw: angle + Math.PI, flap: rand(7, 9), off: new THREE.Vector3(),
      act: null, gap: rand(0.4, 1), stay: rand(6, 15), look: 0, pitch: 0, rel: 0, prev: p0.clone(), leaveIn: -1 };
    group.position.copy(p0);
    this.taken.set(spot.cell, bd);
    this.birds.push(bd);
    this.counts.birds++;
    return bd;
  }

  takeOff(bd, startled = false) {
    if (bd.state === 'out') return;
    if (bd.spot && this.taken.get(bd.spot.cell) === bd) this.taken.delete(bd.spot.cell);
    if (bd.t < 0) { this.root.remove(bd.group); this.birds.splice(this.birds.indexOf(bd), 1); return; }   // had not shown up yet
    const P = bd.group.position;
    // away from the board's middle, more or less
    const mid = this.board.layout.pos((this.n - 1) / 2, (this.n - 1) / 2);
    const a = Math.atan2(P.x - mid.x, P.z - mid.z) + rand(-0.9, 0.9);
    bd.state = 'out'; bd.t = 0; bd.dur = startled ? rand(1.4, 1.8) : rand(2.2, 2.9);
    bd.p0 = P.clone();
    bd.p1 = new THREE.Vector3(P.x + Math.sin(a) * 1.1, P.y + rand(0.7, 1.1), P.z + Math.cos(a) * 1.1);
    bd.p2 = new THREE.Vector3(P.x + Math.sin(a) * 10, P.y + rand(4, 5.5), P.z + Math.cos(a) * 10);
    bd.flap = startled ? rand(10, 12) : rand(7, 9);
    bd.act = null; bd.off.set(0, 0, 0); bd.pitch = 0;
  }

  updateBird(bd, dt, time) {
    bd.t += dt;
    if (bd.leaveIn >= 0) { bd.leaveIn -= dt; if (bd.leaveIn < 0) { this.takeOff(bd, true); if (!this.birds.includes(bd)) return; } }
    if (bd.t < 0) return;
    const G = bd.group, P = G.position;
    G.scale.setScalar(bd.sp.scale * this.minScale(0.09 * bd.sp.scale));
    G.visible = true;
    const [wl, wr] = bd.wings;
    const setWings = a => { wl.rotation.z = a; wr.rotation.z = a; };   // each wing is mirrored: a > 0 raises both
    const flapping = () => { const w = Math.sin(time * bd.flap * Math.PI * 2); setWings(w > 0 ? 0.95 * w : 0.55 * w); };
    if (bd.state === 'in') {
      if (!this.spotValid(bd.spot)) { this.takeOff(bd, true); return; }
      const u = clamp(bd.t / bd.dur, 0, 1), k = 1 - (1 - u) * (1 - u);
      bez(P, bd.p0, bd.p1, this.spotPos(bd.spot, _a), k);
      if (u < 0.8) flapping(); else setWings(u < 0.94 ? 0.12 : 0.7);   // a glide, then a flare to land
      this.faceMotion(bd, dt);
      if (u >= 1) {
        bd.state = 'perch'; bd.t = 0;
        if (bd.spot.face != null) bd.yaw = bd.spot.face;
        bd.rel = bd.yaw - this.spotYaw(bd.spot);
        if (Math.random() < 0.55) this.board.sound(bd.sp.high ? 'caw' : 'chirp');
      }
    } else if (bd.state === 'perch') {
      if (!this.spotValid(bd.spot)) { this.takeOff(bd, true); return; }
      this.spotPos(bd.spot, P).add(bd.off);
      setWings(-1.4);
      // little things to do: look about, peck, hop, turn, ruffle
      if (!bd.act) {
        bd.gap -= dt;
        if (bd.gap <= 0) {
          const kinds = ['look', 'look', 'turn', 'ruffle'];
          if (bd.spot.ground) kinds.push('peck', 'peck', 'hop', 'hop');
          const A = bd.act = { kind: pick(kinds), t: 0 };
          if (A.kind === 'look') { bd.look = rand(-1.1, 1.1); A.dur = 0.2; }
          if (A.kind === 'turn') { A.from = bd.rel; A.to = bd.rel + rand(-1.6, 1.6); A.dur = 0.25; }
          if (A.kind === 'peck') A.dur = rand(0.45, 0.7);
          if (A.kind === 'ruffle') A.dur = 0.3;
          if (A.kind === 'hop') {
            const r = bd.spot.kind === 'roof' ? 0.035 : 0.05, ang = Math.random() * Math.PI * 2, d = r * Math.sqrt(Math.random());
            A.from = bd.off.clone(); A.to = new THREE.Vector3(Math.sin(ang) * d, 0, Math.cos(ang) * d);
            if (bd.spot.kind === 'roof') {
              // stay on the slope: work out the roof's height under the new spot
              const L = bd.spot.local, nx = L[0] + A.to.x, nz = L[2] + A.to.z;
              A.to.y = this.roofY(Math.hypot(nx, nz), Math.atan2(nx, nz)) - L[1];
            }
            A.dur = 0.22;
            if (Math.hypot(A.to.x - A.from.x, A.to.z - A.from.z) > 0.005) bd.rel = Math.atan2(A.to.x - A.from.x, A.to.z - A.from.z);
          }
        }
      } else {
        const A = bd.act; A.t += dt;
        const u = clamp(A.t / A.dur, 0, 1);
        if (A.kind === 'turn') bd.rel = A.from + (A.to - A.from) * smooth(u);
        if (A.kind === 'peck') bd.pitch = 0.9 * Math.abs(Math.sin(u * Math.PI * 2));
        if (A.kind === 'ruffle') setWings(-1.4 + 0.5 * Math.sin(u * Math.PI));
        if (A.kind === 'hop') { bd.off.lerpVectors(A.from, A.to, u); P.y += 0.025 * Math.sin(u * Math.PI); }
        if (u >= 1) { bd.act = null; bd.pitch = 0; bd.gap = rand(0.5, 1.8); if (A.kind === 'hop') bd.off.copy(A.to); }
      }
      bd.yaw = bd.rel + this.spotYaw(bd.spot);
      if (bd.t > bd.stay) this.takeOff(bd);
    } else {
      const u = clamp(bd.t / bd.dur, 0, 1);
      bez(P, bd.p0, bd.p1, bd.p2, u * u);
      flapping();
      this.faceMotion(bd, dt);
      if (u >= 1) { this.root.remove(G); this.birds.splice(this.birds.indexOf(bd), 1); return; }
    }
    bd.head.rotation.y += (bd.look - bd.head.rotation.y) * Math.min(1, dt * 14);
    bd.head.rotation.x = bd.pitch;
    G.rotation.y = bd.yaw;
  }

  faceMotion(v, dt) {
    const P = v.group.position, dx = P.x - v.prev.x, dz = P.z - v.prev.z;
    if (dx * dx + dz * dz > 1e-8) v.yaw += wrap(Math.atan2(dx, dz) - v.yaw) * Math.min(1, dt * 10);
    v.prev.copy(P);
  }

  // ---- squirrels and marmots ---------------------------------------------------------------------------

  // Each side's built links between its own pieces, as neighbour lists.
  linkGraph(p) {
    const b = this.board, adj = new Map();
    for (const l of b.links.values()) {
      if (l.edge != null || l.b == null || l.p !== p || (l.s ?? 1) < 0.99 || b.cells[l.a] !== p || b.cells[l.b] !== p) continue;
      if (!adj.has(l.a)) adj.set(l.a, []);
      if (!adj.has(l.b)) adj.set(l.b, []);
      adj.get(l.a).push(l.b); adj.get(l.b).push(l.a);
    }
    return adj;
  }

  spawnRunner(side = 0) {
    if (this.runners.length) return false;
    const sides = side ? [side] : (Math.random() < 0.5 ? [WOOD, STONE] : [STONE, WOOD]);
    for (const p of sides) {
      const adj = this.linkGraph(p);
      // the marmot keeps off a tower whose roof has a hoist on it
      const ok = i => this.settled(i) && !(p === STONE && this.craneOn(STONE, i));
      const starts = [...adj.keys()].filter(ok);
      if (!starts.length) continue;
      const path = [pick(starts)];
      const steps = 1 + Math.floor(Math.random() * 3);
      for (let k = 0; k < steps; k++) {
        const opts = (adj.get(path[path.length - 1]) || []).filter(j => !path.includes(j) && ok(j));
        if (!opts.length) break;
        path.push(pick(opts));
      }
      if (path.length < 2) continue;
      this.addRunner(p, path);
      return true;
    }
    return false;
  }

  addRunner(p, path) {
    const g = p === WOOD ? this.geo.squirrel : this.geo.marmot, group = new THREE.Group();
    this.mesh(g.feet, group);
    const torso = new THREE.Group(); torso.position.set(0, 0.012, -0.03); group.add(torso);
    const body = this.mesh(g.torso, torso); body.position.set(0, -0.012, 0.03);
    const head = new THREE.Group(); head.position.set(0, p === WOOD ? 0.046 : 0.054, p === WOOD ? 0.085 : 0.09); torso.add(head); this.mesh(g.head, head);
    // the squirrel's plume stands behind it whether it runs or sits up; the marmot's stub goes with its body
    const tail = new THREE.Group();
    if (p === WOOD) { tail.position.set(0, 0.02, -0.032); group.add(tail); } else { tail.position.set(0, 0.03, -0.002); torso.add(tail); }
    this.mesh(g.tail, tail);
    group.scale.setScalar(0.001);
    group.visible = false;
    this.root.add(group);
    const f = this.towardCamera();
    const r = { p, group, torso, head, tail, cells: path, steps: p === WOOD ? this.squirrelSteps(path) : this.marmotSteps(path),
      k: 0, t: 0, yaw: Math.atan2(f.x, f.z), look: 0, state: 'go' };
    for (const c of path) this.taken.set(c, r);
    this.runners.push(r);
    this.counts.runners++;
    return r;
  }

  squirrelSteps(path) {
    const b = this.board, S = b.shape, L = b.layout, steps = [];
    const pt = (c, [x, z], y) => ({ fn: out => this.cellPoint(c, x, y, z, out) });
    const spot = c => pt(c, this.craneOn(WOOD, c) ? this.deck(-0.12, 0.15) : this.deck(rand(-0.08, 0.08), rand(-0.08, 0.06)), S.deckTop);
    const between = (a, c, f, y) => ({ fn: out => { const qa = L.posOf(a), qc = L.posOf(c); const la = b.lift[a] || 0, lc = b.lift[c] || 0; return out.set(qa.x + (qc.x - qa.x) * f, y + la + (lc - la) * f, qa.z + (qc.z - qa.z) * f); } });
    const first = path[0], last = path[path.length - 1];
    // up the side of the deck that faces the camera (or out from behind the lantern, if those sides are
    // built over), to the middle, along each gangway, and down the far deck's side
    const e0 = this.sideToCamera(first), e1 = this.sideToCamera(last);
    if (e0) steps.push({ type: 'appear', from: pt(first, [e0.x * 0.42, e0.z * 0.42], 0.06), to: pt(first, [e0.x * 0.31, e0.z * 0.31], S.deckTop), dur: 0.55 });
    else steps.push({ type: 'appear', from: pt(first, this.deck(0.2, -0.2), S.deckTop), to: pt(first, this.deck(0.18, -0.18), S.deckTop), dur: 0.35 });
    steps.push({ type: 'run', to: spot(first), speed: 0.9, hop: 0.018 });
    steps.push({ type: 'sit', dur: rand(0.8, 2) });
    for (let k = 1; k < path.length; k++) {
      const a = path[k - 1], c = path[k];
      steps.push({ type: 'run', to: between(a, c, 0.36, S.walkTop), speed: 1.1, hop: 0.02 });
      steps.push({ type: 'run', to: between(a, c, 0.64, S.walkTop), speed: 1.1, hop: 0.02 });
      steps.push({ type: 'run', to: spot(c), speed: 1.1, hop: 0.02 });
      if (k === path.length - 1 || Math.random() < 0.5) steps.push({ type: 'sit', dur: rand(0.6, 1.8) });
    }
    if (e1) {
      steps.push({ type: 'run', to: pt(last, [e1.x * 0.31, e1.z * 0.31], S.deckTop), speed: 1, hop: 0.018 });
      steps.push({ type: 'hide', to: pt(last, [e1.x * 0.42, e1.z * 0.42], 0.06), dur: 0.5 });
    } else steps.push({ type: 'hide', to: spot(last), dur: 0.35 });
    return steps;
  }

  marmotSteps(path) {
    const b = this.board, S = b.shape, L = b.layout, steps = [];
    const wall = (a, c, dy = 0) => ({ fn: out => { const qa = L.posOf(a), qc = L.posOf(c); return out.set((qa.x + qc.x) / 2, S.wallTop + dy + ((b.lift[a] || 0) + (b.lift[c] || 0)) / 2, (qa.z + qc.z) / 2); } });
    const angTo = (c, o) => { const q = L.posOf(c), p = L.posOf(o); return Math.atan2(p.x - q.x, p.z - q.z); };
    const rim = (c, a) => ({ fn: out => this.cellPoint(c, Math.sin(a) * 0.25, this.roofY(0.25, a), Math.cos(a) * 0.25, out) });
    // out of a chink in the first wall, up on each tower and round its roof, and back into a wall
    steps.push({ type: 'appear', from: wall(path[0], path[1], -0.07), to: wall(path[0], path[1]), dur: 0.4 });
    steps.push({ type: 'sit', dur: rand(1.4, 3), whistle: Math.random() < 0.4 });
    for (let k = 1; k < path.length; k++) {
      const c = path[k], from = path[k - 1], a0 = angTo(c, from);
      steps.push({ type: 'jump', to: rim(c, a0), dur: 0.42, h: 0.09 });
      if (k < path.length - 1) {
        const d = wrap(angTo(c, path[k + 1]) - a0), n = Math.max(1, Math.round(Math.abs(d) / 0.4));
        for (let j = 1; j <= n; j++) steps.push({ type: 'run', to: rim(c, a0 + (d * j) / n), speed: 0.55, hop: 0.008 });
        if (Math.random() < 0.4) steps.push({ type: 'sit', dur: rand(0.6, 1.4) });
        steps.push({ type: 'jump', to: wall(c, path[k + 1]), dur: 0.38, h: 0.05 });
        if (Math.random() < 0.5) steps.push({ type: 'sit', dur: rand(0.6, 1.6), whistle: Math.random() < 0.2 });
      } else {
        steps.push({ type: 'sit', dur: rand(1.2, 2.6), whistle: Math.random() < 0.3 });
        steps.push({ type: 'jump', to: wall(from, c), dur: 0.4, h: 0.06 });
        steps.push({ type: 'hide', to: wall(from, c, -0.07), dur: 0.35 });
      }
    }
    return steps;
  }

  // Startled (or the ground went from under it): it ducks out of sight where it is.
  bolt(r, now = false) {
    if (r.state === 'gone' || r.state === 'bolt') return;
    r.state = 'bolt'; r.t = 0; r.boltDur = now ? 0.12 : 0.28; r.s0 = r.group.scale.x;
  }

  updateRunner(r, dt, time) {
    const b = this.board, G = r.group, P = G.position;
    const full = this.minScale(0.13);
    const done = () => { this.root.remove(G); this.runners.splice(this.runners.indexOf(r), 1); for (const c of r.cells) if (this.taken.get(c) === r) this.taken.delete(c); };
    if (r.state === 'bolt') {
      r.t += dt;
      const u = clamp(r.t / r.boltDur, 0, 1);
      G.scale.setScalar(Math.max(0.001, r.s0 * (1 - u)));
      P.y -= dt * 0.25;
      if (u >= 1) { r.state = 'gone'; done(); }
      return;
    }
    if (r.cells.some(c => b.cells[c] !== r.p)) { this.bolt(r, true); return; }
    const st = r.steps[r.k];
    if (!st) { done(); return; }
    G.visible = true;
    r.t += dt;
    let pose = 'run', u = 0;
    if (st.type === 'appear' || st.type === 'hide') {
      u = clamp(r.t / st.dur, 0, 1);
      const a = st.type === 'appear' ? st.from.fn(_a) : (st.start || (st.start = P.clone()));
      const c = st.to.fn(_b);
      P.lerpVectors(a, c, smooth(u));
      const grow = st.type === 'appear' ? clamp(u / 0.5, 0, 1) : 1 - clamp((u - 0.5) / 0.5, 0, 1);
      G.scale.setScalar(Math.max(0.001, full * grow));
      const d = _c.subVectors(c, a);
      if (Math.abs(d.x) + Math.abs(d.z) > 0.01) r.yaw = Math.atan2(d.x, d.z);
      pose = Math.abs(d.y) > 0.05 ? 'climb' : 'run';
    } else if (st.type === 'run' || st.type === 'jump') {
      if (!st.start) st.start = P.clone();
      const c = st.to.fn(_b), dist = Math.max(0.001, Math.hypot(c.x - st.start.x, c.z - st.start.z));
      const dur = st.type === 'jump' ? st.dur : dist / st.speed;
      u = clamp(r.t / dur, 0, 1);
      P.lerpVectors(st.start, c, u);
      if (st.type === 'jump') P.y += st.h * 4 * u * (1 - u);
      else P.y += st.hop * Math.abs(Math.sin((u * dist / (r.p === WOOD ? 0.09 : 0.06)) * Math.PI));
      if (dist > 0.01) r.yaw += wrap(Math.atan2(c.x - st.start.x, c.z - st.start.z) - r.yaw) * Math.min(1, dt * 16);
      G.scale.setScalar(full);
      pose = st.type === 'jump' ? 'leap' : 'run';
    } else if (st.type === 'sit') {
      u = clamp(r.t / st.dur, 0, 1);
      G.scale.setScalar(full);
      pose = 'sit';
      if (st.whistle && !st.whistled && r.t > 0.4) { st.whistled = true; this.board.sound('whistle'); }
      if (st.next == null) st.next = 0.3;
      st.next -= dt;
      if (st.next <= 0) { r.look = rand(-1, 1); st.next = rand(0.4, 1); }
    }
    // pose: sitting up on the haunches, crouched for a leap, climbing, or bounding along
    const sit = r.p === WOOD ? -0.7 : -0.95;
    const up = pose === 'sit' ? sit : pose === 'leap' ? -0.25 : pose === 'climb' ? -0.9 : -0.06 * Math.abs(Math.sin(time * 18));
    r.torso.rotation.x += (up - r.torso.rotation.x) * Math.min(1, dt * 12);
    r.head.rotation.x = -r.torso.rotation.x * 0.8;
    r.head.rotation.y += ((pose === 'sit' ? r.look : 0) - r.head.rotation.y) * Math.min(1, dt * 10);
    // the plume streams back as it runs and flicks while it sits
    const tail = r.p === WOOD ? (pose === 'sit' ? 0.12 * Math.sin(time * 5) + (Math.sin(time * 1.7) > 0.93 ? 0.35 : 0) : -0.55 + 0.12 * Math.sin(time * 14)) : (pose === 'sit' ? 0.25 * Math.sin(time * 5) : 0.1 * Math.sin(time * 14));
    r.tail.rotation.x += (tail - r.tail.rotation.x) * Math.min(1, dt * 14);
    G.rotation.y = r.yaw;
    if (u >= 1) { r.k++; r.t = 0; }
  }

  // ---- butterflies (by day, up close) and moths (round the lanterns after dusk) ----------------------------

  spawnButterfly(force = false) {
    const b = this.board;
    if (this.flutters.length || (!force && (b.world.tod.lamp > 0.6 || (b.closeness || 0) < 28))) return false;
    const spots = this.perches().filter(s => !s.parent);
    if (!spots.length) return false;
    const spot = pick(spots);
    const g = this.geo.butterfly, group = new THREE.Group();
    this.mesh(g.body, group);
    const wg = pick(g.wings);
    const wings = [-1, 1].map(side => { const w = new THREE.Group(); w.scale.x = side; group.add(w); this.mesh(wg, w); return w; });
    this.root.add(group);
    const target = this.spotPos(spot, new THREE.Vector3()), a = Math.random() * Math.PI * 2;
    const p0 = new THREE.Vector3(target.x + Math.sin(a) * 3, target.y + 0.9, target.z + Math.cos(a) * 3);
    const f = { group, wings, spot, state: 'in', t: 0, dur: 3.2, p0, p1: new THREE.Vector3((p0.x + target.x) / 2, target.y + 0.6, (p0.z + target.z) / 2), dance: rand(3, 6), land: rand(1.6, 3.2), w: rand(1.6, 2.4) * (Math.random() < 0.5 ? 1 : -1), yaw: 0, prev: p0.clone(), phase: Math.random() * 6 };
    group.position.copy(p0);
    this.taken.set(spot.cell, f);
    this.flutters.push(f);
    this.counts.butterflies++;
    return true;
  }

  flutterOff(f) {
    if (f.state === 'out') return;
    if (this.taken.get(f.spot.cell) === f) this.taken.delete(f.spot.cell);
    const P = f.group.position, a = Math.random() * Math.PI * 2;
    f.state = 'out'; f.t = 0; f.dur = 3;
    f.p0 = P.clone(); f.p1 = new THREE.Vector3(P.x + Math.sin(a) * 0.8, P.y + 0.5, P.z + Math.cos(a) * 0.8);
    f.p2 = new THREE.Vector3(P.x + Math.sin(a) * 4, P.y + 1.5, P.z + Math.cos(a) * 4);
  }

  updateFlutter(f, dt, time) {
    f.t += dt;
    const P = f.group.position, [wl, wr] = f.wings;
    f.group.scale.setScalar(this.minScale(0.07, 2));
    let beat = 0.25 + 1.1 * Math.abs(Math.sin(time * 15 + f.phase));
    if (f.state !== 'out' && !this.spotValid(f.spot)) this.flutterOff(f);
    const wob = _c.set(Math.sin(time * 5.3 + f.phase) * 0.03, Math.sin(time * 7.1 + f.phase) * 0.025, Math.cos(time * 4.7 + f.phase) * 0.03);
    if (f.state === 'in') {
      const u = clamp(f.t / f.dur, 0, 1);
      bez(P, f.p0, f.p1, this.spotPos(f.spot, _a).add(_b.set(0, 0.1, 0)), smooth(u)).add(wob.multiplyScalar(1 - u * u));
      if (u >= 1) { f.state = 'dance'; f.t = 0; }
    } else if (f.state === 'dance') {
      // flitting round the piece, never wider than its own cell
      const c = this.spotPos(f.spot, _a), a = f.t * f.w + f.phase, r = 0.1 + 0.05 * Math.sin(f.t * 1.3);
      const fade = clamp(f.t / 0.6, 0, 1);
      P.set(c.x + Math.sin(a) * r * fade, c.y + 0.1 + 0.04 * Math.sin(f.t * 3) * fade, c.z + Math.cos(a) * r * fade).add(wob.multiplyScalar(fade));
      if (f.t > f.dance) { f.state = 'settle'; f.t = 0; f.from = P.clone(); }
    } else if (f.state === 'settle') {
      const c = this.spotPos(f.spot, _a), u = clamp(f.t / 0.6, 0, 1);
      P.lerpVectors(f.from, c, smooth(u));
      if (u >= 1) beat = 0.15 + 0.5 * Math.abs(Math.sin(time * 2.2 + f.phase));   // resting, wings slowly working
      if (f.t > 0.6 + f.land) this.flutterOff(f);
    } else {
      const u = clamp(f.t / f.dur, 0, 1);
      bez(P, f.p0, f.p1, f.p2, u).add(wob);
      if (u >= 1) { this.root.remove(f.group); this.flutters.splice(this.flutters.indexOf(f), 1); return; }
    }
    wl.rotation.z = beat; wr.rotation.z = beat;
    if (f.state !== 'settle') this.faceMotion(f, dt); else f.prev.copy(P);
    f.group.rotation.y = f.yaw;
  }

  // Moths: one-pixel points circling each lit lantern once night falls.
  updateMoths(dt, time, quiet) {
    const b = this.board, st = b.st, night = clamp((b.world.tod.lamp - 0.7) / 0.9, 0, 1);
    const lit = [];
    if (night > 0) for (let i = 0; i < this.n * this.n; i++) if (b.cells[i] && st.lamp.s[i] > 0.6) lit.push(i);
    const want = Math.round(Math.min(10, lit.length * 0.8) * night);
    this.moths = this.moths.filter(m => (m.life -= dt) > 0 && b.cells[m.cell] && st.lamp.s[m.cell] > 0.3);
    if (this.moths.length < want && !quiet && Math.random() < dt * 1.5) {
      this.moths.push({ cell: pick(lit), life: rand(10, 24), r: rand(0.05, 0.1), w: rand(2.4, 3.8) * (Math.random() < 0.5 ? 1 : -1), phase: Math.random() * 6.3, h: rand(-0.02, 0.04) });
    }
    while (this.moths.length > want + 2) this.moths.pop();
    for (const m of this.moths) {
      const g = st.glassAt(m.cell, b.cells[m.cell]);
      const a = m.phase + time * m.w + Math.sin(time * 7.3 + m.phase) * 0.7;
      const r = m.r * (1 + 0.35 * Math.sin(time * 3.7 + m.phase));
      // a point that lasts a frame or two, whatever the frame rate: a moth with the faintest blur behind it
      b.fx.emit(g.x + Math.sin(a) * r, g.y + m.h + 0.025 * Math.sin(time * 5.1 + m.phase), g.z + Math.cos(a) * r, { color: MOTH, size: 1, life: Math.max(0.07, dt * 1.7), alpha: 0.95 });
    }
  }

  // ---- nature reclaiming old pieces -------------------------------------------------------------------------

  // Faces of a tower (k·60° round from +z) that a wall or a bank wall leaves by: nothing grows there.
  blockedFaces(i, p) {
    if (p !== STONE) return 0;
    const b = this.board, n = this.n, r = Math.floor(i / n), c = i % n;
    let m = 0;
    DIRS.forEach(([dr, dc], k) => {
      const rr = r + dr, cc = c + dc;
      if (rr >= 0 && cc >= 0 && rr < n && cc < n && b.cells[rr * n + cc] === STONE) m |= 1 << this.faceOf[k];
    });
    // the bank walls run out of a corner, between two faces
    for (const [edge, on] of [['up', r === 0], ['down', r === n - 1]]) {
      if (!on) continue;
      const [ox, oz] = b.outward[edge];
      const v = ((Math.round((Math.atan2(ox, oz) - Math.PI / 6) / SIXTH) % 6) + 6) % 6;
      m |= (1 << v) | (1 << ((v + 1) % 6));
    }
    return m;
  }

  // What grows on the piece at cell i, stage by stage. It is seeded by the cell, so a piece always grows
  // the same way; it keeps off the faces in `blocked` and shows itself on the side the camera sees.
  growthPlan(i, p, blocked) {
    const S = this.board.shape, rnd = seeded(i * 7 + p * 101 + this.n * 13), f = this.towardCamera();
    const R = (a, c) => a + rnd() * (c - a);
    const P = list => list[Math.floor(rnd() * list.length)];
    const facing = a => Math.sin(a) * f.x + Math.cos(a) * f.z;
    const moss = (at, size, rot = [0, 0, 0], col = P(MOSS)) => ({ kind: 'moss', at, size, rot, col });
    const mush = (at, s) => ({ kind: 'mush', at, size: [s, s, s], rot: [0, R(0, 3), 0], col: CAP[p] });
    // a fern: three blades fanning up and out from a point, leaning towards `a`
    const fern = (x, y, z, a, h = 0.06) => [-0.55, 0, 0.55].map((ph, k) => {
      const th = 0.45 + k * 0.08, hh = h * (k === 1 ? 1 : 0.8);
      // the blade's axis after its tilts (Z, then X), before it is turned to face `a`
      const ax = -Math.sin(ph), ay = Math.cos(ph) * Math.cos(th), az = Math.cos(ph) * Math.sin(th);
      const cx = ax * Math.cos(a) + az * Math.sin(a), cz = -ax * Math.sin(a) + az * Math.cos(a);
      return moss([x + cx * hh / 2, y + ay * hh / 2, z + cz * hh / 2], [0.02, hh, 0.008], [th, a, ph], FERN[k % 3]);
    });
    const stages = [];
    if (p === STONE) {
      // faces of the base are at k·60°, its corners (and the ledge where the middle tier steps in) between
      const open = [0, 1, 2, 3, 4, 5].filter(k => !(blocked >> k & 1)).sort((a, c) => facing(c * SIXTH) - facing(a * SIXTH));
      const corners = [0, 1, 2, 3, 4, 5].filter(v => !(blocked >> v & 1 && blocked >> ((v + 1) % 6) & 1)).sort((a, c) => facing((c + 0.5) * SIXTH) - facing((a + 0.5) * SIXTH));
      const takeFace = (j, avoid = -1) => { const list = open.filter(k => k !== avoid); return list.length ? list[Math.min(list.length - 1, j)] : -1; };
      const apo = y => Math.cos(Math.PI / 6) * (0.36 - (y / (0.2 * S.K)) * 0.02) * S.K;   // the base's half-width at height y
      const onBase = (a, y, along = 0, out = 0.004) => [Math.sin(a) * (apo(y) + out) + Math.cos(a) * along, y, Math.cos(a) * (apo(y) + out) - Math.sin(a) * along];
      const midApo = Math.cos(Math.PI / 6) * 0.3 * S.K + 0.004;
      const ledge = (v, r = 0.345) => { const a = (v + 0.5) * SIXTH; return [Math.sin(a) * r, S.ledge, Math.cos(a) * r, a]; };
      // 1. a patch of moss low on a face the camera sees (above the rim, which stays clear)
      const f1 = takeFace(rnd() < 0.6 ? 0 : 1);
      if (f1 >= 0) { const a = f1 * SIXTH; stages.push([moss(onBase(a, 0.085, R(-0.04, 0.04)), [0.12, 0.045, 0.012], [0, a, 0]), moss(onBase(a, 0.118, R(-0.05, 0.05)), [0.05, 0.025, 0.012], [0, a, 0])]); }
      else stages.push([]);
      // 2. a fern on the ledge where the middle tier steps in
      if (corners.length) { const [x, y, z, a] = ledge(corners[Math.floor(rnd() * Math.min(2, corners.length))]); stages.push(fern(x, y, z, a)); }
      else stages.push([]);
      // 3. ivy climbing a face and on up the middle tier, round the side away from any wall
      const f3 = takeFace(rnd() < 0.5 ? 0 : 1, f1);
      if (f3 >= 0) {
        const a = f3 * SIXTH, ivy = [0.075, 0.125, 0.175].map((y, k) => moss(onBase(a, y, k % 2 ? 0.024 : -0.022), [0.046, 0.04, 0.01], [0, a, 0], MOSS[k % 2 ? 1 : 2]));
        const sides = rnd() < 0.5 ? [1, -1] : [-1, 1];
        const s = sides.find(t => !(blocked >> ((f3 + t + 6) % 6) & 1)) ?? sides[0];
        const am = a + s * Math.PI / 6, clear = !(blocked >> ((f3 + s + 6) % 6) & 1);
        for (const [k, y] of (clear ? [0.25, 0.3, 0.35, 0.39] : [0.25, 0.3]).entries()) {
          const al = k % 2 ? -0.02 : 0.02;
          ivy.push(moss([Math.sin(am) * midApo + Math.cos(am) * al, y, Math.cos(am) * midApo - Math.sin(am) * al], [0.044, 0.038, 0.01], [0, am, 0], MOSS[k % 2 ? 2 : 3]));
        }
        stages.push(ivy);
      } else stages.push([]);
      // 4. moss on the eaves of the roof, creeping up a ridge
      {
        const ridges = [0, 1, 2, 3, 4, 5].map(v => (v + 0.5) * SIXTH).sort((x, y) => facing(y) - facing(x));
        const a = ridges[Math.floor(rnd() * 3)], r = 0.31, tilt = Math.atan2(S.roofH, S.roofR);
        stages.push([
          moss([Math.sin(a) * r, this.roofY(r, a) + 0.004, Math.cos(a) * r], [0.1, 0.014, 0.055], [tilt, a, 0]),
          moss([Math.sin(a) * (r - 0.045), this.roofY(r - 0.045, a) + 0.008, Math.cos(a) * (r - 0.045)], [0.05, 0.014, 0.04], [tilt, a, 0], MOSS[3]),
        ]);
      }
      // 5. a second patch on another face, and toadstools on the ledge
      const f5 = takeFace(2, f1), items = [];
      if (f5 >= 0) { const a = f5 * SIXTH; items.push(moss(onBase(a, 0.08, R(-0.05, 0.05)), [0.1, 0.04, 0.012], [0, a, 0])); }
      if (corners.length) {
        const v = corners[Math.min(corners.length - 1, 1 + Math.floor(rnd() * 2))], a = (v + 0.5) * SIXTH, t = Math.cos(a), u = -Math.sin(a);
        const [x, y, z] = ledge(v, 0.35);
        items.push(mush([x + t * 0.026, y, z + u * 0.026], 0.72), mush([x - t * 0.024, y, z - u * 0.024], 0.52));
      }
      stages.push(items);
    } else {
      // the deck's six corners and the stilts under them, the ones the camera sees first; the lantern
      // stands between corners 0 and 1
      const posts = [0, 1, 2, 3, 4, 5].map(k => {
        const a = k * SIXTH, ox = Math.cos(a), oz = Math.sin(a);
        return { k, a, ox, oz, x: ox * S.stilt.r, z: oz * S.stilt.r, front: ox * f.x + oz * f.z + (rnd() - 0.5) * 0.3, lamp: k < 2 };
      }).sort((a, c) => c.front - a.front);
      const quiet = posts.filter(q => !q.lamp);                 // corners of the deck clear of the lantern
      const onDeck = (q, r, turn = 0) => { const [x, z] = this.corner(q.k, r, turn); return [x, S.deckTop, z]; };
      const patch = (q, col) => {
        const [x, y, z] = onDeck(q, 0.27);
        return [moss([x, y + 0.004, z], [0.085, 0.008, 0.065], [0, -q.a + (rnd() < 0.5 ? 0 : Math.PI / 2), 0], col),
          moss([x + R(-0.02, 0.02), y + 0.01, z + R(-0.02, 0.02)], [0.035, 0.012, 0.03], [0, -q.a, 0], MOSS[3])];
      };
      // 1. moss creeping into a corner of the boards, and a pair of toadstools beside it
      const c1 = quiet[0];
      stages.push([...patch(c1), mush(onDeck(c1, 0.27, 0.42), 0.8), mush(onDeck(c1, 0.26, -0.4), 0.6)]);
      // 2. moss climbing the foot of the front stilt, and a fern in another corner
      const c2 = quiet[1], st = posts[0];
      { const [x, , z] = onDeck(c2, 0.29); stages.push([moss([st.x, 0.08, st.z], [0.08, 0.07, 0.08], [0, -st.a, 0], MOSS[1]), ...fern(x, S.deckTop, z, Math.atan2(c2.ox, c2.oz), 0.055)]); }
      // 3. a cushion of moss on the very corner of the boards
      { const q = quiet[2] || quiet[0], [x, y, z] = onDeck(q, 0.36); stages.push([moss([x, y + 0.004, z], [0.07, 0.012, 0.06], [0, -q.a, 0], MOSS[2]), moss([x - q.ox * 0.012, y + 0.014, z - q.oz * 0.012], [0.03, 0.014, 0.03], [0, 0.4, 0], MOSS[3])]); }
      // 4. bracket fungus on the outside of a stilt
      { const q = posts[1], a = Math.atan2(q.ox, q.oz); stages.push([0.14, 0.2].map((y, k) => moss([q.x + q.ox * 0.04, y, q.z + q.oz * 0.04], [0.05 - k * 0.01, 0.012, 0.028], [0, a, 0], FUNGUS[k]))); }
      // 5. moss in a further corner, more toadstools
      const c5 = quiet[3] || quiet[1];
      stages.push([...patch(c5, MOSS[0]), mush(onDeck(c5, 0.28, 0.38), 0.75), mush(onDeck(c5, 0.25, -0.42), 0.55)]);
    }
    return stages.map((inst, k) => ({ at: AGES[k], s: 0, delay: 0, inst }));
  }

  clearGrowth(i) {
    const g = this.growth && this.growth[i];
    if (!g) return;
    this.growth[i] = null;
    for (let k = 0; k < PER.moss; k++) this.mossI.setMatrixAt(i * PER.moss + k, _zero);
    for (let k = 0; k < PER.mush; k++) this.mushI.setMatrixAt(i * PER.mush + k, _zero);
    this.mossI.instanceMatrix.needsUpdate = true; this.mushI.instanceMatrix.needsUpdate = true;
  }

  updateGrowth(dt, reduced) {
    const b = this.board, N = this.n * this.n, cells = b.cells;
    const known = this.born && this.now >= 0;
    const dim = b.winner ? b.dim : 1, dimChanged = Math.abs(dim - this.dimSeen) > 0.002;
    this.dimSeen = dim;
    const snap = reduced || this.growSnap, yaw = b.yaw || 0;
    // up close or not: fade the whole lot in or out together
    this.close = (b.closeness || 0) >= (this.close ? GROW_HIDE : GROW_SHOW);
    const show0 = this.show;
    this.show = reduced ? (this.close ? 1 : 0) : clamp(this.show + (this.close ? dt / 0.35 : -dt / 0.2), 0, 1);
    const showChanged = this.show !== show0;
    for (let i = 0; i < N; i++) {
      const p = cells[i];
      let g = this.growth[i];
      if (!p || !known || !(this.born[i] >= 0)) { if (g) this.clearGrowth(i); continue; }
      const mask = this.blockedFaces(i, p);
      if (!g || g.player !== p) { this.clearGrowth(i); g = this.growth[i] = { player: p, mask, yaw, stages: this.growthPlan(i, p, mask), fresh: true }; }
      else if (g.mask !== mask || g.yaw !== yaw) {
        // a wall now leaves by a face that had something on it (or the view turned): lay it out again
        const old = g.stages;
        this.clearGrowth(i);
        g.stages = this.growthPlan(i, p, mask); g.mask = mask; g.yaw = yaw; g.fresh = true;
        g.stages.forEach((s, k) => { s.s = old[k].s; s.delay = old[k].delay; });
        this.growth[i] = g;
      }
      const age = this.now - this.born[i];
      let dirty = g.fresh || b.active.has(i) || dimChanged || showChanged;
      g.fresh = false;
      for (const s of g.stages) {
        const want = age >= s.at ? 1 : 0;
        if (want && s.s < 1) {
          if (snap) { s.s = 1; dirty = true; continue; }
          if (s.delay === 0) s.delay = rand(1.2, 4);       // it grows a little after the move, quietly
          if (s.delay > 0) { s.delay -= dt; if (s.delay <= 0) s.delay = -1; continue; }
          s.s = Math.min(1, s.s + dt / 1.8); dirty = true;
        } else if (!want && (s.s > 0 || s.delay !== 0)) { s.s = 0; s.delay = 0; dirty = true; }
      }
      if (dirty) this.writeGrowth(i, g, b.winner && p !== b.winner ? dim : 1);
    }
  }

  writeGrowth(i, g, dim) {
    const b = this.board, q = b.layout.posOf(i), lift = b.lift[i] || 0;
    let km = 0, ku = 0;
    for (const s of g.stages) {
      s.inst.forEach((it, j) => {
        // each part of a stage comes in a beat after the last (ivy climbs, a fern unfurls)
        const e = clamp(s.s * (1 + s.inst.length * 0.25) - j * 0.25, 0, 1), k = smooth(e) * smooth(this.show);
        const isMush = it.kind === 'mush';
        if (isMush ? ku >= PER.mush : km >= PER.moss) return;
        const slot = isMush ? i * PER.mush + ku++ : i * PER.moss + km++;
        const mesh = isMush ? this.mushI : this.mossI;
        if (k <= 0.001) { mesh.setMatrixAt(slot, _zero); return; }
        _o.position.set(q.x + it.at[0], lift + it.at[1], q.z + it.at[2]);
        _o.rotation.set(it.rot[0], it.rot[1], it.rot[2], 'YXZ');
        if (isMush) _o.scale.setScalar(it.size[0] * k);
        else _o.scale.set(it.size[0] * (0.4 + 0.6 * k), it.size[1] * k, it.size[2] * (0.4 + 0.6 * k));
        _o.updateMatrix();
        mesh.setMatrixAt(slot, _o.matrix);
        mesh.setColorAt(slot, _col.setHex(it.col).multiplyScalar(dim));
      });
    }
    this.mossI.instanceMatrix.needsUpdate = true; this.mushI.instanceMatrix.needsUpdate = true;
    this.mossI.instanceColor.needsUpdate = true; this.mushI.instanceColor.needsUpdate = true;
  }

  // A bird's nest on a crane or hoist that has stood a good while.
  updateNests(dt, reduced) {
    for (const n of this.nests) {
      const c = n.c, standing = c.on && c.s >= 1 && this.now >= 0;
      if (!standing) n.since = -1;
      else if (n.since < 0 || n.since > this.now) n.since = this.now;
      const want = standing && this.now - n.since >= NEST_AFTER ? 1 : 0;
      n.s = reduced || this.growSnap ? want : clamp(n.s + (want ? dt / 1.2 : -dt / 0.2), 0, 1);
      n.mesh.visible = n.s > 0.001;
      n.mesh.scale.setScalar(Math.max(0.001, smooth(n.s)));
    }
  }

  // ---- for tests --------------------------------------------------------------------------------------------

  get debug() {
    return {
      bird: (spot) => { const s = spot || pick(this.perches()); return s ? this.addBird(pickW(BIRDS), s, Math.random() * 6.28, 0) : null; },
      perches: () => this.perches(),
      runner: (p) => this.spawnRunner(p),
      butterfly: () => this.spawnButterfly(true),
      state: () => ({
        birds: this.birds.map(b => ({ state: b.state, cell: b.spot && b.spot.cell, kind: b.spot && b.spot.kind, x: b.group.position.x, y: b.group.position.y, z: b.group.position.z })),
        runners: this.runners.map(r => ({ p: r.p, state: r.state, cells: r.cells, step: r.k, of: r.steps.length, x: r.group.position.x, y: r.group.position.y, z: r.group.position.z })),
        flutters: this.flutters.map(f => ({ state: f.state, cell: f.spot.cell })),
        moths: this.moths.length,
        growth: this.growth ? this.growth.map((g, i) => g ? { i, stages: g.stages.map(s => +s.s.toFixed(2)) } : null).filter(Boolean) : [],
        nests: this.nests.filter(n => n.s > 0).length,
        counts: { ...this.counts },
      }),
    };
  }
}
