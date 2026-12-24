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
import { part, merge, box, clamp, SQ3 } from './geo.js';
import { WOOD, STONE, DIRS } from './hex.js';
import { GANGPLANK, DECK_A } from './timber.js';
import { sightings } from './sightings.js';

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
  // a wren: small, round and brown, its tail cocked straight up
  { name: 'wren', w: 1.6, scale: 0.78, body: 0x7a5a3a, belly: 0xc9ad86, head: 0x6e5034, cheek: 0xd9c6a2, wing: 0x5e4630, tail: 0x5a4230, beak: 0x3a3028, cocked: true },
  // the rare ones, which come by their own rules (w 0: never picked at random)
  { name: 'woodpecker', w: 0, scale: 1.05, body: 0x26262b, belly: 0xe9e3d4, head: 0x232327, cheek: 0xf0eadc, wing: 0x2c2c31, tail: 0x1f1f23, beak: 0x55524c, cling: true, bars: 0xe9e3d4 },
  { name: 'magpie', w: 0, scale: 1.3, body: 0x1d1f24, belly: 0xeeeae1, head: 0x1a1c20, cheek: 0x1a1c20, wing: 0x22252b, tail: 0x1b2420, beak: 0x15161a, long: true, bars: 0xeeeae1 },
  { name: 'owl', w: 0, scale: 1.4, body: 0x7f6d55, belly: 0xc7b592, head: 0x7a6850, cheek: 0xd8caa8, wing: 0x6c5b45, tail: 0x5f503c, beak: 0x4a3e30, owl: true, high: true },
];
const BIRD = Object.fromEntries(BIRDS.map(b => [b.name, b]));
const MOSS = [0x4f6d32, 0x5e7f38, 0x668a3c, 0x759a44];
const FERN = [0x6f9a3e, 0x5e8a34, 0x7aa848];
const FUNGUS = [0xc9a46a, 0xd8b98a];
// toadstools are pale on the Woodsman's red boards and brown against the Mason's grey stone (the
// geometry is cream; this tints it)
const CAP = { [WOOD]: 0xffffff, [STONE]: 0xc4946a };
const MOTH = 0xf4ecd6;
const AGES = [7, 13, 19, 27, 36];        // moves a piece must stand before each stage of growth
const NEST_AFTER = 9;                    // moves a crane must stand before a bird nests on it
const HATCH_AFTER = 8;                   // and moves more before the eggs hatch
const PER = { moss: 46, mush: 4 };       // growth instances per cell
const FLOWER = { stem: 0x5e8a34, white: 0xf6f2e8, eye: 0xf2c94c, yellow: 0xf0d24a, seed: 0xf4f1ea };
const LICHEN = [0xb7c35a, 0xa6b64e, 0xc6cd78];
const FOXFIRE = [0xd5e2c0, 0xc4d4aa];
const LEEK = [0x86a86a, 0x96b67a, 0x6f8f56];
const SPROUT = [0x3f6b33, 0x4a7a3a, 0x55873f];
// Now and then a piece grows something other than the usual at one of its five stages. Each comes in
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
  { name: 'plain', w: 2, more: {} },
  { name: 'spring', w: 1, more: { daisies: 2.6, dandelion: 2.2, stonecrop: 2.2 } },
  { name: 'damp', w: 1, more: { snail: 3, foxfire: 1.8 } },
  { name: 'dry', w: 1, more: { lichen: 2.4, houseleek: 2.2, sapling: 0.5 } },
];
const CALM = 2.6;                        // seconds after a move before anything new turns up
const LAND_OFF = 1.0;                    // the grass just past the Woodsman's kerb, out from an edge deck's middle
// Growth is a close-up detail, like the cranes' crews: at the whole-board view it would only be specks
// of green, so it shows from this closeness (art pixels per world unit) in, and goes again below the
// lower one (lower, so it never flickers at the edge).
const GROW_SHOW = 34, GROW_HIDE = 29;

// An owl sits upright: a tall body, a big round head with a pale face, and eyes that catch the light.
function owlGeometry(sp) {
  return {
    body: merge([
      part(box(0.062, 0.078, 0.056), { color: sp.body, at: [0, 0.05, -0.004] }),
      part(box(0.05, 0.06, 0.012), { color: sp.belly, at: [0, 0.046, 0.026] }),
      part(box(0.04, 0.03, 0.014), { color: sp.tail, at: [0, 0.018, -0.034], rot: [-0.3, 0, 0] }),
      part(box(0.01, 0.012, 0.012), { color: 0x4a3e30, at: [-0.014, 0.006, 0.014] }),
      part(box(0.01, 0.012, 0.012), { color: 0x4a3e30, at: [0.014, 0.006, 0.014] }),
    ]),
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
    wing: part(box(0.07, 0.01, 0.06), { color: sp.wing, at: [0.035, 0, -0.008] }),
  };
}

function critterGeometries() {
  const g = { birds: {} };
  for (const sp of BIRDS) {
    if (sp.owl) { g.birds[sp.name] = owlGeometry(sp); continue; }
    const tail = sp.cocked ? part(box(0.026, 0.05, 0.012), { color: sp.tail, at: [0, 0.078, -0.05], rot: [-0.25, 0, 0] })
      : sp.long ? part(box(0.026, 0.01, 0.1), { color: sp.tail, at: [0, 0.05, -0.09], rot: [0.22, 0, 0] })
      : part(box(0.032, 0.012, 0.05), { color: sp.tail, at: [0, 0.056, -0.064], rot: [0.4, 0, 0] });
    g.birds[sp.name] = {
      // facing +z, feet at the origin
      body: merge([
        part(box(0.05, 0.045, 0.085), { color: sp.body, at: [0, 0.042, -0.004] }),
        part(box(0.044, 0.02, 0.064), { color: sp.belly, at: [0, 0.027, 0.006] }),
        tail,
        part(box(0.008, 0.022, 0.008), { color: 0x3a3028, at: [-0.012, 0.011, 0.004] }),
        part(box(0.008, 0.022, 0.008), { color: 0x3a3028, at: [0.012, 0.011, 0.004] }),
      ]),
      head: merge([                                                     // pivot at the neck
        part(box(0.04, 0.038, 0.04), { color: sp.head, at: [0, 0.014, 0.01] }),
        part(box(0.042, 0.014, 0.03), { color: sp.cheek, at: [0, 0.006, 0.012] }),
        part(box(0.012, 0.01, 0.02), { color: sp.beak, at: [0, 0.01, 0.038] }),
      ]),
      // out along +x from the shoulder (a pale bar across it on the pied birds)
      wing: sp.bars ? merge([part(box(0.056, 0.008, 0.058), { color: sp.wing, at: [0.028, 0, -0.006] }), part(box(0.05, 0.009, 0.012), { color: sp.bars, at: [0.026, 0.001, 0.012] })])
        : part(box(0.056, 0.008, 0.058), { color: sp.wing, at: [0.028, 0, -0.006] }),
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
    this.snails = new Map();       // cell → a snail on its way up a stilt or a wall
    this.nightSeen = 0;
    this.dimSeen = 1;
    this.close = false; this.show = 0;   // growth shows up close (see GROW_SHOW)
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

  // The game's own seed, from its first moves (main.js): what grows where, and the game's weather.
  // Null until the game has that many moves.
  setSeed(seed) {
    if (seed === this.seed) return;
    this.seed = seed;
    if (seed != null) { const r = seeded(seed); r(); let t = 0; for (const o of SEASONS) t += o.w; let x = r() * t; this.season = SEASONS.find(o => (x -= o.w) < 0) || SEASONS[0]; }
    if (this.growth) for (let i = 0; i < this.growth.length; i++) this.clearGrowth(i);
  }

  // Which stages of the piece on cell i grow one of the rarer things (VARIANTS), if any.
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
      if (!g || g.puffed || !g.vars || g.vars[2] !== 'dandelion' || !(g.stages[2].s >= 1)) continue;
      const r = L.posOf(j);
      if (Math.hypot(r.x - q.x, r.z - q.z) > 1.75) continue;
      const head = g.stages[2].inst.find(it => it.puff);
      g.puffed = true; g.fresh = true;
      if (!head || this.show < 0.5 || b.reduced) continue;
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
    this.updateNests(dt, reduced, time);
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
      // on the nest itself; once the chicks are out, on its rim, facing in to feed them
      if (nest) out.push(nest.hatched ? { cell: c.hub, kind: 'nest', w: 6, parent: nest.mesh, local: [0.036, 0.026, -0.022], face: Math.atan2(-0.036, 0.022) + this.spotYaw({ parent: nest.mesh }), crane: c, high: true, feed: true }
        : { cell: c.hub, kind: 'nest', w: 5, parent: nest.mesh, local: [0, 0.018, 0], crane: c, high: true });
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

  // How far into the night it is: 0 by day, 1 once it is properly dark.
  nightness() { return clamp((this.board.world.tod.lamp - 0.7) / 0.9, 0, 1); }

  spawnBird() {
    if (this.birds.length >= 3) return false;
    const spots = this.perches();
    if (!spots.length) return false;
    const night = this.nightness();
    // the rare ones first: an owl after dark, by day a woodpecker on a stilt or a magpie at a lantern
    if (night > 0.6 && !this.birds.some(b => b.sp.owl) && sightings.chance('owl', 0.45, 1)) { if (this.spawnOwl(spots)) return true; }
    if (night > 0.6 && Math.random() < 0.75) return false;          // few small birds about at night
    if (night < 0.35 && sightings.chance('woodpecker', 0.06, 2) && this.spawnWoodpecker()) return true;
    if (night < 0.35 && sightings.chance('magpie', 0.05, 3) && this.spawnMagpie()) return true;
    const sp = pickW(BIRDS.filter(b => b.w > 0));
    // crows keep to the high places (never a nest); the small birds like a crane too
    let pool = sp.high ? spots.filter(s => (s.high || s.kind === 'roof') && s.kind !== 'nest') : spots;
    if (!pool.length) pool = spots.filter(s => s.kind !== 'nest');
    if (!pool.length) return false;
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
    chosen.forEach((s, k) => this.addBird(k ? pickW(BIRDS.filter(x => !x.high && x.w > 0)) : sp, s, a + rand(-0.25, 0.25), k * rand(0.25, 0.6)));
    return true;
  }

  // An owl, once night has fallen: on a crane or the top of a tower, where it sits a long while.
  spawnOwl(spots) {
    const pool = spots.filter(s => (s.kind === 'crane' || s.kind === 'roof') && s.kind !== 'nest');
    if (!pool.length) return false;
    const bd = this.addBird(BIRD.owl, pickW(pool), Math.random() * Math.PI * 2, 0);
    bd.stay = rand(26, 44); bd.flap = rand(4, 4.8); bd.hootIn = rand(3, 7);
    sightings.saw('owl');
    return true;
  }

  // A woodpecker clinging to a lantern post, on the face the camera sees side on, drumming now and then.
  // (The stilts would be truer to life, but the deck above hides them from the camera.)
  spawnWoodpecker() {
    const b = this.board, N = this.n * this.n, S = b.shape, f = this.towardCamera(), opts = [];
    // the post's faces (it is turned -30°); its crook reaches out over the -x' face, so not that one
    const faces = [[Math.cos(Math.PI / 6), Math.sin(Math.PI / 6)], [-0.5, Math.cos(Math.PI / 6)], [0.5, -Math.cos(Math.PI / 6)]];
    const face = faces.map(([x, z]) => ({ x, z, dot: x * f.x + z * f.z })).filter(o => o.dot > 0.2).sort((u, v) => Math.abs(u.dot - 0.5) - Math.abs(v.dot - 0.5))[0];
    if (!face) return false;
    for (let i = 0; i < N; i++) if (this.settled(i) && this.hasLamp(i) && !this.craneOn(WOOD, i)) opts.push(i);
    if (!opts.length) return false;
    const i = pick(opts), q = b.layout.posOf(i), foot = b.st.lampPostAt(i), R = 0.025 + 0.004;
    const spot = { cell: i, kind: 'post', cling: true, w: 1, local: [foot.x - q.x + face.x * R, S.deckTop + rand(0.1, 0.13), foot.z - q.z + face.z * R], face: Math.atan2(-face.x, -face.z), up: S.deckTop + 0.23 };
    this.addBird(BIRD.woodpecker, spot, Math.atan2(face.x, face.z) + rand(-0.6, 0.6), 0).stay = rand(9, 16);
    sightings.saw('woodpecker');
    return true;
  }

  // A magpie, drawn by the lantern glass: it stands below one on the boards and peers up at it.
  spawnMagpie() {
    const b = this.board, N = this.n * this.n, S = b.shape, opts = [];
    for (let i = 0; i < N; i++) if (this.settled(i) && this.hasLamp(i) && !this.craneOn(WOOD, i)) opts.push(i);
    if (!opts.length) return false;
    const i = pick(opts), q = b.layout.posOf(i), g = b.st.glassAt(i, WOOD);
    const gx = g.x - q.x, gz = g.z - q.z, x = gx * 0.35, z = gz * 0.35 - 0.03;
    const spot = { cell: i, kind: 'lamp', ground: true, w: 1, local: [x, S.deckTop, z], face: Math.atan2(gx - x, gz - z), peer: true };
    this.addBird(BIRD.magpie, spot, Math.random() * Math.PI * 2, 0).stay = rand(8, 13);
    sightings.saw('magpie');
    return true;
  }

  addBird(sp, spot, angle, delay = 0) {
    const g = this.geo.birds[sp.name], group = new THREE.Group();
    this.mesh(g.body, group);
    const head = new THREE.Group(); head.position.set(0, 0.06, 0.03); group.add(head); this.mesh(g.head, head);
    const wings = [-1, 1].map(side => { const w = new THREE.Group(); w.position.set(side * (sp.owl ? 0.031 : 0.024), sp.owl ? 0.074 : 0.058, 0.002); w.scale.x = side; group.add(w); this.mesh(g.wing, w); return w; });
    if (sp.owl) head.position.set(0, 0.088, 0);
    group.rotation.order = 'YXZ';
    group.visible = false;
    this.root.add(group);
    const target = this.spotPos(spot, new THREE.Vector3());
    const dist = rand(7, 9.5);
    const p0 = new THREE.Vector3(target.x + Math.sin(angle) * dist, target.y + rand(3.5, 5), target.z + Math.cos(angle) * dist);
    const p1 = new THREE.Vector3((p0.x + target.x) / 2, target.y + rand(1.2, 2), (p0.z + target.z) / 2);
    const bd = { sp, group, head, wings, spot, state: 'in', t: -delay, dur: rand(2.3, 3), p0, p1, p2: null, yaw: angle + Math.PI, flap: rand(7, 9), off: new THREE.Vector3(),
      act: null, gap: rand(0.4, 1), stay: rand(6, 15), look: 0, pitch: 0, roll: 0, cling: 0, rel: 0, prev: p0.clone(), leaveIn: -1, hootIn: -1 };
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
        // an owl comes in without a sound; the others call as they land, now and then
        if (!bd.sp.owl && Math.random() < 0.55) this.board.sound(bd.sp.name === 'magpie' ? 'rattle' : bd.sp.high ? 'caw' : bd.sp.cling ? 'chirp' : 'chirp');
      }
    } else if (bd.state === 'perch') {
      if (!this.spotValid(bd.spot)) { this.takeOff(bd, true); return; }
      this.spotPos(bd.spot, P).add(bd.off);
      setWings(-1.4);
      // little things to do: look about, peck, hop, turn, ruffle
      if (bd.sp.owl && (bd.hootIn -= dt) < 0) { bd.hootIn = rand(9, 17); this.board.sound('hoot'); }
      if (!bd.act) {
        bd.gap -= dt;
        if (bd.gap <= 0) {
          const sp = bd.sp, spot = bd.spot;
          const kinds = sp.cling ? ['drum', 'drum', 'look', 'climb'] : sp.owl ? ['look', 'look', 'look', 'ruffle'] : ['look', 'look', 'turn', 'ruffle'];
          if (spot.ground && !sp.cling) kinds.push('peck', 'peck', 'hop', 'hop');
          if (spot.peer) kinds.push('peer', 'peer', 'peer');
          if (spot.feed) kinds.push('peck', 'peck', 'peck');          // feeding the chicks
          const A = bd.act = { kind: pick(kinds), t: 0 };
          if (A.kind === 'look') { bd.look = sp.owl ? rand(-2.4, 2.4) : rand(-1.1, 1.1); A.dur = sp.owl ? rand(1.2, 2) : 0.2; }
          if (A.kind === 'drum') { A.dur = rand(0.45, 0.8); this.board.sound('drum'); }
          if (A.kind === 'climb') {
            A.from = bd.off.clone(); A.dur = 0.22;
            const room = (spot.up || 0) - spot.local[1] - A.from.y;
            A.to = A.from.clone(); A.to.y += room > 0.02 ? 0.02 : -0.02;
          }
          if (A.kind === 'peer') { A.dur = rand(0.8, 1.3); A.side = Math.random() < 0.5 ? -1 : 1; }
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
        if (A.kind === 'drum') bd.pitch = 0.6 * Math.abs(Math.sin(A.t * Math.PI * 15));
        if (A.kind === 'climb') bd.off.lerpVectors(A.from, A.to, smooth(u));
        // head cocked one way and then the other, looking up at the glass
        if (A.kind === 'peer') { bd.roll = 0.42 * A.side * Math.sin(u * Math.PI * 2); bd.pitch = -0.45 * Math.sin(u * Math.PI); }
        if (u >= 1) { bd.act = null; bd.pitch = 0; bd.roll = 0; bd.gap = bd.sp.owl ? rand(1.5, 4) : rand(0.5, 1.8); if (A.kind === 'hop' || A.kind === 'climb') bd.off.copy(A.to); }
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
    bd.head.rotation.y += (bd.look - bd.head.rotation.y) * Math.min(1, dt * (bd.sp.owl ? 2.2 : 14));
    bd.head.rotation.x = bd.pitch;
    bd.head.rotation.z += (bd.roll - bd.head.rotation.z) * Math.min(1, dt * 10);
    // a woodpecker turns upright against the stilt as it lands, and back to level as it flies
    if (bd.sp.cling) {
      const want = bd.state === 'perch' || (bd.state === 'in' && bd.t > bd.dur * 0.82) ? 1 : 0;
      bd.cling += (want - bd.cling) * Math.min(1, dt * 12);
    }
    G.rotation.set(-1.25 * bd.cling, bd.yaw, 0);
  }

  faceMotion(v, dt) {
    const P = v.group.position, dx = P.x - v.prev.x, dz = P.z - v.prev.z;
    if (dx * dx + dz * dz > 1e-8) v.yaw += wrap(Math.atan2(dx, dz) - v.yaw) * Math.min(1, dt * 10);
    v.prev.copy(P);
  }

  // ---- squirrels and marmots ---------------------------------------------------------------------------
  // A squirrel never pops into being in plain sight: it comes out from under a deck and up a stilt, or out
  // from under a tree on the bank and up the gangplank, and it leaves the same ways. A marmot comes and
  // goes by a chink in a wall.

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

  spawnRunner(side = 0, opts = {}) {
    if (this.runners.length) return false;
    const day = this.board.world.tod.lamp < 1.2;    // squirrels keep to the daylight; marmots are out till dusk
    const sides = side ? [side] : (Math.random() < 0.5 ? [WOOD, STONE] : [STONE, WOOD]);
    for (const p of sides) {
      if (p === WOOD && !day && !side) continue;
      const adj = this.linkGraph(p);
      // the marmot keeps off a tower whose roof has a hoist on it; a squirrel needs a way up onto its first deck
      const ok = i => this.settled(i) && !(p === STONE && this.craneOn(STONE, i));
      const starts = [...adj.keys()].filter(i => ok(i) && (p === STONE || this.squirrelWays(i).length));
      if (!starts.length) continue;
      const path = [opts.start != null && starts.includes(opts.start) ? opts.start : pick(starts)];
      const steps = 1 + Math.floor(Math.random() * 3);
      for (let k = 0; k < steps; k++) {
        const opts2 = (adj.get(path[path.length - 1]) || []).filter(j => !path.includes(j) && ok(j));
        if (!opts2.length) break;
        path.push(pick(opts2));
      }
      // ... and a way down off its last
      if (p === WOOD) while (path.length > 1 && !this.squirrelWays(path[path.length - 1]).length) path.pop();
      if (path.length < 2) continue;
      if (p === WOOD) this.addSquirrels(path, opts);
      else this.addRunner(p, path, this.marmotSteps(path));
      return true;
    }
    return false;
  }

  addRunner(p, path, steps, extra = {}) {
    const g = p === WOOD ? this.geo.squirrel : this.geo.marmot, group = new THREE.Group();
    group.rotation.order = 'YXZ';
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
    const r = { p, group, torso, head, tail, cells: path, steps, k: 0, t: 0, yaw: Math.atan2(f.x, f.z), pitch: 0, look: 0, state: 'go', ...extra };
    for (const c of path) this.taken.set(c, r);
    this.runners.push(r);
    this.counts.runners++;
    return r;
  }

  // One squirrel, or now and then a pair chasing each other round the gangways.
  addSquirrels(path, opts = {}) {
    const chase = opts.chase ?? sightings.chance('squirrel-chase', 0.12);
    const steps = this.squirrelSteps(path, { chase, lamp: opts.lamp, way: opts.way });
    if (!steps) return null;
    const lead = this.addRunner(WOOD, path, steps);
    if (steps.climbed) sightings.saw('squirrel-lamp');
    if (chase) {
      sightings.saw('squirrel-chase');
      // the second follows the same way a moment behind, a touch quicker, and never stops to sit
      const copy = steps.map(s => ({ ...s, start: null, speed: s.speed && s.speed * 1.08, dur: s.dur && (s.type === 'jump' ? s.dur : s.dur * 0.95) }));
      this.addRunner(WOOD, path, [{ type: 'wait', dur: 0.5, stage: 'in' }, ...copy], { follower: true });
    }
    return lead;
  }

  // Deck corners whose stilts stand clear (no floor filling the gap between two neighbouring decks), the
  // most camera-facing first, as unit directions out from the deck's middle.
  freeCorners(i) {
    const b = this.board, n = this.n, r = Math.floor(i / n), c = i % n, f = this.towardCamera();
    const wood = k => { const rr = r + DIRS[k][0], cc = c + DIRS[k][1]; return rr >= 0 && cc >= 0 && rr < n && cc < n && b.cells[rr * n + cc] === WOOD; };
    const out = [], gp = this.gangplankOf(i);
    for (let k = 0; k < 6; k++) {
      const a = k * SIXTH, x = Math.cos(a), z = Math.sin(a);
      if (gp && gp.dir[0] * x + gp.dir[1] * z > 0.95) continue;          // its stilt stands under the gangplank
      const either = [0, 1, 2, 3, 4, 5].filter(j => this.dirs[j].x * x + this.dirs[j].z * z > 0.8);   // the neighbours either side
      if (either.length === 2 && either.every(wood)) continue;
      out.push({ x, z, dot: x * f.x + z * f.z });
    }
    return out.sort((u, v) => v.dot - u.dot);
  }

  // The gangplank from deck i down to its bank, if one stands there now.
  gangplankOf(i) {
    for (const s of [0, 1]) { const l = this.board.links.get(`${i}:e${s}`); if (l && l.p === WOOD && (l.s ?? 1) >= 0.99 && l.dir) return l; }
    return null;
  }

  // A tree or bush out on the bank beyond deck i's gangplank, over open ground: where a squirrel lives.
  coverFor(i, l) {
    const w = this.board.world, F = w.flora;
    if (!F || !w.height) return null;
    const q = this.board.layout.posOf(i), [ox, oz] = l.dir;
    const x0 = q.x + ox * LAND_OFF, z0 = q.z + oz * LAND_OFF;
    let best = null, bestScore = Infinity;
    const piles = (w.covers || []).map(c => [c.x, w.height(c.x, c.z), c.z, c.s]);
    for (const [kind, list] of [['pine', F.pines], ['round', F.rounds], ['bush', F.bushes], ['pile', piles]]) for (const t of list) {
      const dx = t[0] - x0, dz = t[2] - z0, d = Math.hypot(dx, dz);
      if (d > 3.8 || d < 0.5 || dx * ox + dz * oz < 0.35 * d) continue;           // out on its own bank, away from the board
      let open = true;
      for (let k = 1; k < 10 && open; k++) if (w.height(x0 + dx * k / 10, z0 + dz * k / 10) < -0.12) open = false;   // no gorge or stream between
      if (!open) continue;
      const score = d * (kind === 'bush' ? 1.2 : kind === 'pile' ? 0.9 : 1) * (0.8 + Math.random() * 0.4);
      if (score < bestScore) { bestScore = score; best = { kind, x: t[0], y: kind === 'pine' ? t[1] + 0.05 : t[1], z: t[2], s: t[3] }; }
    }
    return best;
  }

  // The ways onto (and off) deck i: by a clear stilt, or by the bank if a gangplank and a tree are there.
  squirrelWays(i) {
    const ways = [], l = this.gangplankOf(i);
    if (l) { const cov = this.coverFor(i, l); if (cov) ways.push({ kind: 'bank', w: 1.3, l, cov }); }
    const corners = this.freeCorners(i);
    if (corners.length) ways.push({ kind: 'stilt', w: 1, c: corners[Math.random() < 0.7 || corners.length < 2 ? 0 : 1] });
    return ways;
  }

  squirrelSteps(path, { chase = false, lamp, way } = {}) {
    const b = this.board, S = b.shape, L = b.layout, steps = [];
    const first = path[0], last = path[path.length - 1];
    const w0 = this.squirrelWays(first), w1 = this.squirrelWays(last);
    if (!w0.length || !w1.length) return null;
    const pt = (c, [x, z], y) => ({ fn: out => this.cellPoint(c, x, y, z, out) });
    const spot = c => pt(c, this.craneOn(WOOD, c) ? this.deck(-0.12, 0.15) : this.deck(rand(-0.08, 0.08), rand(-0.08, 0.06)), S.deckTop);
    // a point a fraction f of the way from a's middle to c's: on a's boards, the gangway, or c's boards,
    // each at its own lift (a deck still settling carries what stands on it)
    const between = (a, c, f, y) => ({ fn: out => {
      const qa = L.posOf(a), qc = L.posOf(c), la = b.lift[a] || 0, lc = b.lift[c] || 0;
      const lift = f <= DECK_A ? la : f >= 1 - DECK_A ? lc : la + (lc - la) * (f - DECK_A) / (1 - 2 * DECK_A);
      return out.set(qa.x + (qc.x - qa.x) * f, y + lift, qa.z + (qc.z - qa.z) * f);
    } });
    const sit = (dur, more = {}) => { if (!chase) steps.push({ type: 'sit', dur, nibble: Math.random() < 0.25, ...more, stage: 'deck' }); };
    const add = (list, stage) => { for (const s of list) { s.stage = stage; steps.push(s); } };
    const choose = ways => (way && ways.find(w => w.kind === way)) || pickW(ways);    // a test may ask for one
    add(this.squirrelWay(first, choose(w0), false), 'in');
    const run = (to, speed = 1) => steps.push({ type: 'run', to, speed: chase ? speed * 1.45 : speed, hop: 0.018, stage: 'deck' });
    // a lantern on the way: now and then the squirrel shins up its post for a look round
    const lampAt = path.findIndex(c => this.hasLamp(c));
    const climb = lampAt >= 0 && !chase && (lamp ?? sightings.chance('squirrel-lamp', 0.4));
    const visit = c => {
      if (climb && c === path[lampAt]) { this.lampSteps(c, steps); steps.climbed = true; }
      else { run(spot(c), 1); sit(rand(0.6, 1.8)); }
    };
    visit(first);
    // from deck to deck: to the edge of the boards, a little hop down onto the gangway (it lies a step
    // lower), along it, and a hop up onto the next deck's boards. Never through either.
    const hop = (to, h) => steps.push({ type: 'jump', to, dur: chase ? 0.12 : 0.17, h, stage: 'deck' });
    for (let k = 1; k < path.length; k++) {
      const a = path[k - 1], c = path[k];
      run(between(a, c, DECK_A - 0.04, S.deckTop), 1.1);
      hop(between(a, c, DECK_A + 0.06, S.walkTop), 0.016);
      run(between(a, c, 1 - DECK_A - 0.06, S.walkTop), 1.1);
      hop(between(a, c, 1 - DECK_A + 0.04, S.deckTop), 0.024);
      if (k < path.length - 1 || Math.random() < 0.6 || (climb && c === path[lampAt])) visit(c);
    }
    add(this.squirrelWay(last, choose(w1), true), 'out');
    return steps;
  }

  hasLamp(c) { const lp = this.board.st.lamp; return this.board.cells[c] === WOOD && lp.p[c] === WOOD && lp.post[c] >= 0.99; }

  // Up the lantern's post on the side the camera sees, a sit on top to look round, and back down head first.
  lampSteps(c, steps) {
    const b = this.board, st = b.st, S = b.shape, f = this.towardCamera();
    const foot = st.lampPostAt(c), q = b.layout.posOf(c);
    const fx = foot.x - q.x, fz = foot.z - q.z;
    // the crook reaches in towards (-cos 30°, -sin 30°); climb a side across from it, facing the camera
    const sides = [[0.5, -SQ3 / 2], [-0.5, SQ3 / 2]];
    const [sx, sz] = sides[0][0] * f.x + sides[0][1] * f.z > sides[1][0] * f.x + sides[1][1] * f.z ? sides[0] : sides[1];
    const at = (d, y) => ({ fn: out => this.cellPoint(c, fx + sx * d, y, fz + sz * d, out) });
    const toward = Math.atan2(-sx, -sz), away = Math.atan2(sx, sz);
    const top = S.deckTop + 0.345;
    const list = [
      { type: 'run', to: at(0.1, S.deckTop), speed: 0.9, hop: 0.018 },
      { type: 'run', to: at(0.034, S.deckTop + 0.012), speed: 0.4, hop: 0, face: toward },
      { type: 'climb', to: at(0.034, top - 0.07), speed: 0.5, pitch: -Math.PI / 2, face: toward },
      { type: 'jump', to: at(0, top), dur: 0.3, h: 0.03 },
      { type: 'sit', dur: rand(1.8, 3.2), face: Math.atan2(f.x, f.z) + rand(-0.6, 0.6) },
      { type: 'jump', to: at(0.034, top - 0.06), dur: 0.26, h: 0.015, pitch: Math.PI / 2, face: away },
      { type: 'climb', to: at(0.034, S.deckTop + 0.03), speed: 0.65, pitch: Math.PI / 2, face: away },
      { type: 'run', to: at(0.11, S.deckTop), speed: 0.8, hop: 0.012 },
    ];
    for (const s of list) steps.push({ ...s, stage: 'deck', lamp: true });
  }

  // The steps of one way onto deck i (or, with `leaving`, off it and away).
  squirrelWay(i, way, leaving) {
    const S = this.board.shape, f = this.towardCamera();
    const pt = (x, z, y) => ({ fn: out => this.cellPoint(i, x, y, z, out) });
    if (way.kind === 'stilt') {
      // under the deck, away from the camera, is hidden: it comes and goes from there, up and down a stilt
      const { x: cx, z: cz } = way.c, R = S.stilt.r + S.stilt.w / 2 + 0.008, top = S.frame.bot - 0.05;
      const hid = pt(-f.x * 0.13 - cx * 0.04, -f.z * 0.13 - cz * 0.04, 0.002), hid2 = pt(-f.x * 0.16, -f.z * 0.16, 0.002);
      const foot = pt(cx * (R + 0.05), cz * (R + 0.05), 0.002), base = pt(cx * R, cz * R, 0.03), high = pt(cx * R, cz * R, top);
      const onto = pt(cx * 0.32, cz * 0.32, S.deckTop), toward = Math.atan2(-cx, -cz), away = Math.atan2(cx, cz);
      const round = pt(cx * 0.58, cz * 0.58, 0.45);         // the leap goes out round the frame's corner, never through it
      if (!leaving) return [
        { type: 'appear', from: hid2, to: hid, dur: 0.35 },
        { type: 'run', to: foot, speed: 0.9, hop: 0.014 },
        { type: 'run', to: base, speed: 0.35, hop: 0, face: toward },
        { type: 'climb', to: high, speed: 0.55, pitch: -Math.PI / 2, face: toward },
        { type: 'jump', to: onto, via: round, dur: 0.34 },
      ];
      return [
        { type: 'run', to: onto, speed: 1, hop: 0.018 },
        { type: 'jump', to: high, via: round, dur: 0.32, pitch: Math.PI / 2, face: away },
        { type: 'climb', to: base, speed: 0.75, pitch: Math.PI / 2, face: away },
        { type: 'run', to: foot, speed: 0.6, hop: 0.01 },
        { type: 'run', to: hid, speed: 1, hop: 0.014 },
        { type: 'hide', to: hid2, dur: 0.35 },
      ];
    }
    // by the bank: the gangplank, the grass, and a tree or bush to come from (or go to)
    const { l, cov } = way, [ox, oz] = l.dir, G = GANGPLANK, w = this.board.world;
    const yAt = x => G.y0 + (x - G.x0) / (G.x1 - G.x0) * (G.y1 - G.y0);
    const onDeck = pt(ox * 0.3, oz * 0.3, S.deckTop), plankIn = pt(ox * 0.5, oz * 0.5, yAt(0.5)), plankOut = pt(ox * 0.77, oz * 0.77, yAt(0.77));
    const over = pt(ox * 0.62, oz * 0.62, 0.47);            // up past the deck frame's corner
    const q = this.board.layout.posOf(i), gx = q.x + ox * LAND_OFF, gz = q.z + oz * LAND_OFF;
    const ground = (x, z) => ({ fn: out => out.set(x, w.height(x, z), z) });
    // the hiding place: under a pine's skirts or a bush, or up a broad tree's trunk into its leaves
    const cx = cov.x - f.x * 0.08 * cov.s, cz = cov.z - f.z * 0.08 * cov.s;
    const dx = cov.x - gx, dz = cov.z - gz, dl = Math.hypot(dx, dz) || 1;
    const trunkR = 0.1 * cov.s;
    const foot = cov.kind === 'round' ? { x: cov.x - dx / dl * (trunkR + 0.02), z: cov.z - dz / dl * (trunkR + 0.02) } : { x: cx, z: cz };
    const n = Math.max(2, Math.ceil(Math.hypot(foot.x - gx, foot.z - gz) / 0.32));
    const path = [];
    for (let k = 0; k <= n; k++) path.push(ground(gx + (foot.x - gx) * k / n, gz + (foot.z - gz) * k / n));
    const toTrunk = Math.atan2(dx, dz), fromTrunk = Math.atan2(-dx, -dz);
    const canopy = { fn: out => out.set(foot.x, cov.y + 0.62 * cov.s, foot.z) };
    const low = { fn: out => out.set(foot.x, cov.y + 0.06, foot.z) };
    const deep = cov.kind === 'round' ? null : ground(cov.x - f.x * 0.14 * cov.s, cov.z - f.z * 0.14 * cov.s);
    if (!leaving) {
      const s = [];
      if (cov.kind === 'round') {
        s.push({ type: 'appear', from: { fn: out => out.set(foot.x, cov.y + 0.7 * cov.s, foot.z) }, to: canopy, dur: 0.4, pitch: Math.PI / 2, face: fromTrunk });
        s.push({ type: 'climb', to: low, speed: 0.7, pitch: Math.PI / 2, face: fromTrunk });
      } else s.push({ type: 'appear', from: deep, to: path[n], dur: 0.4 });
      for (let k = n - 1; k >= 0; k--) s.push({ type: 'run', to: path[k], speed: 0.95, hop: 0.02 });
      s.push({ type: 'jump', to: plankOut, dur: 0.3, h: 0.05 });
      s.push({ type: 'run', to: plankIn, speed: 0.8, hop: 0.012 });
      s.push({ type: 'jump', to: onDeck, via: over, dur: 0.32 });
      return s;
    }
    const s = [
      { type: 'run', to: onDeck, speed: 1, hop: 0.018 },
      { type: 'jump', to: plankIn, via: over, dur: 0.3 },
      { type: 'run', to: plankOut, speed: 0.85, hop: 0.012 },
      { type: 'jump', to: path[0], dur: 0.3, h: 0.04 },
    ];
    for (let k = 1; k <= n; k++) s.push({ type: 'run', to: path[k], speed: 1, hop: 0.02 });
    if (cov.kind === 'round') {
      s.push({ type: 'run', to: { fn: out => out.set(foot.x, w.height(foot.x, foot.z) + 0.02, foot.z) }, speed: 0.4, hop: 0, face: toTrunk });
      s.push({ type: 'climb', to: canopy, speed: 0.6, pitch: -Math.PI / 2, face: toTrunk });
      s.push({ type: 'hide', to: { fn: out => out.set(foot.x, cov.y + 0.72 * cov.s, foot.z) }, dur: 0.4, pitch: -Math.PI / 2, face: toTrunk });
    } else s.push({ type: 'hide', to: deep, dur: 0.4 });
    return s;
  }

  marmotSteps(path) {
    const b = this.board, S = b.shape, L = b.layout, steps = [];
    const wall = (a, c, dy = 0) => ({ fn: out => { const qa = L.posOf(a), qc = L.posOf(c); return out.set((qa.x + qc.x) / 2, S.wallTop + dy + ((b.lift[a] || 0) + (b.lift[c] || 0)) / 2, (qa.z + qc.z) / 2); } });
    const angTo = (c, o) => { const q = L.posOf(c), p = L.posOf(o); return Math.atan2(p.x - q.x, p.z - q.z); };
    const rim = (c, a) => ({ fn: out => this.cellPoint(c, Math.sin(a) * 0.25, this.roofY(0.25, a), Math.cos(a) * 0.25, out) });
    // a warm afternoon: it may stretch out flat on the sun-warmed coping for a good while first
    const tod = b.world.tod.label, warm = tod === 'Afternoon' || tod === 'Golden hour';
    const bask = warm && sightings.chance('marmot-bask', 0.35);
    if (bask) sightings.saw('marmot-bask');
    // out of a chink in the first wall, up on each tower and round its roof, and back into a wall
    steps.push({ type: 'appear', from: wall(path[0], path[1], -0.07), to: wall(path[0], path[1]), dur: 0.4 });
    steps.push({ type: 'sit', dur: rand(1.4, 3), whistle: Math.random() < 0.4 });
    if (bask) steps.push({ type: 'sit', dur: rand(5, 9), bask: true });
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

  // Startled (or the ground went from under it). A marmot ducks into the wall where it is; a squirrel
  // dashes for the nearest way off, down a stilt or back to its tree, never vanishing in plain view.
  bolt(r, now = false) {
    if (r.state === 'gone' || r.state === 'bolt' || r.state === 'flee') return;
    if (r.p === WOOD && !now && r.group.visible) {
      const steps = this.fleeSteps(r);
      if (steps) { r.state = 'flee'; r.steps = steps; r.k = 0; r.t = 0; return; }
    }
    r.state = 'bolt'; r.t = 0; r.boltDur = now ? 0.12 : 0.28; r.s0 = r.group.scale.x;
  }

  fleeSteps(r) {
    const st = r.steps[r.k];
    if (!st || st.type === 'wait' || st.type === 'hide') return null;
    const fast = x => ({ ...x, start: null, speed: x.speed && x.speed * 2.2, dur: x.dur && x.dur * 0.65, stage: 'out' });
    if (st.stage === 'out') return r.steps.slice(r.k).filter(x => x.type !== 'sit').map(fast);   // already leaving: it hurries
    if (st.stage === 'in') {
      // still on its way up: straight back the way it came
      const back = r.steps.slice(0, r.k).filter(x => x.stage === 'in' && x.type !== 'wait');
      if (!back.length) return null;
      const rev = x => ({ type: x.type === 'jump' ? 'jump' : x.type === 'climb' ? 'climb' : 'run', speed: (x.speed || 1) * 2, dur: 0.22, h: x.h ?? 0.03, hop: 0.02,
        via: x.via, pitch: x.pitch != null ? -x.pitch : undefined, face: x.face != null ? x.face + Math.PI : undefined, stage: 'out' });
      const out = [{ ...rev(st), to: back[back.length - 1].to }];
      for (let k = back.length - 1; k >= 1; k--) out.push({ ...rev(back[k]), to: back[k - 1].to });
      const a = back[0];
      out.push({ type: 'hide', to: a.from || a.to, dur: 0.3, pitch: a.pitch != null ? -a.pitch : undefined, face: a.face != null ? a.face + Math.PI : undefined, stage: 'out' });
      return out;
    }
    // on the boards (or up a lantern's post): down the post first, then off by the nearest way
    const P = r.group.position, L = this.board.layout;
    let best = -1, bd = Infinity;
    for (const c of r.cells) { const q = L.posOf(c), d = Math.hypot(q.x - P.x, q.z - P.z); if (this.board.cells[c] === WOOD && d < bd) { bd = d; best = c; } }
    if (best < 0 || bd > 0.75) return null;
    const pre = [];
    if (st.lamp) for (let k = r.k; k < r.steps.length && r.steps[k].lamp; k++) if (r.steps[k].type !== 'sit') pre.push(fast(r.steps[k]));
    const corners = this.freeCorners(best), q = L.posOf(best);
    const near = u => Math.hypot(q.x + u.x * 0.4 - P.x, q.z + u.z * 0.4 - P.z);
    let way = corners.length ? { kind: 'stilt', c: corners.sort((u, v) => near(u) - near(v))[0] } : null;
    if (!way) way = this.squirrelWays(best).find(w => w.kind === 'bank') || null;
    if (!way) return null;
    return [...pre, ...this.squirrelWay(best, way, true).map(fast)];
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
    // the ground went: on the bank or a stilt it still has somewhere to be; up on the boards it ducks away
    if (r.cells.some(c => b.cells[c] !== r.p)) {
      const st = r.steps[r.k];
      if (!(r.p === WOOD && st && st.stage === 'out' && r.state === 'flee')) { this.bolt(r, true); return; }
    }
    const st = r.steps[r.k];
    if (!st) { done(); return; }
    r.t += dt;
    if (st.type === 'wait') { G.visible = false; if (r.t >= st.dur) { r.k++; r.t = 0; } return; }
    G.visible = true;
    let pose = 'run', u = 0;
    if (st.type === 'appear' || st.type === 'hide') {
      u = clamp(r.t / st.dur, 0, 1);
      const a = st.type === 'appear' ? st.from.fn(_a) : (st.start || (st.start = P.clone()));
      const c = st.to.fn(_b);
      P.lerpVectors(a, c, smooth(u));
      const grow = st.type === 'appear' ? clamp(u / 0.5, 0, 1) : 1 - clamp((u - 0.5) / 0.5, 0, 1);
      G.scale.setScalar(Math.max(0.001, full * grow));
      const d = _c.subVectors(c, a);
      if (st.face == null && Math.abs(d.x) + Math.abs(d.z) > 0.01) r.yaw = Math.atan2(d.x, d.z);
    } else if (st.type === 'run' || st.type === 'jump' || st.type === 'climb') {
      if (!st.start) st.start = P.clone();
      const c = st.to.fn(_b);
      const flat = Math.hypot(c.x - st.start.x, c.z - st.start.z), dist = Math.max(0.001, st.type === 'climb' ? st.start.distanceTo(c) : flat);
      const dur = st.type === 'jump' ? st.dur : dist / st.speed;
      u = clamp(r.t / dur, 0, 1);
      if (st.via) bez(P, st.start, st.via.fn(_a), c, u);
      else P.lerpVectors(st.start, c, u);
      if (st.type === 'jump' && !st.via) P.y += st.h * 4 * u * (1 - u);
      else if (st.type === 'run') P.y += st.hop * Math.abs(Math.sin((u * dist / (r.p === WOOD ? 0.09 : 0.06)) * Math.PI));
      if (st.face == null && flat > 0.01) r.yaw += wrap(Math.atan2(c.x - st.start.x, c.z - st.start.z) - r.yaw) * Math.min(1, dt * 16);
      G.scale.setScalar(full);
      pose = st.type === 'jump' ? 'leap' : 'run';
    } else if (st.type === 'sit') {
      u = clamp(r.t / st.dur, 0, 1);
      G.scale.setScalar(full);
      pose = st.bask ? 'bask' : 'sit';
      if (st.whistle && !st.whistled && r.t > 0.4) { st.whistled = true; this.board.sound('whistle'); }
      if (st.next == null) st.next = 0.3;
      st.next -= dt;
      if (st.next <= 0) { r.look = st.bask ? rand(-0.3, 0.3) : rand(-1, 1); st.next = st.bask ? rand(1.5, 3) : rand(0.4, 1); }
      if (r.p === WOOD) this.squirrelSits(r, st, dt, time);
    }
    if (st.face != null) r.yaw += wrap(st.face - r.yaw) * Math.min(1, dt * 18);
    // nose up a post or a trunk, nose down coming back, level otherwise
    const pitch = st.pitch ?? 0;
    r.pitch += (pitch - r.pitch) * Math.min(1, dt * (st.type === 'jump' ? 9 : 14));
    // pose: sitting up on the haunches, crouched for a leap, stretched out basking, or bounding along
    const sit = r.p === WOOD ? -0.7 : -0.95;
    const up = pose === 'sit' ? sit : pose === 'bask' ? 0.08 : pose === 'leap' ? -0.25 : -0.06 * Math.abs(Math.sin(time * 18));
    r.torso.rotation.x += (up - r.torso.rotation.x) * Math.min(1, dt * 12);
    r.head.rotation.x = pose === 'bask' ? 0.25 : -r.torso.rotation.x * 0.8 + (r.nibble ? 0.18 * Math.max(0, Math.sin(time * 26)) : 0);
    r.head.rotation.y += ((pose === 'sit' || pose === 'bask' ? r.look : 0) - r.head.rotation.y) * Math.min(1, dt * 10);
    // the plume streams back as it runs and flicks while it sits (hard, when it scolds)
    const flick = r.scold > 0 ? 0.45 * Math.sin(time * 30) : 0;
    const tail = r.p === WOOD ? (pose === 'sit' ? 0.12 * Math.sin(time * 5) + (Math.sin(time * 1.7) > 0.93 ? 0.35 : 0) + flick : -0.55 + 0.12 * Math.sin(time * 14))
      : (pose === 'sit' ? 0.25 * Math.sin(time * 5) : pose === 'bask' ? 0.05 : 0.1 * Math.sin(time * 14));
    r.tail.rotation.x += (tail - r.tail.rotation.x) * Math.min(1, dt * (r.scold > 0 ? 30 : 14));
    G.scale.y = G.scale.x * (pose === 'bask' ? 0.82 : 1);
    G.rotation.set(r.pitch, r.yaw, 0);
    if (u >= 1) { r.k++; r.t = 0; r.nibble = false; r.scold = 0; }
  }

  // While a squirrel sits it may nibble at something it found, and it scolds a bird that lands too close:
  // a small bird thinks better of it; a crow or a magpie sends the squirrel off instead.
  squirrelSits(r, st, dt, time) {
    if (st.nibble && r.t > 0.3 && r.t < st.dur - 0.2) {
      r.nibble = true;
      if (Math.random() < dt * 3) this.crumbs(r);
    } else r.nibble = false;
    if (r.scold > 0) {
      r.scold -= dt;
      if (r.scoldAt && !r.scoldAt.done && r.scold < 0.9) {
        r.scoldAt.done = true;
        const bd = r.scoldAt.bird;
        if (bd.sp.high) { r.scold = 0; this.bolt(r); } else if (this.birds.includes(bd) && bd.state === 'perch') this.takeOff(bd, true);
      }
      return;
    }
    if (st.scolded || r.follower) return;
    const P = r.group.position;
    for (const bd of this.birds) {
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
  growthPlan(i, p, blocked, vars = []) {
    const S = this.board.shape, rnd = seeded(i * 7 + p * 101 + this.n * 13 + (this.seed || 0)), f = this.towardCamera();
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
    // the rarer things (see VARIANTS)
    const daisy = (x, y, z, h) => [
      moss([x, y + h / 2, z], [0.005, h, 0.005], [0, 0, 0], FLOWER.stem),
      moss([x, y + h, z], [0.02, 0.005, 0.02], [0, R(0, 1.5), 0], FLOWER.white),
      moss([x, y + h + 0.003, z], [0.009, 0.005, 0.009], [0, 0, 0], FLOWER.eye),
    ];
    const sapling = (x, y, z) => [
      moss([x, y + 0.03, z], [0.01, 0.06, 0.01], [0, 0, 0], 0x6b4a2e),
      moss([x, y + 0.046, z], [0.05, 0.022, 0.05], [0, R(0, 1.6), 0], SPROUT[0]),
      moss([x, y + 0.067, z], [0.036, 0.02, 0.036], [0, R(0, 1.6), 0], SPROUT[1]),
      moss([x, y + 0.086, z], [0.02, 0.02, 0.02], [0, R(0, 1.6), 0], SPROUT[2]),
    ];
    const stages = [];
    if (p === STONE) {
      // faces of the base are at k·60°, its corners (and the ledge where the middle tier steps in) between
      const open = [0, 1, 2, 3, 4, 5].filter(k => !(blocked >> k & 1)).sort((a, c) => facing(c * SIXTH) - facing(a * SIXTH));
      const corners = [0, 1, 2, 3, 4, 5].filter(v => !(blocked >> v & 1 && blocked >> ((v + 1) % 6) & 1)).sort((a, c) => facing((c + 0.5) * SIXTH) - facing((a + 0.5) * SIXTH));
      const takeFace = (j, avoid = -1) => { const list = open.filter(k => k !== avoid); return list.length ? list[Math.min(list.length - 1, j)] : -1; };
      const apo = y => Math.cos(Math.PI / 6) * (0.36 - (y / (0.2 * S.K)) * 0.02) * S.K;   // the base's half-width at height y
      const onBase = (a, y, along = 0, out = 0.004) => [Math.sin(a) * (apo(y) + out) + Math.cos(a) * along, y, Math.cos(a) * (apo(y) + out) - Math.sin(a) * along];
      const midApo = Math.cos(Math.PI / 6) * 0.3 * S.K + 0.004;
      const BATTER = Math.atan2(0.02 * Math.cos(Math.PI / 6), 0.2);     // how far the base's faces lean in
      const lean = (a, roll = 0) => [-BATTER, a, roll];                   // lying flat on a face of the base
      // moss grown up from the foot of a face, where the damp stays: a ragged run of clumps, tallest in the
      // middle and darkest at the root, a few paler tips, and a tuft or two out on the ground before it
      const cushion = (a, along, w, hmax) => {
        const items = [], cols = Math.max(3, Math.round(w / 0.024)), cw = w / cols;
        let tips = 0;
        for (let c = 0; c < cols; c++) {
          const u = along - w / 2 + cw * (c + 0.5), mid = 1 - Math.abs(((c + 0.5) / cols) * 2 - 1);
          const h = hmax * (0.3 + 0.7 * mid) * R(0.65, 1.1);
          items.push(moss(onBase(a, h / 2, u, 0.0045), [cw * 1.04, h, 0.009], lean(a), MOSS[c % 2]));
          if (tips < 2 && rnd() < 0.5) { tips++; items.push(moss(onBase(a, h + 0.005, u + R(-0.004, 0.004), 0.004), [cw * R(0.45, 0.7), 0.011, 0.007], lean(a), MOSS[2 + (c % 2)])); }
        }
        const ground = (u, d, sz, col) => moss([Math.sin(a) * (apo(0) + d) + Math.cos(a) * u, sz[1] / 2, Math.cos(a) * (apo(0) + d) - Math.sin(a) * u], sz, [0, a + R(-0.35, 0.35), 0], col);
        items.push(ground(along + w * R(-0.3, 0.3), R(0.01, 0.016), [R(0.03, 0.045), R(0.009, 0.014), R(0.014, 0.02)], MOSS[1]));
        if (w > 0.1) items.push(ground(along + w * (rnd() < 0.5 ? -0.42 : 0.42), R(0.006, 0.012), [0.018, 0.008, 0.014], MOSS[0]));
        return items;
      };
      // ivy rooted at the foot of a face: a thin woody stem wandering up, leaves either side of it, the
      // youngest at the top paler and smaller
      const ivyRun = (a, along) => {
        const items = [], STEM = 0x4d3a22;
        let u = along;
        for (const [y0, y1] of [[0, 0.075], [0.07, 0.15], [0.145, 0.21]]) {
          items.push(moss(onBase(a, (y0 + y1) / 2, u, 0.003), [0.006, y1 - y0, 0.005], lean(a), STEM));
          u += R(-0.012, 0.012);
        }
        [[0.03, -1], [0.06, 1], [0.1, -1], [0.13, 1], [0.175, -1]].forEach(([y, sd], k) => {
          const sz = 0.026 - k * 0.002;
          items.push(moss(onBase(a, y, along + sd * 0.014 + R(-0.004, 0.004), 0.0045), [sz, sz * 0.85, 0.007], lean(a, sd * 0.5), MOSS[k < 3 ? 1 + (k % 2) : 3]));
        });
        return items;
      };
      const ledge = (v, r = 0.345) => { const a = (v + 0.5) * SIXTH; return [Math.sin(a) * r, S.ledge, Math.cos(a) * r, a]; };
      // 1. a patch of moss low on a face the camera sees (above the rim, which stays clear); or rosettes of
      // yellow-green lichen
      const f1 = takeFace(rnd() < 0.6 ? 0 : 1);
      if (f1 >= 0 && vars[0] === 'lichen') {
        const a = f1 * SIXTH;
        stages.push([[-0.045, 0.072, 0.03], [0.018, 0.098, 0.026], [0.052, 0.066, 0.02], [-0.012, 0.128, 0.022], [0.04, 0.135, 0.016]]
          .flatMap(([al, y, sz], k) => {
            // a rosette: a square and a paler one turned across it, so it reads round
            const at = al + R(-0.01, 0.01), roll = R(0, 1.5);
            return [moss(onBase(a, y, at, 0.003), [sz, sz, 0.005], lean(a, roll), LICHEN[k % 2]),
              moss(onBase(a, y, at, 0.0036), [sz * 0.72, sz * 0.72, 0.005], lean(a, roll + Math.PI / 4), LICHEN[2])];
          }));
      } else if (f1 >= 0) stages.push(cushion(f1 * SIXTH, R(-0.03, 0.03), 0.12, R(0.07, 0.095)));
      else stages.push([]);
      // 2. a fern on the ledge where the middle tier steps in; or a tuft of stonecrop in yellow flower
      if (corners.length) {
        const [x, y, z, a] = ledge(corners[Math.floor(rnd() * Math.min(2, corners.length))]);
        if (vars[1] === 'stonecrop') {
          const t = [Math.cos(a), -Math.sin(a)], o = [Math.sin(a), Math.cos(a)];
          const at = (u, v, h) => [x + t[0] * u + o[0] * v, y + h, z + t[1] * u + o[1] * v];
          stages.push([
            moss(at(0, 0, 0.005), [0.05, 0.01, 0.032], [0, a, 0], 0x6f8f3a),
            moss(at(0.012, -0.004, 0.011), [0.03, 0.008, 0.022], [0, a + 0.5, 0], 0x7f9f44),
            ...[[-0.016, 0.004], [0.004, 0.008], [0.019, -0.004], [-0.004, -0.008]].map(([u, v]) => moss(at(u, v, 0.016), [0.012, 0.005, 0.012], [0, R(0, 1.5), 0], FLOWER.yellow)),
          ]);
        } else stages.push(fern(x, y, z, a));
      } else stages.push([]);
      // 3. ivy climbing a face and on up the middle tier, round the side away from any wall
      const f3 = takeFace(rnd() < 0.5 ? 0 : 1, f1);
      if (f3 >= 0) {
        const a = f3 * SIXTH, ivy = ivyRun(a, R(-0.03, 0.03));
        const sides = rnd() < 0.5 ? [1, -1] : [-1, 1];
        const s = sides.find(t => !(blocked >> ((f3 + t + 6) % 6) & 1)) ?? sides[0];
        const am = a + s * Math.PI / 6, clear = !(blocked >> ((f3 + s + 6) % 6) & 1);
        // on round the corner and up the middle tier: its stem, then leaves, smaller as they go
        const onMid = (y, al, out = 0) => [Math.sin(am) * (midApo + out) + Math.cos(am) * al, y, Math.cos(am) * (midApo + out) - Math.sin(am) * al];
        const top = clear ? 0.4 : 0.3;
        ivy.push(moss(onMid((S.ledge + top) / 2, 0, -0.001), [0.006, top - S.ledge, 0.005], [0, am, 0], 0x4d3a22));
        for (const [k, y] of (clear ? [0.26, 0.3, 0.34, 0.38] : [0.26, 0.29]).entries()) {
          const sz = 0.024 - k * 0.003;
          ivy.push(moss(onMid(y, (k % 2 ? -1 : 1) * 0.013, 0.0005), [sz, sz * 0.85, 0.007], [0, am, (k % 2 ? -1 : 1) * 0.5], MOSS[k % 2 ? 2 : 3]));
        }
        // a snail working its slow way up a face beside the ivy
        if (vars[2] === 'snail') { const fs = takeFace(0, f3); if (fs >= 0) ivy.push({ kind: 'snail', on: 'wall', a: fs * SIXTH, along: R(-0.05, 0.05), y0: 0.04, y1: 0.17 }); }
        stages.push(ivy);
      } else stages.push([]);
      // 4. moss on the eaves of the roof, creeping up a ridge
      {
        const ridges = [0, 1, 2, 3, 4, 5].map(v => (v + 0.5) * SIXTH).sort((x, y) => facing(y) - facing(x));
        const a = ridges[Math.floor(rnd() * 3)], r = 0.31, tilt = Math.atan2(S.roofH, S.roofR);
        if (vars[3] === 'houseleek') {
          // a houseleek's rosette sat on the eaves: six fleshy leaves round a tight middle
          const rr = 0.285, cx = Math.sin(a) * rr, cz = Math.cos(a) * rr, cy = this.roofY(rr, a) + 0.008;
          stages.push([
            ...[0, 1, 2, 3, 4, 5].map(j => { const b = j * SIXTH + 0.3; return moss([cx + Math.sin(a + b) * 0.012, cy, cz + Math.cos(a + b) * 0.012], [0.012, 0.009, 0.028], [tilt * 0.8, a + b, 0], LEEK[j % 2]); }),
            moss([cx, cy + 0.006, cz], [0.016, 0.012, 0.016], [tilt * 0.8, a, 0], LEEK[2]),
          ]);
        } else {
          // moss along the eaves of one face, thinning out as it creeps up: clumps lying flat on the slope
          const fa = [0, 1, 2, 3, 4, 5].map(v => v * SIXTH).sort((x, y) => facing(y) - facing(x))[Math.floor(rnd() * 3)];
          const slope = Math.atan2(S.roofH, S.roofR * Math.cos(Math.PI / 6));
          const onRoof = (rr, u, lift) => { const x = Math.sin(fa) * rr + Math.cos(fa) * u, z = Math.cos(fa) * rr - Math.sin(fa) * u; return [x, this.roofY(Math.hypot(x, z), Math.atan2(x, z)) + lift, z]; };
          const u0 = R(-0.03, 0.03);
          stages.push([
            moss(onRoof(0.286, u0, 0.004), [0.085, 0.008, 0.034], [slope, fa, 0], MOSS[0]),
            moss(onRoof(0.27, u0 + R(-0.03, -0.012), 0.006), [0.042, 0.009, 0.03], [slope, fa, 0], MOSS[1]),
            moss(onRoof(0.258, u0 + R(0.004, 0.024), 0.007), [0.032, 0.01, 0.028], [slope, fa, 0], MOSS[2]),
            moss(onRoof(0.238, u0 + R(-0.012, 0.012), 0.008), [0.018, 0.011, 0.02], [slope, fa, 0], MOSS[3]),
          ]);
        }
      }
      // 5. a second patch on another face, and toadstools on the ledge
      const f5 = takeFace(2, f1), items = [];
      if (f5 >= 0) items.push(...cushion(f5 * SIXTH, R(-0.04, 0.04), 0.09, R(0.05, 0.075)));
      if (corners.length) {
        const v = corners[Math.min(corners.length - 1, 1 + Math.floor(rnd() * 2))], a = (v + 0.5) * SIXTH, t = Math.cos(a), u = -Math.sin(a);
        const [x, y, z] = ledge(v, 0.35);
        if (vars[4] === 'sapling') items.push(...sapling(x, y, z));          // a seedling pine, taking root
        else items.push(mush([x + t * 0.026, y, z + u * 0.026], 0.72), mush([x - t * 0.024, y, z - u * 0.024], 0.52));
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
      // a cushion of moss in a corner of the boards: a few clumps of different sizes heaped together, the
      // highest and palest in the middle, so it has no straight edge to it
      const patch = (q, col = P(MOSS.slice(0, 2))) => {
        const [x, y, z] = onDeck(q, 0.27), turn = -q.a + R(-0.4, 0.4);
        const t = [Math.cos(turn), -Math.sin(turn)], o = [Math.sin(turn), Math.cos(turn)];
        const at = (u, v, h) => [x + t[0] * u + o[0] * v, y + h, z + t[1] * u + o[1] * v];
        return [
          moss(at(0, 0, 0.003), [0.064, 0.006, 0.042], [0, turn, 0], col),
          moss(at(R(-0.016, -0.008), R(0.006, 0.012), 0.004), [0.04, 0.008, 0.034], [0, turn + 0.5, 0], MOSS[1]),
          moss(at(R(0.01, 0.02), R(-0.01, -0.004), 0.005), [0.03, 0.01, 0.026], [0, turn - 0.4, 0], MOSS[2]),
          moss(at(R(-0.006, 0.006), R(-0.004, 0.004), 0.008), [0.018, 0.012, 0.018], [0, turn + 0.8, 0], MOSS[3]),
        ];
      };
      // 1. moss creeping into a corner of the boards, and a pair of toadstools beside it
      const c1 = quiet[0];
      if (vars[0] === 'daisies') {
        const [ax, , az] = onDeck(c1, 0.26, 0.42), [bx, , bz] = onDeck(c1, 0.25, -0.4), [cx, , cz] = onDeck(c1, 0.32, 0.05);
        stages.push([...patch(c1), ...daisy(ax, S.deckTop, az, 0.03), ...daisy(bx, S.deckTop, bz, 0.024), ...daisy(cx, S.deckTop, cz, 0.02)]);
      } else stages.push([...patch(c1), mush(onDeck(c1, 0.27, 0.42), 0.8), mush(onDeck(c1, 0.26, -0.4), 0.6)]);
      // 2. moss climbing the foot of the front stilt, and a fern in another corner
      const c2 = quiet[1], st = posts[0];
      { const [x, , z] = onDeck(c2, 0.29);
        // the stilt's own frame: out from the deck's middle, and across, on the side the camera sees
        const W = S.stilt.w / 2, tx = -st.oz, tz = st.ox, sd = tx * f.x + tz * f.z >= 0 ? 1 : -1;
        const at = (r, u, y) => [st.x + st.ox * r + tx * sd * u, y, st.z + st.oz * r + tz * sd * u], yaw = [0, -st.a, 0];
        const foot = [
          // climbing the outer face from the ground: a broad dark root, a narrower run above, a pale tip
          moss(at(W + 0.0045, 0, 0.027), [0.009, 0.054, 0.05], yaw, MOSS[0]),
          moss(at(W + 0.0045, 0.008, 0.068), [0.008, 0.032, 0.03], yaw, MOSS[1]),
          moss(at(W + 0.004, 0.012, 0.092), [0.007, 0.017, 0.015], yaw, MOSS[3]),
          // round onto the side the camera sees, not so high
          moss(at(0.004, W + 0.0045, 0.021), [0.042, 0.042, 0.009], yaw, MOSS[1]),
          moss(at(0.012, W + 0.004, 0.05), [0.02, 0.017, 0.008], yaw, MOSS[2]),
          // and a cushion on the ground about its foot
          moss(at(W + 0.016, 0.006, 0.007), [0.026, 0.014, 0.05], [0, -st.a + 0.25, 0], MOSS[1]),
          moss(at(0.01, W + 0.015, 0.006), [0.034, 0.012, 0.022], [0, -st.a - 0.2, 0], MOSS[0]),
        ];
        if (vars[1] === 'snail') stages.push([...foot, { kind: 'snail', on: 'stilt', ox: st.ox, oz: st.oz, y0: 0.13, y1: 0.24 }]);
        else stages.push([...foot, ...fern(x, S.deckTop, z, Math.atan2(c2.ox, c2.oz), 0.055)]); }
      // 3. a cushion of moss on the very corner of the boards
      { const q = quiet[2] || quiet[0], [x, y, z] = onDeck(q, 0.36);
        const items = [moss([x, y + 0.004, z], [0.07, 0.012, 0.06], [0, -q.a, 0], MOSS[2]), moss([x - q.ox * 0.012, y + 0.014, z - q.oz * 0.012], [0.03, 0.014, 0.03], [0, 0.4, 0], MOSS[3])];
        if (vars[2] === 'dandelion') {
          // a dandelion gone to seed: a move close by and the clock blows away
          const [dx, , dz] = onDeck(q, 0.27, 0.5), ry = R(0, 3);
          items.push(moss([dx, y + 0.003, dz], [0.044, 0.004, 0.013], [0, ry, 0], 0x5e8a34), moss([dx, y + 0.003, dz], [0.013, 0.004, 0.04], [0, ry, 0], 0x6f9a3e),
            moss([dx, y + 0.036, dz], [0.005, 0.07, 0.005], [0, 0, 0], FLOWER.stem),
            { ...moss([dx, y + 0.076, dz], [0.03, 0.03, 0.03], [0, 0.4, 0], FLOWER.seed), puff: true });
        }
        stages.push(items); }
      // 4. bracket fungus on the outside of a stilt
      // (or pale foxfire, which glows faintly after dark)
      { const q = posts[1], a = Math.atan2(q.ox, q.oz), fox = vars[3] === 'foxfire';
        stages.push([0.14, 0.2].map((y, k) => ({ ...moss([q.x + q.ox * 0.04, y, q.z + q.oz * 0.04], [0.05 - k * 0.01, 0.012, 0.028], [0, a, 0], (fox ? FOXFIRE : FUNGUS)[k]), glow: fox }))); }
      // 5. moss in a further corner, more toadstools
      const c5 = quiet[3] || quiet[1];
      if (vars[4] === 'sapling') { const [x, , z] = onDeck(c5, 0.27, 0.35); stages.push([...patch(c5, MOSS[0]), ...sapling(x, S.deckTop, z)]); }
      else stages.push([...patch(c5, MOSS[0]), mush(onDeck(c5, 0.28, 0.38), 0.75), mush(onDeck(c5, 0.25, -0.42), 0.55)]);
    }
    return stages.map((inst, k) => ({ at: AGES[k], s: 0, delay: 0, inst }));
  }

  clearGrowth(i) {
    const g = this.growth && this.growth[i];
    const sn = this.snails && this.snails.get(i);
    if (sn) { this.root.remove(sn.mesh); this.snails.delete(i); }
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
    // foxfire brightens as night comes on
    const night = this.nightness(), nightChanged = Math.abs(night - this.nightSeen) > 0.04;
    if (nightChanged) this.nightSeen = night;
    for (let i = 0; i < N; i++) {
      const p = cells[i];
      let g = this.growth[i];
      // nothing is laid out until the game's seed is known (it is, long before anything is old enough)
      if (!p || !known || !(this.born[i] >= 0) || this.seed == null) { if (g) this.clearGrowth(i); continue; }
      const mask = this.blockedFaces(i, p);
      if (!g || g.player !== p) {
        this.clearGrowth(i);
        const vars = this.variantsFor(i, p);
        g = this.growth[i] = { player: p, mask, yaw, vars, stages: this.growthPlan(i, p, mask, vars), fresh: true, puffed: false };
      } else if (g.mask !== mask || g.yaw !== yaw) {
        // a wall now leaves by a face that had something on it (or the view turned): lay it out again
        const old = g.stages;
        this.clearGrowth(i);
        g.stages = this.growthPlan(i, p, mask, g.vars); g.mask = mask; g.yaw = yaw; g.fresh = true;
        g.stages.forEach((s, k) => { s.s = old[k].s; s.delay = old[k].delay; s.told = old[k].told; });
        this.growth[i] = g;
      }
      if (nightChanged && g.vars[3] === 'foxfire') g.fresh = true;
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
      // something rare, grown and up close where it can be seen: a note for the field book
      g.stages.forEach((st, k) => { if (!st.told && st.s >= 1 && g.vars[k] && this.show > 0.9) { st.told = true; sightings.saw(g.vars[k]); } });
      if (g.vars[3] === 'foxfire' && night > 0.5 && this.show > 0.5 && g.stages[3].s >= 1 && !reduced && Math.random() < dt * 1.6 * night) {
        const it = pick(g.stages[3].inst), q = b.layout.posOf(i);
        b.fx.emit(q.x + it.at[0] + rand(-0.02, 0.02), (b.lift[i] || 0) + it.at[1] + rand(0, 0.02), q.z + it.at[2] + rand(-0.02, 0.02), { color: 0xa6f2b6, size: 1, life: rand(0.6, 1.1), alpha: 0.6 * night, vy: 0.012, flicker: 0.25 });
      }
    }
    this.updateSnails(dt, reduced);
  }

  // Snails keep their own slow time: up a stilt or a wall over a minute or so, a rest, a turn, and down.
  updateSnails(dt, reduced) {
    const b = this.board, S = b.shape;
    for (let i = 0; i < this.growth.length; i++) {
      const g = this.growth[i];
      let it = null, st = null;
      if (g) for (const s of g.stages) { const f = s.inst.find(x => x.kind === 'snail'); if (f) { it = f; st = s; break; } }
      let sn = this.snails.get(i);
      const k = it ? smooth(clamp(st.s, 0, 1)) * smooth(this.show) : 0;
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
    const b = this.board, q = b.layout.posOf(i), lift = b.lift[i] || 0;
    let km = 0, ku = 0;
    for (const s of g.stages) {
      s.inst.forEach((it, j) => {
        // each part of a stage comes in a beat after the last (ivy climbs, a fern unfurls)
        const e = clamp(s.s * (1 + s.inst.length * 0.25) - j * 0.25, 0, 1), k = smooth(e) * smooth(this.show);
        if (it.kind === 'snail') return;                        // drawn on its own (updateSnails)
        const isMush = it.kind === 'mush';
        if (isMush ? ku >= PER.mush : km >= PER.moss) return;
        const slot = isMush ? i * PER.mush + ku++ : i * PER.moss + km++;
        const mesh = isMush ? this.mushI : this.mossI;
        if (k <= 0.001 || (it.puff && g.puffed)) { mesh.setMatrixAt(slot, _zero); return; }
        _o.position.set(q.x + it.at[0], lift + it.at[1], q.z + it.at[2]);
        _o.rotation.set(it.rot[0], it.rot[1], it.rot[2], 'YXZ');
        if (isMush) _o.scale.setScalar(it.size[0] * k);
        else _o.scale.set(it.size[0] * (0.4 + 0.6 * k), it.size[1] * k, it.size[2] * (0.4 + 0.6 * k));
        _o.updateMatrix();
        mesh.setMatrixAt(slot, _o.matrix);
        _col.setHex(it.col);
        if (it.glow && this.nightSeen > 0) _col.lerp(_glow, 0.55 * this.nightSeen).multiplyScalar(1 + 1.4 * this.nightSeen);
        mesh.setColorAt(slot, _col.multiplyScalar(dim));
      });
    }
    this.mossI.instanceMatrix.needsUpdate = true; this.mushI.instanceMatrix.needsUpdate = true;
    this.mossI.instanceColor.needsUpdate = true; this.mushI.instanceColor.needsUpdate = true;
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
      if (fed && !n.told && this.close) { n.told = true; sightings.saw('chicks'); }
    }
  }

  // ---- for tests --------------------------------------------------------------------------------------------

  get debug() {
    return {
      bird: (spot, kind) => { const s = spot || pick(this.perches()); return s ? this.addBird(BIRDS.find(b => b.name === kind) || pickW(BIRDS), s, Math.random() * 6.28, 0) : null; },
      perches: () => this.perches(),
      owl: () => this.spawnOwl(this.perches()),
      woodpecker: () => this.spawnWoodpecker(),
      magpie: () => this.spawnMagpie(),
      // every piece grows these (a list of five per side, as VARIANTS), from now on
      variants: (wood, stone) => { this.forced = wood || stone ? { [WOOD]: wood, [STONE]: stone } : null; for (let i = 0; i < this.growth.length; i++) this.clearGrowth(i); },
      snails: () => [...this.snails.entries()].map(([i, sn]) => ({ i, visible: sn.mesh.visible, x: sn.mesh.position.x, y: sn.mesh.position.y, z: sn.mesh.position.z })),
      season: () => this.season && this.season.name,
      runner: (p, opts) => this.spawnRunner(p, opts),
      butterfly: () => this.spawnButterfly(true),
      state: () => ({
        birds: this.birds.map(b => ({ name: b.sp.name, state: b.state, act: b.act && b.act.kind, cell: b.spot && b.spot.cell, kind: b.spot && b.spot.kind, x: b.group.position.x, y: b.group.position.y, z: b.group.position.z })),
        runners: this.runners.map(r => { const st = r.steps[r.k] || {}; return { p: r.p, state: r.state, cells: r.cells, step: r.k, of: r.steps.length, type: st.type, stage: st.stage, lamp: !!st.lamp, pitch: +r.pitch.toFixed(2), scale: +r.group.scale.x.toFixed(3), visible: r.group.visible, follower: !!r.follower, x: r.group.position.x, y: r.group.position.y, z: r.group.position.z }; }),
        flutters: this.flutters.map(f => ({ state: f.state, cell: f.spot.cell })),
        moths: this.moths.length,
        growth: this.growth ? this.growth.map((g, i) => g ? { i, stages: g.stages.map(s => +s.s.toFixed(2)) } : null).filter(Boolean) : [],
        nests: this.nests.filter(n => n.s > 0).length,
        hatched: this.nests.filter(n => n.hatched).length,
        begging: this.nests.filter(n => n.beg > 0.5).length,
        counts: { ...this.counts },
      }),
    };
  }
}
