// Set pieces: a little timber jib crane on each of the Woodsman's groups of three or more, and a
// block-and-tackle hoist on each of the Mason's. Every so often a crane swings its boom and dips
// its crate, and a hoist winches a block up under its legs and lets it down again: slow, quiet
// loops that leave the eye free for the move just played.
//
// Each stands on one piece of its group (the one most surrounded by its own side, so its height
// rises over friendly cells) and stays inside that cell: nothing reaches over a neighbour, and
// they cast no shadow, so an empty cell never looks occupied or darkened.

import THREE from './three.js';
import { part, merge, box, cyl, clamp } from './geo.js';
import { WOOD, STONE, DIRS } from './hex.js';

const T = { dark: 0x3e2414, wood: 0x6e4526, light: 0xe0bb80, iron: 0x2e2b2a, crate: 0xd2a35a, band: 0x7a4c24, weight: 0x7a746d };
const S = { block: 0xb7c1d0, blockSide: 0x8e9aac };
// The crews, who only come out when the view is close enough to make them out.
const F = { boot: 0x2a1c12, trouser: 0x3a4250, belt: 0x2a1c12, plaid: 0xb53b2b, plaidDark: 0x7e2419, skin: 0xe2a77f, beard: 0x7a4422, toque: 0x8e2a1c,
            smock: 0x6f8098, smockDark: 0x56667e, apron: 0xcdbd9c, hood: 0x45536a, dark: 0x626a76, grey: 0xb6bec8 };
const CREW_SIZE = 1.3;                 // the figures below are drawn about 0.17 tall; shown a little larger
const CREW_SHOW = 36, CREW_HIDE = 31;   // art pixels per world unit: out from here, back in below (a little lower, so it never flickers)

// Timber crane, in the mast's own frame (foot at the origin, on the deck).
const MAST = 0.4, REACH = 0.26, ROPE = 0.14, DIP = 0.06;
// Stone hoist: the apex (in the frame of the roof's eaves) and the block's hanging length, low and high.
const HOIST = { apex: [0, 0.48, 0], arm: [0.173, 0.48, -0.1], low: 0.205, high: 0.035 };

const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeOut = t => 1 - (1 - t) ** 3;
const pop = m => { let k = 0; for (; m; m &= m - 1) k++; return k; };

// A box from point a to point b (thickness w), for legs and ties.
function strut(a, b, w, color) {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = d.length();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  const e = new THREE.Euler().setFromQuaternion(q);
  return part(box(w, len, w), { color, at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], rot: [e.x, e.y, e.z] });
}

function craneGeometries(K) {
  const g = {};
  // ---- Woodsman: jib crane ----
  g.mast = merge([
    part(box(0.15, 0.03, 0.15), { color: T.dark, at: [0, 0.015, 0] }),             // sole plate
    part(box(0.065, MAST, 0.065), { color: T.wood, at: [0, MAST / 2, 0] }),
    strut([0.07, 0.03, 0], [0.02, 0.14, 0], 0.035, T.dark),                         // braces
    strut([0, 0.03, 0.07], [0, 0.14, 0.02], 0.035, T.dark),
    strut([-0.07, 0.03, 0], [-0.02, 0.14, 0], 0.035, T.dark),
    part(box(0.08, 0.03, 0.08), { color: T.light, at: [0, MAST - 0.005, 0] }),     // slewing cap
  ]);
  // the turning part, its pivot on the mast top: jib out along +x, counter-jib and weight behind
  g.jib = merge([
    part(box(REACH + 0.13, 0.055, 0.055), { color: T.wood, at: [(REACH - 0.13) / 2, 0.035, 0] }),
    part(box(0.04, 0.1, 0.04), { color: T.dark, at: [0, 0.1, 0] }),                 // king post
    strut([0, 0.14, 0], [REACH - 0.01, 0.06, 0], 0.03, T.light),                    // tie to the tip
    strut([0, 0.14, 0], [-0.1, 0.06, 0], 0.03, T.light),                            // tie to the weight
    part(box(0.085, 0.08, 0.075), { color: T.weight, at: [-0.105, 0.01, 0] }),      // counterweight
    part(box(0.045, 0.04, 0.045), { color: T.iron, at: [REACH, 0.0, 0] }),          // sheave at the tip
  ]);
  g.rope = part(box(0.035, 1, 0.035), { color: T.light, at: [0, -0.5, 0] });        // hangs from y = 0, scaled to length
  g.crate = merge([
    part(box(0.1, 0.085, 0.1), { color: T.crate, at: [0, -0.0425, 0] }),
    part(box(0.106, 0.018, 0.106), { color: T.band, at: [0, -0.014, 0] }),
    part(box(0.106, 0.018, 0.106), { color: T.band, at: [0, -0.071, 0] }),
  ]);
  // ---- Mason: a tripod over the finial with a short cathead beam, its block and tackle hanging
  // beside the finial (never over it, so a beacon there is never hidden). The frame's origin is the
  // middle of the roof's eaves; the legs stand on the slope.
  const roofH = 0.13 * K, roofR = 0.33 * K;
  const slope = r => (1 - r / roofR) * roofH - 0.01;           // roof height at radius r, a little sunk
  const A = HOIST.apex, E = HOIST.arm;
  const feet = [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6].map(a => [Math.cos(a) * 0.27, slope(0.27), Math.sin(a) * 0.27]);
  // the winch rides on the front-right leg, a third of the way up
  const fl = feet[1], wf = 0.34;
  const wp = [fl[0] + (A[0] - fl[0]) * wf, fl[1] + (A[1] - fl[1]) * wf, fl[2] + (A[2] - fl[2]) * wf];
  g.winchAt = wp;
  g.K = K;
  g.frame = merge([
    ...feet.map(f => strut(f, A, 0.05, T.wood)),
    part(box(0.075, 0.055, 0.075), { color: T.iron, at: A }),                        // head binding
    strut([A[0], A[1] + 0.01, A[2]], [E[0] + 0.02, E[1] + 0.01, E[2]], 0.05, T.wood),   // cathead beam
    part(box(0.04, 0.05, 0.04), { color: T.iron, at: [E[0], E[1] - 0.035, E[2]] }),  // pulley block
    strut([A[0] + 0.02, A[1] - 0.04, A[2] + 0.015], [wp[0] + 0.02, wp[1] + 0.035, wp[2] + 0.015], 0.025, T.light),   // fall down the leg to the winch
    part(box(0.03, 0.07, 0.1), { color: T.dark, at: [wp[0] + 0.045, wp[1], wp[2]] }),        // winch cheek
  ]);
  // the drum and crank turn about x (across the leg)
  g.drum = merge([
    part(cyl(0.035, 0.035, 0.08, 8), { color: T.light, rot: [0, 0, Math.PI / 2] }),
    part(box(0.02, 0.08, 0.02), { color: T.iron, at: [-0.05, -0.035, 0] }),
    part(box(0.05, 0.02, 0.02), { color: T.iron, at: [-0.07, -0.07, 0] }),
  ]);
  g.block = merge([
    part(box(0.03, 0.03, 0.03), { color: T.iron, at: [0, -0.01, 0] }),              // hook
    part(box(0.1, 0.08, 0.1), { color: S.block, at: [0, -0.065, 0] }),
    part(box(0.105, 0.012, 0.025), { color: T.light, at: [0, -0.03, 0] }),           // rope sling
    part(box(0.025, 0.012, 0.105), { color: T.light, at: [0, -0.03, 0] }),
  ]);
  // ---- the crews: a figure about 0.17 tall, facing +z, feet at the origin; head and arms move ----
  const legs = (trouser, boot) => [
    part(box(0.03, 0.02, 0.04), { color: boot, at: [-0.019, 0.01, 0.005] }),
    part(box(0.03, 0.02, 0.04), { color: boot, at: [0.019, 0.01, 0.005] }),
    part(box(0.028, 0.046, 0.03), { color: trouser, at: [-0.017, 0.043, 0] }),
    part(box(0.028, 0.046, 0.03), { color: trouser, at: [0.017, 0.043, 0] }),
  ];
  g.woodBody = merge([
    ...legs(F.trouser, F.boot),
    part(box(0.074, 0.012, 0.047), { color: F.belt, at: [0, 0.071, 0] }),
    part(box(0.072, 0.052, 0.045), { color: F.plaid, at: [0, 0.103, 0] }),
    part(box(0.074, 0.011, 0.047), { color: F.plaidDark, at: [0, 0.094, 0] }),       // the plaid's bands
    part(box(0.074, 0.009, 0.047), { color: F.plaidDark, at: [0, 0.115, 0] }),
  ]);
  g.woodHead = merge([                                                                // pivot at the neck
    part(box(0.046, 0.044, 0.044), { color: F.skin, at: [0, 0.024, 0] }),
    part(box(0.05, 0.024, 0.014), { color: F.beard, at: [0, 0.012, 0.022] }),
    part(box(0.054, 0.022, 0.052), { color: F.toque, at: [0, 0.054, -0.002] }),
    part(box(0.022, 0.014, 0.022), { color: F.toque, at: [0, 0.071, -0.004] }),
  ]);
  const arm = (sleeve) => merge([                                                    // pivot at the shoulder
    part(box(0.022, 0.046, 0.026), { color: sleeve, at: [0, -0.021, 0] }),
    part(box(0.02, 0.016, 0.022), { color: F.skin, at: [0, -0.05, 0] }),
  ]);
  g.woodArm = arm(F.plaid);
  g.stoneBody = merge([
    ...legs(F.smockDark, F.boot),
    part(box(0.076, 0.04, 0.05), { color: F.smock, at: [0, 0.07, 0] }),              // the smock's skirt
    part(box(0.07, 0.05, 0.045), { color: F.smock, at: [0, 0.105, 0] }),
    part(box(0.05, 0.07, 0.008), { color: F.apron, at: [0, 0.075, 0.027] }),         // leather apron
  ]);
  g.stoneHead = merge([
    part(box(0.044, 0.042, 0.042), { color: F.skin, at: [0, 0.023, 0.002] }),
    part(box(0.05, 0.022, 0.014), { color: F.dark, at: [0, 0.011, 0.022] }),         // a short dark beard,
    part(box(0.036, 0.008, 0.008), { color: F.grey, at: [0, 0.02, 0.028] }),         // and a grey moustache
    part(box(0.054, 0.05, 0.03), { color: F.hood, at: [0, 0.03, -0.014] }),          // the hood, back
    part(box(0.054, 0.014, 0.05), { color: F.hood, at: [0, 0.05, 0] }),              // and over the brow
  ]);
  g.stoneArm = arm(F.smock);

  // shade the block's sides a touch darker so it reads as a cut stone
  const col = g.block.attributes.color, nor = g.block.attributes.normal;
  const side = new THREE.Color(S.blockSide), base = new THREE.Color(S.block);
  for (let i = 36; i < 72; i++) if (Math.abs(nor.getY(i)) < 0.5) col.setXYZ(i, side.r, side.g, side.b); else col.setXYZ(i, base.r, base.g, base.b);
  return g;
}

class Crane {
  constructor(kind, geo, mat, seed) {
    this.kind = kind;
    this.root = new THREE.Group();
    this.root.visible = false;
    const mesh = (g, parent = this.root) => { const m = new THREE.Mesh(g, mat); m.castShadow = false; m.receiveShadow = true; parent.add(m); return m; };
    if (kind === WOOD) {
      this.mast = mesh(geo.mast);
      this.jib = new THREE.Group(); this.root.add(this.jib);
      this.jib.position.y = MAST;
      this.arm = mesh(geo.jib, this.jib);
      this.hang = new THREE.Group(); this.jib.add(this.hang);     // swings under the jib tip
      this.hang.position.set(REACH, 0, 0);
      this.rope = mesh(geo.rope, this.hang);
      this.crate = mesh(geo.crate, this.hang);
    } else {
      this.frame = mesh(geo.frame);
      this.drum = mesh(geo.drum, this.frame);
      this.drum.position.set(...geo.winchAt);
      this.hang = new THREE.Group(); this.frame.add(this.hang);
      this.hang.position.set(HOIST.arm[0], HOIST.arm[1] - 0.06, HOIST.arm[2]);
      this.rope = mesh(geo.rope, this.hang);
      this.block = mesh(geo.block, this.hang);
    }
    // the crew: the Woodsman's hand stands on the deck by the mast and hauls; the Mason's turns the winch
    this.crew = new THREE.Group(); this.crew.visible = false; this.root.add(this.crew);
    const w = kind === WOOD;
    this.body = mesh(w ? geo.woodBody : geo.stoneBody, this.crew);
    this.head = new THREE.Group(); this.head.position.y = 0.128; this.crew.add(this.head);
    mesh(w ? geo.woodHead : geo.stoneHead, this.head);
    this.arms = [-1, 1].map(side => {
      const a = new THREE.Group(); a.position.set(side * 0.047, 0.124, 0); this.crew.add(a);
      mesh(w ? geo.woodArm : geo.stoneArm, a);
      return a;
    });
    if (w) {
      // to the right of the mast (as the camera first sees it) and a little in front, so the boom never
      // hides them, turned side-on to it
      this.crew.position.set(0.15, 0, 0.06);
      this.crew.rotation.y = Math.atan2(-0.15, -0.02);
    } else {
      // on the roof by the winch, facing it, the crank in both hands
      // (in front of the tripod's legs, as the camera sees it, so none of them hides the figure)
      const wp = geo.winchAt, x = wp[0] - 0.06, z = wp[2] + 0.12, r = Math.hypot(x, z);
      this.crew.position.set(x, (1 - r / (0.33 * geo.K)) * 0.13 * geo.K - 0.004, z);
      this.crew.rotation.y = Math.atan2(wp[0] + 0.03 - x, wp[2] - z);
    }
    this.crewS = 0;           // how far the crew has popped up (they come out when the view is close)
    this.seed = seed;
    this.hub = -1; this.on = false; this.s = 0; this.rate = 1.6; this.delay = 0;
    this.yaw = seed * 2.4; this.loop = null; this.wait = 2 + seed * 1.7;
    this.lift = 0;            // hoist: 0 = block low, 1 = high under the pulley
    this.dip = 0;             // crane: crate lowered by this much
    this.swing = 0; this.swingV = 0; this.lastYawV = 0;
    this.crank = 0;
  }
}

export class Cranes {
  constructor(board) {
    this.board = board;
    this.geo = craneGeometries(board.K);
    this.mat = {
      [WOOD]: board.world.lit(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })),
      [STONE]: board.world.lit(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })),
    };
    this.pool = { [WOOD]: [], [STONE]: [] };
  }

  build(n) {
    const b = this.board;
    this.n = n;
    this.max = n <= 7 ? 2 : 3;
    this.frozen = 0;           // the side whose cranes stand idle (the loser, once the game is over)
    this.pool = { [WOOD]: [], [STONE]: [] };
    for (const p of [WOOD, STONE]) {
      this.mat[p].color.setScalar(1);
      // one spare per side, so a crane can fold away while another goes up
      for (let k = 0; k <= this.max; k++) {
        const c = new Crane(p, this.geo, this.mat[p], (k * 0.37 + (p === STONE ? 0.19 : 0)) % 1);
        b.root.add(c.root);
        this.pool[p].push(c);
      }
    }
    const L = b.layout, o = L.pos(0, 0);
    this.dirs = DIRS.map(([dr, dc]) => { const q = L.pos(dr, dc); return { x: q.x - o.x, z: q.z - o.z }; });
  }

  // Where a group's crane should stand: the piece with the most neighbours of its own side, then the
  // one whose cells behind it (as the camera sees it) are its own, then the one nearest the middle.
  hubOf(group, an) {
    const L = this.board.layout, yaw = this.board.yaw || 0;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    let cx = 0, cz = 0;
    for (const c of group.cells) { const q = L.posOf(c); cx += q.x / group.cells.length; cz += q.z / group.cells.length; }
    let best = -1, bestScore = -Infinity;
    for (const c of group.cells) {
      const m = an.masks[c];
      let behind = 0;
      for (let k = 0; k < 6; k++) if (m & (1 << k) && this.dirs[k].x * fx + this.dirs[k].z * fz < -0.1) behind++;
      const q = L.posOf(c);
      const score = pop(m) * 10 + behind * 3 - Math.hypot(q.x - cx, q.z - cz);
      if (score > bestScore) { bestScore = score; best = c; }
    }
    return best;
  }

  refresh(an, instant) {
    if (!this.n) return;
    const cells = this.board.cells;
    for (const p of [WOOD, STONE]) {
      const pool = this.pool[p];
      const groups = an.sides[p].groups.filter(g => g.cells.length >= 3)
        .sort((a, b) => b.cells.length - a.cells.length || a.cells[0] - b.cells[0]).slice(0, this.max);
      const kept = new Set(), wanted = [];
      for (const g of groups) {
        const inGroup = new Set(g.cells);
        let cur = null;
        for (const c of pool) if (c.on && !kept.has(c) && cells[c.hub] === p && inGroup.has(c.hub) && (!cur || pop(an.masks[c.hub]) > pop(an.masks[cur.hub]))) cur = c;
        const ideal = this.hubOf(g, an);
        // stay put unless a far better spot has opened up (moving cranes about is distracting)
        if (cur && pop(an.masks[ideal]) - pop(an.masks[cur.hub]) < 3) { kept.add(cur); continue; }
        wanted.push(ideal);
      }
      for (const c of pool) if (c.on && !kept.has(c)) this.fold(c, instant || cells[c.hub] !== p);
      for (const hub of wanted) {
        const c = pool.find(c => !c.on && c.s === 0) || pool.find(c => !c.on);
        if (!c) continue;
        this.raise(c, hub, instant);
      }
    }
  }

  raise(c, hub, instant) {
    const still = !!this.board.reduced;
    c.hub = hub; c.on = true; c.loop = null; c.lift = 0; c.dip = 0; c.swing = 0; c.swingV = 0;
    c.wait = 3 + ((hub * 0.618 + c.seed) % 1) * 5;
    c.s = instant || still ? 1 : 0; c.delay = instant || still ? 0 : 0.45;      // after the gangways and walls have reached the new piece
    if (!instant) this.board.sound(c.kind === WOOD ? 'crane-up' : 'hoist-up', { delay: still ? 0.15 : 0.5 });
    this.place(c);
  }

  fold(c, instant) {
    instant = instant || !!this.board.reduced;
    c.on = false; c.loop = null; c.delay = 0;
    c.rate = instant ? 0 : 3.2;
    if (instant) { c.s = 0; c.root.visible = false; }
  }

  // ---- victory -----------------------------------------------------------------------------------

  victoryBegin(winner) { this.frozen = 3 - winner; for (const c of this.pool[this.frozen]) c.loop = null; }
  // The winning wave reaches a cell: its crane's work is done, so it folds away.
  lock(cell, instant) { for (const p of [WOOD, STONE]) for (const c of this.pool[p]) if (c.on && c.hub === cell) this.fold(c, instant); }
  clearVictory() { this.frozen = 0; for (const p of [WOOD, STONE]) this.mat[p].color.setScalar(1); }

  // ---- per frame ---------------------------------------------------------------------------------

  place(c) {
    const b = this.board, q = b.layout.posOf(c.hub), lift = b.lift[c.hub] || 0;
    if (c.kind === WOOD) {
      // behind the cell's middle, opposite the lantern post, so the two never meet
      c.root.position.set(q.x - 0.102, b.deckTop + lift, q.z - 0.064);
    } else {
      // on the roof's eaves, turned so the block hangs on the screen's right of the finial
      c.root.position.set(q.x, 0.43 * b.K + lift, q.z);
      c.root.rotation.y = b.yaw || 0;
    }
  }

  update(dt, time) {
    if (!this.n) return;
    const b = this.board, reduced = !!b.reduced;
    this.close = b.closeness >= (this.close ? CREW_HIDE : CREW_SHOW);
    const close = this.close;
    if (b.winner && this.frozen) this.mat[this.frozen].color.setScalar(b.dim);
    for (const p of [WOOD, STONE]) for (const c of this.pool[p]) {
      if (!c.on && c.s === 0) { c.root.visible = false; continue; }
      if (c.delay > 0) { c.delay -= dt; if (c.s === 0) { c.root.visible = false; continue; } }
      else if (c.on) c.s = Math.min(1, c.s + dt / 0.7);
      else c.s = Math.max(0, c.s - dt * (b.cells[c.hub] === p ? c.rate : 7));
      if (c.s === 0 && !c.on) { c.root.visible = false; continue; }
      c.root.visible = true;
      this.place(c);
      // idle loop, once standing (not while the loser's cranes stand idle, nor with reduced motion)
      if (c.on && c.s === 1 && !reduced && this.frozen !== p) this.idle(c, dt);
      this.pose(c, dt, time);
      this.crewPose(c, dt, time, close && c.on && c.s === 1);
    }
  }

  // The crew pops up once the view is close enough to make them out, and works with the crane.
  crewPose(c, dt, time, show) {
    const reduced = !!this.board.reduced;
    c.crewS = reduced ? (show ? 1 : 0) : clamp(c.crewS + (show ? dt / 0.3 : -dt / 0.15), 0, 1);
    c.crew.visible = c.crewS > 0;
    if (!c.crew.visible) return;
    const e = easeOut(c.crewS) * CREW_SIZE;
    c.crew.scale.set(e, e, e);
    const [l, r] = c.arms, idle = reduced || this.frozen === c.kind;
    if (reduced) time = 0;                    // standing easy
    const ph = time * 0.7 + c.seed * 9;
    let la = 0.06 * Math.sin(ph), ra = -0.06 * Math.sin(ph), bob = 0, look = 0.35 * Math.sin(time * 0.23 + c.seed * 5) * (Math.sin(time * 0.11 + c.seed) > 0.4 ? 1 : 0);
    if (!idle && c.kind === WOOD && c.loop) {
      const t = c.loop.t;
      if (t < 2.6) { la = ra = -1.25; bob = 0; look = 0; }            // leaning on the guide rope as the boom swings
      else if (t < 4.4) {                                               // then hand over hand as the crate dips and rises
        const h = (t - 2.6) * 7.5;
        la = -1.5 - 0.7 * Math.sin(h); ra = -1.5 + 0.7 * Math.sin(h); bob = 0.003 * Math.abs(Math.sin(h)); look = 0;
      }
    } else if (!idle && c.kind === STONE && c.loop) {
      // both hands on the crank, going round with it
      la = ra = -1.35 + 0.35 * Math.sin(c.crank); bob = 0.003 * (1 + Math.cos(c.crank)); look = -0.25;
    } else if (c.kind === STONE) { la = ra = -0.2 + 0.04 * Math.sin(ph); }   // resting a hand on the winch
    l.rotation.x = la; r.rotation.x = ra;
    l.rotation.z = -0.08; r.rotation.z = 0.08;
    c.body.position.y = bob; c.head.position.y = 0.128 + bob; l.position.y = r.position.y = 0.124 + bob;
    c.head.rotation.y += (look - c.head.rotation.y) * Math.min(1, dt * 3);
  }

  idle(c, dt) {
    if (!c.loop) {
      c.wait -= dt;
      if (c.wait > 0) return;
      if (c.kind === WOOD) {
        const turn = (0.9 + ((c.seed * 7.3 + c.yaw) % 1) * 1.1) * (Math.sin(c.yaw * 3.1 + c.hub) > 0 ? 1 : -1);
        c.loop = { t: 0, from: c.yaw, to: c.yaw + turn };
      } else c.loop = { t: 0 };
    }
    const L = c.loop;
    L.t += dt;
    if (c.kind === WOOD) {
      // swing the boom round (2.6 s), dip the crate and lift it again (1.8 s)
      const a = clamp(L.t / 2.6, 0, 1);
      c.yaw = L.from + (L.to - L.from) * easeInOut(a);
      const d = L.t - 2.6;
      c.dip = d < 0 ? 0 : d < 0.7 ? DIP * easeInOut(d / 0.7) : d < 1.1 ? DIP : d < 1.8 ? DIP * (1 - easeInOut((d - 1.1) / 0.7)) : 0;
      if (d >= 1.8) { c.loop = null; c.dip = 0; c.wait = 6 + ((c.seed * 13.7 + c.yaw) % 1) * 7; }
    } else {
      // winch the block up (2.4 s), hold, let it down (2 s)
      const t = L.t;
      const was = c.lift;
      c.lift = t < 2.4 ? easeInOut(t / 2.4) : t < 3.6 ? 1 : t < 5.6 ? 1 - easeInOut((t - 3.6) / 2) : 0;
      c.crank += (c.lift - was) * 18;
      if (t >= 5.6) { c.loop = null; c.lift = 0; c.wait = 7 + ((c.seed * 11.3 + c.crank) % 1) * 6; }
    }
  }

  pose(c, dt, time) {
    const s = c.s, e = easeOut(s);
    if (c.kind === WOOD) {
      // going up: the mast rises, then the jib runs out and the crate drops onto its rope
      c.mast.scale.set(1, Math.max(0.001, clamp(e * 1.6, 0, 1)), 1);
      const j = clamp((s - 0.45) / 0.55, 0, 1);
      c.jib.visible = j > 0;
      c.jib.position.y = MAST * clamp(e * 1.6, 0, 1);
      c.jib.scale.set(Math.max(0.001, easeOut(j)), 1, 1);
      c.jib.rotation.y = c.yaw;
      c.hang.position.x = REACH * easeOut(j);
      // the crate swings a little behind the boom as it turns, settling on its own
      const yawV = c.loop ? (c.yaw - (c.prevYaw ?? c.yaw)) / Math.max(dt, 1e-3) : 0;
      c.prevYaw = c.yaw;
      const acc = (yawV - c.lastYawV) / Math.max(dt, 1e-3);
      c.lastYawV = yawV;
      c.swingV += (-28 * c.swing - 2.2 * c.swingV - acc * 0.02) * dt;
      c.swing = clamp(c.swing + c.swingV * dt, -0.2, 0.2);
      c.hang.rotation.x = c.swing;
      const len = (ROPE + c.dip) * clamp((s - 0.6) / 0.4, 0, 1) + 0.001;
      c.rope.scale.set(1, len, 1);
      c.crate.position.y = -len;
      c.crate.visible = s > 0.6;
      c.rope.visible = s > 0.6;
    } else {
      // going up: the legs stand, then the block is slung on
      c.frame.scale.set(1, Math.max(0.001, e), 1);
      const k = clamp((s - 0.55) / 0.45, 0, 1);
      c.block.visible = c.rope.visible = k > 0;
      // the block hangs just clear of the finial or beacon at rest, and close under the pulley at the top
      const len = (HOIST.low + (HOIST.high - HOIST.low) * c.lift) * easeOut(k) + 0.001;
      c.rope.scale.set(1, len, 1);
      c.block.position.y = -len;
      c.block.rotation.y = 0.12 * Math.sin((this.board.reduced ? 0 : time) * 0.8 + c.seed * 6);
      c.drum.rotation.x = c.crank;
    }
  }
}
