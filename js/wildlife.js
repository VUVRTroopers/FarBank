// Life on the board: visitors from the gorge that come and go as the game unfolds, and the slow
// return of nature to pieces that have stood a long time.
//   • birds come down to the rails, the pieces and the cranes, go about their business and take fright
//     together (birds.js);
//   • squirrels and marmots come over from the banks, see to their business among the pieces, and run
//     home again (runners.js);
//   • moths circle the lanterns of a lit chain after dusk, and by day a butterfly visits (up close);
//   • pieces that have stood a while gather moss, lichen, creepers, ferns and toadstools, thick where the
//     gorge is damp and sparse where it is dry (growth.js), so every board shows the story of its game,
//     and a crane that has stood long enough gets a bird's nest.
// Everything is small, plainly coloured and inside the cells it belongs to: nothing grows over a
// piece's coloured rim, an empty cell or a wall, and nothing new arrives while a piece is landing,
// so the board reads exactly as before.

import THREE from './three.js';
import { part, merge, box, clamp } from './geo.js';
import { WOOD, STONE, DIRS } from './hex.js';
import { Birds } from './birds.js';
import { Runners } from './runners.js';
import { sightings } from './sightings.js';
import { Damp, plan, seeded } from './growth.js';

const rand = (a, b) => a + Math.random() * (b - a);
const pick = list => list[Math.floor(Math.random() * list.length)];
const pickW = list => { let t = 0; for (const s of list) t += s.w; let r = Math.random() * t; for (const s of list) { r -= s.w; if (r <= 0) return s; } return list[list.length - 1]; };
const smooth = t => t * t * (3 - 2 * t);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const bez = (out, a, b, c, t) => { const u = 1 - t; return out.set(u * u * a.x + 2 * u * t * b.x + t * t * c.x, u * u * a.y + 2 * u * t * b.y + t * t * c.y, u * u * a.z + 2 * u * t * b.z + t * t * c.z); };
const SIXTH = Math.PI / 3;
const DECK_TURN = Math.PI / 6;           // the frame deck() offsets are given in: along the boards, and across

const MOTH = 0xf4ecd6;
const NEST_AFTER = 9;                    // moves a crane must stand before a bird nests on it
const HATCH_AFTER = 8;                   // and moves more before the eggs hatch
// drawn parts to go round the whole board, shared out as pieces need them
const POOL = { box: n => Math.min(12000, n * n * 72), mush: n => n * n * 4 };
const GROW_TICK = 1 / 20;                // growth moves this often (s): slow things need no more
const PLANS = 4, PLANS_FAST = 16;        // pieces whose growth is worked out in one tick; and when a whole game is loaded
// Now and then a piece grows something rarer. Each comes in
// only once a player has played `after` games, and they all turn up a little more readily while they
// have never been seen (see sightings.js), so the hundredth game can still bring something new.
const VARIANTS = {
  [WOOD]: [
    [{ id: 'daisies', w: 0.12 }],
    [{ id: 'snail', w: 0.05, after: 5 }],
    [{ id: 'dandelion', w: 0.1, after: 1 }],
    [{ id: 'foxfire', w: 0.12, after: 8 }],
    [{ id: 'sapling', w: 0.06, after: 12 }],
  ],
  [STONE]: [
    [{ id: 'lichen', w: 0.15 }],
    [{ id: 'stonecrop', w: 0.1, after: 2 }],
    [{ id: 'snail', w: 0.05, after: 5 }],
    [{ id: 'houseleek', w: 0.1, after: 3 }],
    [{ id: 'sapling', w: 0.06, after: 12 }],
  ],
};
// Each game has its own weather, read from its first moves: a spring game runs to flowers, a damp one to
// snails and glowing fungus, a dry one to lichen and houseleeks.
const SEASONS = [
  { name: 'plain', w: 2, wet: 0, more: {} },
  { name: 'spring', w: 1, wet: 0.3, more: { daisies: 2.6, dandelion: 2.2, stonecrop: 2.2 } },
  { name: 'damp', w: 1, wet: 1, more: { snail: 3, foxfire: 1.8 } },
  { name: 'dry', w: 1, wet: -1, more: { lichen: 2.4, houseleek: 2.2, sapling: 0.5 } },
];
const CALM = 2.6;                        // seconds after a move before anything new turns up
// Growth shows in layers as you come closer (art pixels per world unit): the hearts of the big patches,
// then their edges and toadstools, then lichen, stains and snails, which from far off would only be specks.
// Each goes again below the lower number (lower, so it never flickers at the edge).
const GROW_SHOW = [13, 21, 33], GROW_HIDE = [11.5, 18.5, 29];

function critterGeometries() {
  const g = {};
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
  const twigs = () => [
    part(box(0.085, 0.022, 0.085), { color: 0x5a3d22, at: [0, 0.011, 0] }),
    part(box(0.1, 0.014, 0.02), { color: 0x7a5a36, at: [0, 0.022, 0.036] }),
    part(box(0.1, 0.014, 0.02), { color: 0x6e4f2e, at: [0, 0.022, -0.036] }),
    part(box(0.02, 0.014, 0.1), { color: 0x7a5a36, at: [0.036, 0.024, 0] }),
    part(box(0.02, 0.014, 0.1), { color: 0x6e4f2e, at: [-0.036, 0.02, 0] }),
  ];
  g.nest = merge([...twigs(),
    part(box(0.016, 0.014, 0.016), { color: 0xe6e0cc, at: [-0.01, 0.026, 0.004] }),
    part(box(0.016, 0.014, 0.016), { color: 0xe6e0cc, at: [0.012, 0.026, -0.006] }),
  ]);
  g.nestBare = merge(twigs());
  // a snail, facing +z with its foot on y = 0
  g.snail = merge([
    part(box(0.012, 0.006, 0.046), { color: 0xb3a892, at: [0, 0.003, 0.004] }),
    part(box(0.024, 0.022, 0.021), { color: 0xa9824e, at: [0, 0.016, -0.005] }),
    part(box(0.014, 0.014, 0.023), { color: 0x7e5f38, at: [0, 0.018, -0.005] }),
    part(box(0.003, 0.011, 0.003), { color: 0x9c927e, at: [-0.004, 0.011, 0.026], rot: [0.5, 0, 0] }),
    part(box(0.003, 0.011, 0.003), { color: 0x9c927e, at: [0.004, 0.011, 0.026], rot: [0.5, 0, 0] }),
  ]);
  // once they hatch: a fluffy grey head with a wide yellow beak (pivot at its throat, low in the nest)
  g.chick = merge([
    part(box(0.024, 0.022, 0.022), { color: 0x9b948a, at: [0, 0.011, 0] }),
    part(box(0.02, 0.006, 0.018), { color: 0xf0c64a, at: [0, 0.016, 0.014] }),
    part(box(0.018, 0.005, 0.016), { color: 0xe0a83a, at: [0, 0.01, 0.014] }),
    part(box(0.005, 0.005, 0.004), { color: 0x1a1816, at: [-0.008, 0.017, 0.0105] }),
    part(box(0.005, 0.005, 0.004), { color: 0x1a1816, at: [0.008, 0.017, 0.0105] }),
  ]);
  return g;
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const _glow = new THREE.Color(0xb6f5c2);
const _o = new THREE.Object3D(), _col = new THREE.Color(), _zero = new THREE.Matrix4().makeScale(0, 0, 0), _m = new THREE.Matrix4();

export class Wildlife {
  constructor(board) {
    this.board = board;
    this.geo = critterGeometries();
    this.mat = board.world.lit(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
    this.growMat = board.world.lit(new THREE.MeshLambertMaterial({ flatShading: true }));
    this.root = new THREE.Group();
    this.flutters = []; this.moths = []; this.nests = [];
    this.flock = new Birds(this);
    this.runs = new Runners(this);  // squirrels and marmots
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
    this.flock.build(); this.runs.build(); this.flutters = []; this.moths = [];
    this.taken = new Map();        // cell → the visitor on it
    this.placedAt = new Float32Array(N).fill(-99);
    this.clock = 0;
    this.calm = 4;
    this.hold = 0;                 // a quiet spell (the victory walk)
    this.next = { runner: rand(9, 18), butterfly: rand(14, 30) };
    this.born = null; this.now = -1;
    // the six neighbour directions, and which face of a cell (k·60° round from +z) each one leaves by
    const L = b.layout, o = L.pos(0, 0);
    this.dirs = DIRS.map(([dr, dc]) => { const q = L.pos(dr, dc); const len = Math.hypot(q.x - o.x, q.z - o.z); return { x: (q.x - o.x) / len, z: (q.z - o.z) / len }; });
    this.faceOf = this.dirs.map(d => ((Math.round(Math.atan2(d.x, d.z) / SIXTH) % 6) + 6) % 6);
    // growth: instanced boxes (moss, leaves, blades) and mushrooms, handed out to pieces as they need them
    const boxes = this.mossI = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), this.growMat, POOL.box(n));
    const mush = this.mushI = new THREE.InstancedMesh(this.geo.mush, this.mat, POOL.mush(n));
    for (const m of [boxes, mush]) {
      m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true;
      for (let k = 0; k < m.count; k++) { m.setMatrixAt(k, _zero); m.setColorAt(k, _col.setRGB(1, 1, 1)); }
      m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true;
      m.count = 0;
      this.root.add(m);
    }
    this.free = { box: Array.from({ length: POOL.box(n) }, (_, k) => POOL.box(n) - 1 - k), mush: Array.from({ length: POOL.mush(n) }, (_, k) => POOL.mush(n) - 1 - k) };
    this.damp = null;
    this.growClock = 0;
    this.growth = new Array(N).fill(null);
    this.snails = new Map();       // cell → a snail on its way up a stilt or a wall
    this.nightSeen = 0;
    this.dimSeen = 1;
    this.near = [false, false, false]; this.shows = [0, 0, 0]; this.show = 0;   // what shows from here (see GROW_SHOW)
    this.growSnap = true;
    // nests on the cranes (made afresh with them)
    this.nests = [];
    for (const p of [WOOD, STONE]) for (const c of b.st.cranes.pool[p]) {
      const m = new THREE.Mesh(this.geo.nest, b.st.cranes.mat[p]);
      m.castShadow = false; m.receiveShadow = true; m.visible = false;
      if (p === WOOD) { m.position.set(0, 0.15, 0); c.jib.add(m); } else { m.position.set(0, 0.507, 0); c.frame.add(m); }
      // three chicks, out of sight in the nest until they hatch
      const chicks = new THREE.Group(); chicks.visible = false; m.add(chicks);
      const heads = [[-0.017, 0.008, 0.5], [0.018, -0.006, -0.4], [0.002, -0.02, 2.9]].map(([x, z, yaw]) => {
        const h = this.mesh(this.geo.chick, chicks); h.position.set(x, 0.012, z); h.rotation.set(0, yaw, 0, 'YXZ'); return h;
      });
      this.nests.push({ c, mesh: m, s: 0, since: -1, chicks, heads, hatched: false, beg: 0 });
    }
  }

  // The position jumped (a game loaded, or a step through its moves): whoever still has something under
  // its feet stays, and the rest are off, in their own ways.
  resync() {
    if (!this.growth) return;
    this.flock.resync();
    for (const f of this.flutters) if (!this.flock.spotValid(f.spot)) this.flutterOff(f);
    this.moths = [];
    this.calm = Math.max(this.calm, 2);
    for (let i = 0; i < this.growth.length; i++) this.clearGrowth(i);
    this.growSnap = true;            // the next ages arrive grown, not growing
  }

  dropVisitors() {
    for (const v of this.flutters) this.root.remove(v.group);
    this.flock.drop(); this.runs.drop();
    this.flutters = [];
    this.taken.clear();
  }

  // Moves since each piece was placed, from the game's history (main.js keeps this up to date).
  setAges(born, now) {
    if (this.now >= 0 && now < this.now) this.growSnap = true;    // taken back: what had grown goes at once
    this.born = born; this.now = now;
  }

  // The game's own seed, from its first moves (main.js): what grows where, and the game's weather.
  // Null until the game has that many moves.
  setSeed(seed) {
    if (seed === this.seed) return;
    this.seed = seed;
    if (seed != null) { const r = seeded(seed); r(); let t = 0; for (const o of SEASONS) t += o.w; let x = r() * t; this.season = SEASONS.find(o => (x -= o.w) < 0) || SEASONS[0]; }
    this.damp = null;
    if (this.growth) for (let i = 0; i < this.growth.length; i++) this.clearGrowth(i);
  }

  // Which of the rarer things (VARIANTS) the piece on cell i grows, if any.
  variantsFor(i, p) {
    if (this.forced && this.forced[p]) return this.forced[p].slice();
    const rnd = seeded(i * 31 + p * 7 + (this.seed || 0) * 3 + 17), more = (this.season || SEASONS[0]).more;
    return VARIANTS[p].map(list => {
      let total = 1;
      const ws = list.map(v => { const w = v.w * sightings.boost(v.id, v.after || 0) * (more[v.id] ?? 1); total += w; return w; });
      let x = rnd() * total;
      for (let k = 0; k < list.length; k++) if ((x -= ws[k]) < 0) return list[k].id;
      return null;
    });
  }

  // A dandelion clock near a move blows away on the breeze.
  blowDandelions(i) {
    const b = this.board, L = b.layout, q = L.posOf(i);
    for (let j = 0; j < this.growth.length; j++) {
      const g = this.growth[j];
      const head = g && !g.puffed && g.items.find(it => it.puff);
      if (!head || head.k < 0.8) continue;
      const r = L.posOf(j);
      if (Math.hypot(r.x - q.x, r.z - q.z) > 1.75) continue;
      g.puffed = true; g.fresh = true;
      if (this.shows[1] < 0.5 || b.reduced) continue;
      const x = r.x + head.at[0], y = (b.lift[j] || 0) + head.at[1], z = r.z + head.at[2];
      for (let k = 0; k < 16; k++) {
        b.fx.emit(x + rand(-0.012, 0.012), y + rand(-0.01, 0.012), z + rand(-0.012, 0.012), {
          vx: 0.16 + rand(-0.07, 0.09), vy: rand(0.03, 0.12), vz: 0.07 + rand(-0.09, 0.07),
          color: FLOWER.seed, size: 1, life: rand(2.4, 4.2), gravity: -0.006, drag: 0.35, alpha: 0.92, shrink: 0.2,
        });
      }
      sightings.saw('dandelion-blown');
    }
  }

  // A piece has just landed on cell i: anything close by is startled, and nothing new comes for a moment.
  disturb(i) {
    if (!this.growth) return;
    this.blowDandelions(i);
    this.placedAt[i] = this.clock;
    this.calm = Math.max(this.calm, CALM);
    const q = this.board.layout.posOf(i);
    const near = (v, r) => Math.hypot(v.group.position.x - q.x, v.group.position.z - q.z) < r;
    this.flock.disturb(q);
    this.runs.disturb(i, q);
    if (this.board.fauna) this.board.fauna.heed(q.x, q.z);
    for (const f of this.flutters) if (near(f, 1.2)) this.flutterOff(f);
  }

  // The piece on cell i is going: whatever stands on it leaves now, and its growth goes with it.
  vacate(i) {
    if (!this.growth) return;
    this.flock.vacate(i);
    for (const f of this.flutters) if (f.spot.cell === i) this.flutterOff(f);
    this.moths = this.moths.filter(m => m.cell !== i);
    this.clearGrowth(i);
    this.calm = Math.max(this.calm, CALM);
  }

  // The victory walk: birds lift off and the critters duck away, and the board stays quiet a while.
  scatter() {
    if (!this.growth) return;
    this.flock.scatter();
    this.runs.scatter();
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
    this.updateNests(dt, reduced, time);
    if (!this.growLate) this.growSnap = false;      // a big loaded game takes a few frames to grow in
    if (reduced) {                                   // no comings and goings with reduced motion
      if (this.birds.length || this.runners.length || this.flutters.length) this.dropVisitors();
      this.moths = [];
      return;
    }
    this.calm -= dt; this.hold -= dt;
    const quiet = this.calm > 0 || this.hold > 0;
    for (const k of Object.keys(this.next)) this.next[k] -= dt;
    if (!quiet) {
      if (this.next.runner <= 0) this.next.runner = this.runs.spawn() ? rand(20, 40) : rand(6, 12);
      if (this.next.butterfly <= 0) this.next.butterfly = this.spawnButterfly() ? rand(30, 60) : rand(8, 16);
    }
    this.flock.update(dt, time, this.hold > 0);
    this.runs.update(dt, time);
    for (const f of [...this.flutters]) this.updateFlutter(f, dt, time);
    this.updateMoths(dt, time, quiet);
  }

  // Tiny things are drawn at least this many art pixels long, so they never flicker in and out.
  minScale(len, px = 2.5) { const c = this.board.artCloseness || this.board.closeness || 17; return Math.max(1, px / (len * c)); }

  mesh(geo, parent, mat = this.mat) { const m = new THREE.Mesh(geo, mat); m.castShadow = false; m.receiveShadow = true; parent.add(m); return m; }

  get birds() { return this.flock.list; }
  get runners() { return this.runs.list; }
  takeOff(bd, startled) { this.flock.takeOff(bd, startled); }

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

  // A lantern standing on deck c.
  hasLamp(c) { const lp = this.board.st.lamp; return this.board.cells[c] === WOOD && lp.p[c] === WOOD && lp.post[c] >= 0.99; }
  craneOn(p, i) { return this.board.st.cranes.pool[p].some(c => c.on && c.hub === i); }

  faceMotion(v, dt) {
    const P = v.group.position, dx = P.x - v.prev.x, dz = P.z - v.prev.z;
    if (dx * dx + dz * dz > 1e-8) v.yaw += wrap(Math.atan2(dx, dz) - v.yaw) * Math.min(1, dt * 10);
    v.prev.copy(P);
  }

  // The gangplank from deck i down to its bank, if one stands there now.
  gangplankOf(i) {
    for (const s of [0, 1]) { const l = this.board.links.get(`${i}:e${s}`); if (l && l.p === WOOD && (l.s ?? 1) >= 0.99 && l.dir) return l; }
    return null;
  }

  // ---- butterflies (by day, up close) and moths (round the lanterns after dusk) ----------------------------

  spawnButterfly(force = false) {
    const b = this.board;
    if (this.flutters.length || (!force && (b.world.tod.lamp > 0.6 || (b.closeness || 0) < 28))) return false;
    const spots = this.flock.perches().filter(s => !s.parent);
    if (!spots.length) return false;
    const spot = pick(spots);
    const g = this.geo.butterfly, group = new THREE.Group();
    this.mesh(g.body, group);
    const wg = pick(g.wings);
    const wings = [-1, 1].map(side => { const w = new THREE.Group(); w.scale.x = side; group.add(w); this.mesh(wg, w); return w; });
    this.root.add(group);
    const target = this.flock.spotPos(spot, new THREE.Vector3()), a = Math.random() * Math.PI * 2;
    const p0 = new THREE.Vector3(target.x + Math.sin(a) * 3, target.y + 0.9, target.z + Math.cos(a) * 3);
    const f = { group, wings, spot, state: 'in', t: 0, dur: 3.2, p0, p1: new THREE.Vector3((p0.x + target.x) / 2, target.y + 0.6, (p0.z + target.z) / 2), dance: rand(3, 6), land: rand(1.6, 3.2), w: rand(1.6, 2.4) * (Math.random() < 0.5 ? 1 : -1), yaw: 0, prev: p0.clone(), phase: Math.random() * 6 };
    group.position.copy(p0);
    this.taken.set(spot.key ?? spot.cell, f);
    this.flutters.push(f);
    this.counts.butterflies++;
    return true;
  }

  flutterOff(f) {
    if (f.state === 'out') return;
    const at = f.spot.key ?? f.spot.cell;
    if (this.taken.get(at) === f) this.taken.delete(at);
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
    if (f.state !== 'out' && !this.flock.spotValid(f.spot)) this.flutterOff(f);
    const wob = _c.set(Math.sin(time * 5.3 + f.phase) * 0.03, Math.sin(time * 7.1 + f.phase) * 0.025, Math.cos(time * 4.7 + f.phase) * 0.03);
    if (f.state === 'in') {
      const u = clamp(f.t / f.dur, 0, 1);
      bez(P, f.p0, f.p1, this.flock.spotPos(f.spot, _a).add(_b.set(0, 0.1, 0)), smooth(u)).add(wob.multiplyScalar(1 - u * u));
      if (u >= 1) { f.state = 'dance'; f.t = 0; }
    } else if (f.state === 'dance') {
      // flitting round the piece, never wider than its own cell
      const c = this.flock.spotPos(f.spot, _a), a = f.t * f.w + f.phase, r = 0.1 + 0.05 * Math.sin(f.t * 1.3);
      const fade = clamp(f.t / 0.6, 0, 1);
      P.set(c.x + Math.sin(a) * r * fade, c.y + 0.1 + 0.04 * Math.sin(f.t * 3) * fade, c.z + Math.cos(a) * r * fade).add(wob.multiplyScalar(fade));
      if (f.t > f.dance) { f.state = 'settle'; f.t = 0; f.from = P.clone(); }
    } else if (f.state === 'settle') {
      const c = this.flock.spotPos(f.spot, _a), u = clamp(f.t / 0.6, 0, 1);
      P.lerpVectors(f.from, c, smooth(u));
      if (u >= 1) beat = 0.15 + 0.5 * Math.abs(Math.sin(time * 2.2 + f.phase));   // resting, wings slowly working
      if (f.t > 0.6 + f.land) this.flutterOff(f);
    } else {
      const u = clamp(f.t / f.dur, 0, 1);
      bez(P, f.p0, f.p1, f.p2, u).add(wob);
      if (u >= 1) { this.root.remove(f.group); this.flutters.splice(this.flutters.indexOf(f), 1); return; }
    }
    wl.rotation.z = -beat; wr.rotation.z = beat;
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

  // Sides of a piece (k·60° round from +z) that a wall, a bank wall or a gangway leaves by: nothing grows there.
  blockedFaces(i, p) {
    const b = this.board, n = this.n, r = Math.floor(i / n), c = i % n;
    let m = 0;
    DIRS.forEach(([dr, dc], k) => {
      const rr = r + dr, cc = c + dc;
      if (rr >= 0 && cc >= 0 && rr < n && cc < n && b.cells[rr * n + cc] === p) m |= 1 << this.faceOf[k];
    });
    if (p !== STONE) return m;
    // the bank walls run out of a corner, between two faces
    for (const [edge, on] of [['up', r === 0], ['down', r === n - 1]]) {
      if (!on) continue;
      const [ox, oz] = b.outward[edge];
      const v = ((Math.round((Math.atan2(ox, oz) - Math.PI / 6) / SIXTH) % 6) + 6) % 6;
      m |= (1 << v) | (1 << ((v + 1) % 6));
    }
    return m;
  }

  // What grows on the piece at cell i (growth.js), keeping whatever of it had already grown.
  layGrowth(i, p, old = null) {
    const b = this.board, q = b.layout.posOf(i), mask = this.blockedFaces(i, p), crane = this.craneOn(p, i);
    if (!this.damp) {
      const L = b.layout, n = this.n, f = b.world.fallPoints && b.world.fallPoints.upper;
      const mid = L.pos((n - 1) / 2, (n - 1) / 2), size = Math.hypot(L.pos(0, 0).x - mid.x, L.pos(0, 0).z - mid.z);
      this.damp = new Damp({ seed: this.seed || 1, falls: f ? { x: f.x, z: f.z } : null, size: size * 1.4, weather: (this.season || SEASONS[0]).wet, n });
    }
    // clear of the lantern's post, and of a crane's mast and crew
    const avoid = p === WOOD ? [[0.24, 0.15, 0.045], ...(crane ? [[0, 0, 0.2]] : [])] : [];
    const vars = old ? old.vars : this.variantsFor(i, p);
    const { items } = plan({ p, i, x: q.x, z: q.z, S: b.shape, damp: this.damp, view: this.towardCamera(), blocked: mask, avoid, vars: vars.filter(Boolean) });
    const was = new Map();
    if (old) for (const it of old.items) was.set(it.key, it);
    const g = { player: p, mask, yaw: b.yaw || 0, crane, vars, items, puffed: !!(old && old.puffed), wait: 0, age: -1, moving: true, fresh: true, snail: null, glow: [], told: old ? old.told : new Set() };
    for (const it of items) {
      it.key = `${it.kind}${it.at ? it.at.map(v => Math.round(v * 400)).join() : it.on}`;
      const o = was.get(it.key);
      it.k = o ? o.k : 0; it.goal = 0; it.slot = -1;
      if (it.kind === 'snail') { g.snail = it; continue; }
      if (it.glow) g.glow.push(it);
      _o.rotation.set(it.rot[0], it.rot[1], it.rot[2], 'YXZ');
      it.q = _o.quaternion.clone();
      if (it.grows === 'up') { _a.set(0, 1, 0).applyQuaternion(it.q); it.up = [_a.x * it.size[1] / 2, _a.y * it.size[1] / 2, _a.z * it.size[1] / 2]; }
    }
    return g;
  }

  clearGrowth(i) {
    const g = this.growth && this.growth[i];
    const sn = this.snails && this.snails.get(i);
    if (sn) { this.root.remove(sn.mesh); this.snails.delete(i); }
    if (!g) return;
    this.growth[i] = null;
    for (const it of g.items) this.giveBack(it);
    if (this.growth.every(o => !o)) for (const [mesh, kind] of [[this.mossI, 'box'], [this.mushI, 'mush']]) { mesh.count = 0; this.free[kind].sort((a, b) => b - a); }
    this.touched = true;
  }

  giveBack(it) {
    if (!(it.slot >= 0)) return;
    const kind = it.kind === 'mush' ? 'mush' : 'box';
    (kind === 'mush' ? this.mushI : this.mossI).setMatrixAt(it.slot, _zero);
    this.free[kind].push(it.slot);
    it.slot = -1;
  }

  updateGrowth(dt, reduced) {
    const b = this.board, N = this.n * this.n, cells = b.cells;
    // slow things: a few times a second is plenty, but a piece that is moving takes its moss with it
    this.growClock += dt;
    const tick = this.growClock >= GROW_TICK || this.growSnap;
    if (!tick && !b.active.size) { this.updateSnails(dt, reduced); return; }
    if (tick) { dt = Math.min(0.1, this.growClock); this.growClock = 0; } else dt = 0;
    const known = this.born && this.now >= 0;
    const dim = b.winner ? b.dim : 1, dimChanged = Math.abs(dim - this.dimSeen) > 0.002;
    this.dimSeen = dim;
    const snap = reduced || this.growSnap, yaw = b.yaw || 0;
    // from far off only the big patches, closer in their edges and toadstools, right up close the rest
    let showChanged = false;
    for (let t = 0; t < 3; t++) {
      const near = this.near[t] = (b.closeness || 0) >= (this.near[t] ? GROW_HIDE : GROW_SHOW)[t], was = this.shows[t];
      this.shows[t] = snap ? (near ? 1 : 0) : clamp(was + (near ? dt / 0.35 : -dt / 0.2), 0, 1);
      showChanged = showChanged || this.shows[t] !== was;
    }
    this.show = this.shows[2];
    // foxfire brightens as night comes on
    const night = this.flock.nightness(), nightChanged = Math.abs(night - this.nightSeen) > 0.04;
    if (nightChanged) this.nightSeen = night;
    let plans = snap ? PLANS_FAST : PLANS;
    this.growLate = false;
    for (let i = 0; i < N; i++) {
      const p = cells[i];
      let g = this.growth[i];
      // nothing is laid out until the game's seed is known (it is, long before anything is old enough)
      if (!p || !known || !(this.born[i] >= 0) || this.seed == null) { if (g) this.clearGrowth(i); continue; }
      const age = this.now - this.born[i];
      if (!g || g.player !== p) {
        this.clearGrowth(i); g = null;
        if (age < 3) continue;                           // too young for anything yet
        if (plans-- <= 0) { this.growLate = true; continue; }
        g = this.growth[i] = this.layGrowth(i, p);
        if (snap || this.arriving) g.age = -2;
      } else if (tick && (g.mask !== this.blockedFaces(i, p) || g.yaw !== yaw || g.crane !== this.craneOn(p, i)) && plans-- > 0) {
        // something has been built against one of its sides, or the view turned: lay it out again
        const old = g;
        this.clearGrowth(i);
        g = this.growth[i] = this.layGrowth(i, p, old);
      }
      if (g.age !== age) {
        // a move on: a little more of it has ripened, and it will show soon, in its own time
        const ripe = this.damp.ripe(age), first = g.age < 0;
        for (const it of g.items) it.goal = ripe < it.g ? 0 : it.thin || it.kind === 'snail' ? 1 : 0.55 + 0.45 * clamp((ripe - it.g) / 0.18, 0, 1);
        if (snap || (first && age > 8)) for (const it of g.items) it.k = it.goal;
        g.age = age; g.moving = true; g.fresh = g.fresh || snap;
        g.wait = snap ? 0 : rand(0.4, 5);
      }
      if (nightChanged && g.glow.length) g.fresh = true;
      if (g.moving && dt > 0) {
        if (g.wait > 0) g.wait -= dt;
        else {
          let going = false;
          for (const it of g.items) if (it.k !== it.goal) {
            it.k = it.goal > it.k ? Math.min(it.goal, it.k + dt / 2.6) : Math.max(it.goal, it.k - dt / 0.4);
            going = going || it.k !== it.goal;
          }
          g.moving = going; g.fresh = true;
        }
      }
      if (g.fresh || b.active.has(i) || dimChanged || showChanged) this.writeGrowth(i, g, b.winner && p !== b.winner ? dim : 1);
      // something rare, grown and up close where it can be seen: a note for the field book
      if (this.show > 0.9 && g.vars.some(v => v && !g.told.has(v)) && this.damp.ripe(age) > 0.85) for (const v of g.vars) if (v && !g.told.has(v)) { g.told.add(v); sightings.saw(v); }
      if (g.glow.length && night > 0.5 && this.show > 0.5 && !reduced && Math.random() < dt * 1.6 * night) {
        const it = pick(g.glow), q = b.layout.posOf(i);
        if (it.k > 0.5) b.fx.emit(q.x + it.at[0] + rand(-0.02, 0.02), (b.lift[i] || 0) + it.at[1] + rand(0, 0.02), q.z + it.at[2] + rand(-0.02, 0.02), { color: 0xa6f2b6, size: 1, life: rand(0.6, 1.1), alpha: 0.6 * night, vy: 0.012, flicker: 0.25 });
      }
    }
    if (this.touched) {
      this.touched = false;
      for (const m of [this.mossI, this.mushI]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
    }
    this.updateSnails(dt, reduced);
  }

  // Snails keep their own slow time: up a stilt or a wall over a minute or so, a rest, a turn, and down.
  updateSnails(dt, reduced) {
    const b = this.board, S = b.shape;
    for (let i = 0; i < this.growth.length; i++) {
      const g = this.growth[i];
      const it = g && g.snail;
      let sn = this.snails.get(i);
      const k = it ? smooth(clamp(it.k, 0, 1)) * smooth(this.show) : 0;
      if (k <= 0.001) { if (sn) sn.mesh.visible = false; continue; }
      if (!sn) {
        const mesh = new THREE.Mesh(this.geo.snail, this.mat); mesh.castShadow = false; mesh.receiveShadow = true;
        this.root.add(mesh);
        sn = { mesh, t: Math.random() * 40 };
        this.snails.set(i, sn);
      }
      if (!reduced) sn.t += dt;
      const CLIMB = 70, REST = 14, T = 2 * (CLIMB + REST), u = sn.t % T;
      // where along its way it is (0 at the bottom, 1 at the top), and which way it faces (0 up, 1 down)
      let h, turn;
      if (u < CLIMB) { h = u / CLIMB; turn = 0; }
      else if (u < CLIMB + REST) { h = 1; turn = smooth(clamp((u - CLIMB - REST * 0.3) / (REST * 0.5), 0, 1)); }
      else if (u < 2 * CLIMB + REST) { h = 1 - (u - CLIMB - REST) / CLIMB; turn = 1; }
      else { h = 0; turn = 1 - smooth(clamp((u - 2 * CLIMB - REST - REST * 0.3) / (REST * 0.5), 0, 1)); }
      const y = it.y0 + (it.y1 - it.y0) * h, q = b.layout.posOf(i), lift = b.lift[i] || 0;
      let nx, nz, px, pz;
      if (it.on === 'stilt') { nx = it.ox; nz = it.oz; const R = S.stilt.r + S.stilt.w / 2 + 0.002; px = q.x + nx * R; pz = q.z + nz * R; }
      else {
        nx = Math.sin(it.a); nz = Math.cos(it.a);
        const apo = Math.cos(Math.PI / 6) * (0.36 - (y / (0.2 * S.K)) * 0.02) * S.K + 0.003;
        px = q.x + nx * apo + nz * it.along; pz = q.z + nz * apo - nx * it.along;
      }
      // its foot on the face, nose up (or round and down): a basis of side, out of the face, and along
      const ph = turn * Math.PI, sx = -nz, sz = nx;          // the face's level direction
      _a.set(sx * Math.sin(ph), Math.cos(ph), sz * Math.sin(ph));   // along: up, swinging round to down
      _b.set(nx, 0, nz);                                            // out of the face
      _c.crossVectors(_b, _a);
      _m.makeBasis(_c, _b, _a);
      sn.mesh.quaternion.setFromRotationMatrix(_m);
      sn.mesh.position.set(px, lift + y, pz);
      sn.mesh.scale.setScalar(Math.max(0.001, k) * Math.min(1.3, this.minScale(0.046, 2)));
      sn.mesh.visible = true;
    }
  }

  writeGrowth(i, g, dim) {
    const b = this.board, q = b.layout.posOf(i), lift = b.lift[i] || 0, show = this.shows.map(smooth);
    g.fresh = false;
    for (const it of g.items) {
      if (it.kind === 'snail') continue;                        // drawn on its own (updateSnails)
      const k = it.puff && g.puffed ? 0 : smooth(it.k) * show[it.tier];
      if (k <= 0.004) { this.giveBack(it); continue; }
      const isMush = it.kind === 'mush', mesh = isMush ? this.mushI : this.mossI;
      if (it.slot < 0) {
        const free = this.free[isMush ? 'mush' : 'box'];
        if (!free.length) continue;
        it.slot = free.pop();
        if (it.slot >= mesh.count) mesh.count = it.slot + 1;        // only as many are drawn as have been needed
      }
      // a blade or a stalk grows up out of its root; everything else swells where it is
      const back = it.up ? 1 - k : 0;
      _a.set(q.x + it.at[0] - (it.up ? it.up[0] * back : 0), lift + it.at[1] - (it.up ? it.up[1] * back : 0), q.z + it.at[2] - (it.up ? it.up[2] * back : 0));
      if (isMush) _b.set(it.size[0] * k, it.size[1] * k, it.size[2] * k);
      else if (it.up) _b.set(it.size[0] * (0.5 + 0.5 * k), it.size[1] * k, it.size[2] * (0.5 + 0.5 * k));
      else _b.set(it.size[0] * (0.35 + 0.65 * k), it.size[1] * (0.35 + 0.65 * k), it.size[2] * (0.35 + 0.65 * k));
      mesh.setMatrixAt(it.slot, _m.compose(_a, it.q, _b));
      _col.setHex(it.col);
      if (it.glow && this.nightSeen > 0) _col.lerp(_glow, 0.55 * this.nightSeen).multiplyScalar(1 + 1.4 * this.nightSeen);
      mesh.setColorAt(it.slot, _col.multiplyScalar(dim));
    }
    this.touched = true;
  }

  // A bird's nest on a crane or hoist that has stood a good while.
  updateNests(dt, reduced, time) {
    for (const n of this.nests) {
      const c = n.c, standing = c.on && c.s >= 1 && this.now >= 0;
      if (!standing) n.since = -1;
      else if (n.since < 0 || n.since > this.now) n.since = this.now;
      const want = standing && this.now - n.since >= NEST_AFTER ? 1 : 0;
      n.s = reduced || this.growSnap ? want : clamp(n.s + (want ? dt / 1.2 : -dt / 0.2), 0, 1);
      n.mesh.visible = n.s > 0.001;
      n.mesh.scale.setScalar(Math.max(0.001, smooth(n.s)));
      // the eggs hatch a while later
      const hatched = !!want && this.now - n.since >= NEST_AFTER + HATCH_AFTER;
      if (hatched !== n.hatched) {
        n.hatched = hatched; n.mesh.geometry = hatched ? this.geo.nestBare : this.geo.nest; n.chicks.visible = hatched;
        if (!hatched) for (const bd of this.birds) if (bd.spot && bd.spot.parent === n.mesh && bd.state !== 'out') this.takeOff(bd);
      }
      if (!hatched) continue;
      // with a parent on the rim they stretch up, beaks wide, and cheep; otherwise they sit low and doze
      const fed = this.birds.some(bd => bd.spot && bd.spot.parent === n.mesh && bd.state === 'perch');
      n.beg = clamp(n.beg + (fed ? dt / 0.3 : -dt / 0.8), 0, 1);
      n.heads.forEach((h, k) => {
        const e = smooth(n.beg), bob = Math.sin(time * 17 + k * 2.2);
        h.position.y = 0.006 + e * (0.02 + 0.005 * bob) + (1 - e) * 0.002 * Math.sin(time * 1.3 + k);
        h.rotation.x = -0.55 * e + 0.12 * e * bob;
      });
      if (fed && n.beg > 0.5 && Math.random() < dt * 3.5) this.board.sound('cheep');
      if (fed && !n.told && this.near[2]) { n.told = true; sightings.saw('chicks'); }
    }
  }

  // ---- for tests --------------------------------------------------------------------------------------------

  get debug() {
    return {
      bird: (spot, kind = 'sparrow') => { const s = spot || pick(this.flock.perches()); return s ? this.flock.add(this.flock.kinds[kind], s) : null; },
      perches: () => this.flock.perches(),
      owl: () => this.flock.spawnOwl(this.flock.perches()),
      woodpecker: () => this.flock.spawnWoodpecker(),
      magpie: () => this.flock.spawnMagpie(),
      // every piece grows these (a list of five per side, as VARIANTS), from now on
      variants: (wood, stone) => { this.forced = wood || stone ? { [WOOD]: wood, [STONE]: stone } : null; for (let i = 0; i < this.growth.length; i++) this.clearGrowth(i); },
      snails: () => [...this.snails.entries()].map(([i, sn]) => ({ i, visible: sn.mesh.visible, x: sn.mesh.position.x, y: sn.mesh.position.y, z: sn.mesh.position.z })),
      season: () => this.season && this.season.name,
      runner: (p, opts) => this.runs.spawn(p, opts),
      butterfly: () => this.spawnButterfly(true),
      state: () => ({
        birds: this.flock.state(),
        runners: this.runs.state(),
        flutters: this.flutters.map(f => ({ state: f.state, cell: f.spot.cell })),
        moths: this.moths.length,
        growth: this.growth ? this.growth.map((g, i) => g ? { i, parts: g.items.length, shown: g.items.filter(it => it.slot >= 0).length, grown: +g.items.reduce((t, it) => t + it.k, 0).toFixed(1) } : null).filter(Boolean) : [],
        spare: this.free ? this.free.box.length : 0,
        nests: this.nests.filter(n => n.s > 0).length,
        hatched: this.nests.filter(n => n.hatched).length,
        begging: this.nests.filter(n => n.beg > 0.5).length,
        counts: { ...this.counts },
      }),
    };
  }
}
