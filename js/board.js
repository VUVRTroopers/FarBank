// The playing surface: basalt columns, the four goal edges, hover feedback, and the two kinds of
// piece — the Woodsman's timber decks (joined by plank walkways) and the Mason's stone towers
// (joined by walls) — with the animations that put them up and take them down.

import THREE from './three.js';
import { Layout, SQ3, HEX_R, hexPrism, part, merge, box, cyl, cone, dodeca, lerp, clamp } from './geo.js';
import { tileAtlas, tileMaterial, basaltSideTexture, masonryTexture, labelTexture, detailMaterial, rng } from './textures.js';
import { WOOD, STONE, EMPTY, DIRS, letters, geometry } from './hex.js';
import { WATER_Y } from './world.js';
import * as P from './props.js';
import { analyse } from './analysis.js';
import { Structures } from './structures.js';
import { Wildlife } from './wildlife.js';

const FWD = [0, 1, 5];                  // DIRS indices that own a connector (the other three are opposites)
const WOOD_ROT = Math.PI / 6;           // planks lie across the Woodsman's line of travel
const K = 1.12;                         // overall piece scale (1 = a deck 0.68 across)

export const COLORS = {
  wood: { plank: [0xb75a2e, 0xa8502a, 0xc46636, 0x9e4a26], frame: 0x5a2b14, rail: 0xd9b27a, glow: 0xffc070, ui: '#c8432b' },
  stone: { base: 0x6c7b90, mid: 0x8494ab, cap: 0x2f62a8, rim: 0x1f467d, glow: 0x9fd0ff, ui: '#2f6fbf' },
};

// ---- easing ------------------------------------------------------------------------------------
const easeOut = t => 1 - (1 - t) ** 3;
const easeIn = t => t * t * t;
function bounce(t) {
  const n = 7.5625, d = 2.75;
  if (t < 1 / d) return n * t * t;
  if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
  if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
  return n * (t -= 2.625 / d) * t + 0.984375;
}
const backOut = t => { const s = 1.9; t -= 1; return t * t * ((s + 1) * t + s) + 1; };

// ---- part geometries (shared) ------------------------------------------------------------------
function pieceGeometries() {
  const F = COLORS.wood.frame, RAIL = COLORS.wood.rail;
  const g = {
    post: merge([part(box(0.075, 0.4, 0.075), { color: F }), part(box(0.095, 0.035, 0.095), { color: RAIL, at: [0, 0.19, 0] })]),
    beam: part(box(0.74, 0.07, 0.08), { color: F }),
    plank: part(box(0.14, 0.05, 0.68), { color: 0xffffff }),   // planks touch: a sub-pixel gap would alias into dots
    base: part(cyl(0.34, 0.36, 0.2, 6), { color: COLORS.stone.base, rot: [0, Math.PI / 6, 0] }),
    mid: part(cyl(0.29, 0.31, 0.17, 6), { color: COLORS.stone.mid }),
    cap: merge([
      part(cyl(0.35, 0.35, 0.06, 6), { color: COLORS.stone.rim, rot: [0, Math.PI / 6, 0], at: [0, 0.03, 0] }),
      part(cone(0.33, 0.13, 6), { color: COLORS.stone.cap, rot: [0, Math.PI / 6, 0], at: [0, 0.125, 0] }),
      part(dodeca(0.04), { color: 0xe0bc5e, at: [0, 0.205, 0] }),
    ]),
  };
  // walkway from x=0 to x=1: stringers and slats (the rope rails are separate, one per side, so a
  // rail can drop away where the walkway runs inside a fused platform)
  const W = [];
  for (const z of [-0.13, 0.13]) W.push(part(box(1, 0.055, 0.055), { color: F, at: [0.5, 0.205, z] }));
  for (let k = 0; k < 6; k++) W.push(part(box(0.075, 0.04, 0.38), { color: k % 2 ? 0xa8502a : 0xbd6032, at: [0.25 + k * 0.1, 0.25, 0] }));
  g.walk = merge(W);
  // one side's rail, centred on the walkway's middle: two little posts and a rope
  g.rail = merge([
    ...[-0.14, 0.14].map(x => part(box(0.035, 0.17, 0.035), { color: F, at: [x, 0.34, 0.2] })),
    part(box(0.34, 0.025, 0.025), { color: RAIL, at: [0, 0.415, 0.2] }),
  ]);
  // stone wall from x=0 to x=1, with two merlons
  g.wall = merge([
    part(box(1, 0.3, 0.22), { color: COLORS.stone.base, at: [0.5, 0.15, 0] }),
    part(box(1, 0.06, 0.27), { color: COLORS.stone.mid, at: [0.5, 0.33, 0] }),
    part(box(0.11, 0.08, 0.25), { color: COLORS.stone.mid, at: [0.4, 0.4, 0] }),
    part(box(0.11, 0.08, 0.25), { color: COLORS.stone.mid, at: [0.6, 0.4, 0] }),
  ]);
  for (const name of ['post', 'beam', 'plank', 'base', 'mid', 'cap']) g[name].scale(K, K, K);
  g.walk.scale(1, K, K); g.rail.scale(1, K, K); g.wall.scale(1, K, K);
  // whole pieces, for ghosts
  const deck = [];
  const post0 = merge([part(box(0.075, 0.4, 0.075), { color: F }), part(box(0.095, 0.035, 0.095), { color: RAIL, at: [0, 0.19, 0] })]);
  for (const o of DECK0.post) { const q = post0.clone(); q.translate(o[0], o[1], o[2]); deck.push(q); }
  for (const o of DECK0.beam) deck.push(part(box(0.74, 0.07, 0.08), { color: F, at: o }));
  DECK0.plank.forEach((o, k) => deck.push(part(box(0.14, 0.05, 0.68), { color: COLORS.wood.plank[k % 4], at: o })));
  g.deck = merge(deck);
  g.deck.scale(K, K, K);
  g.deck.rotateY(WOOD_ROT);
  g.tower = merge([
    part(cyl(0.34, 0.36, 0.2, 6), { color: COLORS.stone.base, rot: [0, Math.PI / 6, 0], at: [0, TOWER0.base, 0] }),
    part(cyl(0.29, 0.31, 0.17, 6), { color: COLORS.stone.mid, at: [0, TOWER0.mid, 0] }),
    part(cyl(0.35, 0.35, 0.06, 6), { color: COLORS.stone.rim, rot: [0, Math.PI / 6, 0], at: [0, TOWER0.cap + 0.03, 0] }),
    part(cone(0.33, 0.13, 6), { color: COLORS.stone.cap, rot: [0, Math.PI / 6, 0], at: [0, TOWER0.cap + 0.125, 0] }),
  ]);
  g.tower.scale(K, K, K);
  return g;
}

// Layout of a deck's parts, in the deck's own frame (x along the line of travel).
const DECK0 = {
  post: [[-0.27, 0.2, -0.27], [0.27, 0.2, -0.27], [-0.27, 0.2, 0.27], [0.27, 0.2, 0.27]],
  beam: [[0, 0.235, -0.21], [0, 0.235, 0.21]],
  plank: [[-0.28, 0.295, 0], [-0.14, 0.295, 0], [0, 0.295, 0], [0.14, 0.295, 0], [0.28, 0.295, 0]],
};
const TOWER0 = { base: 0.1, mid: 0.285, cap: 0.37 };
// The same, at the piece scale.
const DECK = Object.fromEntries(Object.entries(DECK0).map(([k, list]) => [k, list.map(v => v.map(x => x * K))]));
const TOWER = Object.fromEntries(Object.entries(TOWER0).map(([k, v]) => [k, v * K]));
// Where a figure stands on top of a piece.
export const STAND = { wood: (0.295 + 0.025) * K, stone: (0.37 + 0.17) * K };

// A tiny timeline of tweens. A tween may name an owner: cancel(owner) stops all of that owner's tweens
// at once, so an animation that has been overtaken (a piece taken back while it is still being built,
// a link pulled while it is still growing) can never write over what replaced it.
class Tweens {
  constructor() { this.list = []; this.now = 0; }
  add(delay, dur, fn, done, owner = null) {
    const tw = { t0: this.now + delay, dur, fn, done, owner, started: false, dead: false };
    this.list.push(tw);
    return tw;
  }
  update(dt) {
    this.now += dt;
    const list = this.list, keep = [];
    for (const tw of list) {              // live: a tween added by a callback runs this frame too
      if (tw.dead) continue;
      if (this.now < tw.t0) { keep.push(tw); continue; }
      const t = tw.dur > 0 ? clamp((this.now - tw.t0) / tw.dur, 0, 1) : 1;
      tw.fn(t, !tw.started);
      tw.started = true;
      if (tw.dead) continue;              // its own step cancelled it
      if (t >= 1) { tw.dead = true; if (tw.done) tw.done(); } else keep.push(tw);
    }
    // cleared from a callback: keep what was added since, drop the rest
    this.list = this.list === list ? keep : this.list.concat(keep.filter(tw => !tw.dead));
  }
  cancel(owner) { if (owner) for (const tw of this.list) if (tw.owner === owner) tw.dead = true; }
  clear() { for (const tw of this.list) tw.dead = true; this.list = []; }
  get busy() { return this.list.some(tw => !tw.dead); }
}

export class Board3D {
  constructor(scene, world, fx, sound) {
    this.scene = scene; this.world = world; this.fx = fx; this.sound = sound || (() => {});
    // How far a lit piece leans towards its side's glow colour, and how much it brightens. Kept low so
    // the planks and stones keep their tones under a bright sun instead of clipping to a flat blob.
    this.glow = { [WOOD]: [0.3, 0.08], [STONE]: [0.3, 0.8] };   // stone parts are vertex-coloured, so they brighten instead
    this.root = new THREE.Group();
    scene.add(this.root);
    this.tweens = new Tweens();
    this.geo = pieceGeometries();
    // Which of the stone textures' hand-drawn levels to show (0 = finest), set from the zoom.
    this.detail = { top: { value: 2 }, side: { value: 2 }, masonry: { value: 2 } };
    this.closeness = 0;                   // art pixels per world unit, for details that only show up close
    this.artCloseness = 0;                // the same in the renderer's own art pixels (finer than closeness in Sharp)
    this.tiles = tileAtlas();             // 64 different stones for the columns' tops
    this.mat = {
      piece: new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
      top: tileMaterial(this.tiles.texture, this.detail.top),
      side: detailMaterial(new THREE.MeshLambertMaterial({ map: basaltSideTexture(5) }), this.detail.side, 'side'),
      masonry: detailMaterial(new THREE.MeshLambertMaterial({ map: masonryTexture(9) }), this.detail.masonry, 'masonry'),
      redLog: new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
      glass: new THREE.MeshBasicMaterial({ color: 0xffd27a }),
      ring: { [WOOD]: new THREE.MeshBasicMaterial({ color: 0xff8a52, transparent: true, opacity: 0.95, depthWrite: false }), [STONE]: new THREE.MeshBasicMaterial({ color: 0x8cc4ff, transparent: true, opacity: 0.95, depthWrite: false }) },
      ghost: { [WOOD]: ghostMaterial(0xffb07a), [STONE]: ghostMaterial(0xa8d4ff) },
      ghostDepth: ghostMaterial(0, true),
      hint: new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.9, depthWrite: false }),
      last: new THREE.MeshBasicMaterial({ color: 0xfff2c8, transparent: true, opacity: 0.6, depthWrite: false }),
      label: new Map(),
    };
    this.hover = -1;
    this.hoverPlayer = WOOD;
    this.labels = [];
    this.K = K;
    this.deckTop = 0.32 * K;              // top of a deck's planks
    this.towerTop = (0.37 + 0.205) * K;   // a tower's finial
    this.st = new Structures(this);
    // the pieces' measurements, for the wildlife that perches and grows on them
    this.shape = {
      K, WOOD_ROT, post: DECK.post, deckTop: this.deckTop,
      postTop: 0.4075 * K,                // top of a deck post's cap
      walkTop: 0.27 * K,                  // a walkway's slats
      wallTop: 0.36 * K,                  // a wall's coping, between its two merlons
      ledge: (TOWER0.base + 0.1) * K,     // where a tower's middle tier steps in from its base
      roofBase: (TOWER0.cap + 0.06) * K, roofR: 0.33 * K, roofH: 0.13 * K,   // the six-sided cone of a roof
    };
    this.wild = new Wildlife(this);
  }

  // ---- building ---------------------------------------------------------------------------------

  build(n) {
    for (const o of [...this.root.children]) this.root.remove(o);
    this.tweens.clear();
    this.n = n;
    const L = this.layout = new Layout(n);
    const N = n * n;
    this.cells = new Int8Array(N);
    this.lift = new Float32Array(N); this.liftV = new Float32Array(N); this.liftTarget = new Float32Array(N);
    this.active = new Set();
    this.lit = new Float32Array(N);     // victory glow per cell
    this.locked = new Set();            // cells of the winning path, settled into place
    this.cellTok = new Array(N).fill(null);   // owner of each cell's running build or removal
    this.slotLink = new Map();          // instance slot → the link drawing it (a dying link may share it)
    this.dim = 1;

    // Columns: one per cell, then a skirt of lower columns stepping down to the water.
    const skirt = [];   // (no stepped columns: the river ends drop sheer to the water)
    const r0 = rng(n * 31);
    const colGeo = hexPrism(HEX_R * 0.955, 7, 1.6);
    const cols = this.columns = new THREE.InstancedMesh(colGeo, [this.mat.top, this.mat.side], N + skirt.length);
    const o = new THREE.Object3D(), tint = new THREE.Color();
    this.colRot = new Float32Array(N + skirt.length);
    const tiles = this.pickTiles(n), tileAttr = new Float32Array((N + skirt.length) * 2);
    for (let i = 0; i < N; i++) {
      const p = L.posOf(i);
      this.colRot[i] = Math.floor(r0() * 6) * Math.PI / 3;
      o.position.set(p.x, 0, p.z); o.rotation.set(0, this.colRot[i], 0); o.updateMatrix();
      cols.setMatrixAt(i, o.matrix);
      tileAttr[i * 2] = tiles[i]; tileAttr[i * 2 + 1] = this.colRot[i];
      const v = 0.92 + r0() * 0.12;
      cols.setColorAt(i, tint.setRGB(v, v * (0.99 + r0() * 0.02), v * (0.98 + r0() * 0.03)));
    }
    colGeo.setAttribute('tile', new THREE.InstancedBufferAttribute(tileAttr, 2));
    skirt.forEach(([r, c, y], k) => {
      const p = L.pos(r, c), i = N + k;
      o.position.set(p.x, y, p.z); o.rotation.set(0, Math.floor(r0() * 6) * Math.PI / 3, 0); o.updateMatrix();
      cols.setMatrixAt(i, o.matrix);
      const v = 0.62 + r0() * 0.1;
      cols.setColorAt(i, tint.setRGB(v * 0.92, v * 0.97, v));
    });
    cols.castShadow = true; cols.receiveShadow = true;
    this.root.add(cols);
    this.colBase = new THREE.Object3D();

    // Pieces: fixed instance slots per cell (unused slots are scaled to nothing).
    const inst = (geo, count) => {
      const m = new THREE.InstancedMesh(geo, this.mat.piece, count);
      m.castShadow = true; m.receiveShadow = true;
      m.frustumCulled = false;
      const zero = new THREE.Matrix4().makeScale(0, 0, 0), white = new THREE.Color(1, 1, 1);
      for (let i = 0; i < count; i++) { m.setMatrixAt(i, zero); m.setColorAt(i, white); }
      this.root.add(m);
      return m;
    };
    this.I = {
      post: inst(this.geo.post, N * 4), beam: inst(this.geo.beam, N * 2), plank: inst(this.geo.plank, N * 5),
      base: inst(this.geo.base, N), mid: inst(this.geo.mid, N), cap: inst(this.geo.cap, N),
      walk: inst(this.geo.walk, N * 3), wall: inst(this.geo.wall, N * 3),
      ramp: inst(this.geo.walk, N * 2), stub: inst(this.geo.wall, N * 2),
      // walkway rails: two per walkway (links in slots 0..3N-1, bank ramps after them)
      railA: inst(this.geo.rail, N * 5), railB: inst(this.geo.rail, N * 5),
    };
    this.pieceState = new Array(N).fill(null);   // per cell: animated part states
    this.links = new Map();                       // "i:k" → {mesh, slot, from, to, s}
    this.railDirty = new Set();
    this.ring = geometry(n).ring;
    this.an = null;

    this.buildEdges();
    this.buildMarkers();
    this.buildLabels();
    this.st.build(n);
    this.wild.build(n);
  }

  buildEdges() {
    const L = this.layout, n = this.n;
    const add = (geo, mat, cast = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; this.root.add(m); return m; };
    const outward = { near: [-0.5, SQ3 / 2], far: [0.5, -SQ3 / 2], up: [-0.5, -SQ3 / 2], down: [0.5, SQ3 / 2] };
    this.outward = outward;
    this.edgeMeshes = {};
    const R = HEX_R;
    // Woodsman's banks: red-painted logs, staked down.
    for (const side of ['near', 'far']) {
      const c = side === 'near' ? 0 : n - 1;
      const a = L.pos(-0.5, c), b = L.pos(n - 0.5, c);
      const [ox, oz] = outward[side], off = R + 0.17;
      const mx = (a.x + b.x) / 2 + ox * off, mz = (a.z + b.z) / 2 + oz * off;
      const len = n + 0.25;
      const parts = [];
      const segs = Math.max(2, Math.round(n / 3));
      for (let s = 0; s < segs; s++) {
        const t0 = s / segs, t1 = (s + 1) / segs;
        parts.push(P.log(len / segs + 0.02, 0.16, { at: [lerp(-len / 2, len / 2, (t0 + t1) / 2), 0.1, 0], bark: s % 2 ? 0xb8322a : 0xa52b24, end: 0x6e1c17, seg: 7 }));
      }
      for (let s = 0; s <= segs; s++) parts.push(part(box(0.08, 0.42, 0.08), { color: 0x4a2a16, at: [lerp(-len / 2, len / 2, s / segs), 0.12, 0.19] }));
      const g = merge(parts);
      const m = add(g, this.mat.piece);
      m.position.set(mx, 0, mz);
      // log axis (x) runs along v = (√3/2, 1/2)
      m.rotation.y = -Math.atan2(0.5, SQ3 / 2) + (side === 'far' ? Math.PI : 0);
      this.edgeMeshes[side] = [m];
    }
    // Mason's ends: a crenellated parapet crowning a stone wall that rises sheer from the river. A paved
    // ledge, a step below the cells, runs from the wall in to the edge cells and fills the notches between
    // them, so the wall is built onto the board rather than standing off it.
    for (const side of ['up', 'down']) {
      const r = side === 'up' ? 0 : n - 1;
      const mid = L.pos(r, (n - 1) / 2);
      const sgn = side === 'down' ? 1 : -1;            // local +z is the 'down' side's outward
      const len = n + 0.3;
      const inner = R * 0.48, wallIn = R, outer = R + PARAPET.depth;   // distances out from the edge cells' centres
      // the wall and its ledge, down below the water (uv in world units: the courses run on unbroken)
      const ledge = worldBox(len, PARAPET.ledge + 7, outer - inner, [0, (PARAPET.ledge - 7) / 2, sgn * (inner + outer) / 2]);
      const wall = worldBox(len, PARAPET.top - PARAPET.ledge, outer - wallIn, [0, (PARAPET.top + PARAPET.ledge) / 2, sgn * (wallIn + outer) / 2]);
      const rotY = -Math.atan2(-0.5, SQ3 / 2);
      const meshes = [ledge, wall].map(g => { const m = add(g, this.mat.masonry); m.position.set(mid.x, 0, mid.z); m.rotation.y = rotY; return m; });
      const cz = sgn * (wallIn + outer) / 2;
      const caps = [part(box(len + 0.08, 0.06, PARAPET.depth + 0.06), { color: 0x9fb0c8, at: [0, PARAPET.top + 0.03, cz] })];
      const merlons = Math.round(len / 0.75);
      for (let k = 0; k < merlons; k++) caps.push(part(box(0.26, 0.11, PARAPET.depth), { color: k % 2 ? 0x8a9bb5 : 0x95a6bf, at: [lerp(-len / 2 + 0.25, len / 2 - 0.25, k / (merlons - 1)), PARAPET.top + 0.115, cz] }));
      const cap = add(merge(caps), this.mat.piece);
      cap.position.set(mid.x, 0, mid.z); cap.rotation.y = rotY;
      this.edgeMeshes[side] = [...meshes, cap];
    }
    this.edgeLine = side => {
      const fixed = side === 'near' ? ['c', 0] : side === 'far' ? ['c', n - 1] : side === 'up' ? ['r', 0] : ['r', n - 1];
      const [ox, oz] = outward[side], off = R + (side === 'near' || side === 'far' ? 0.17 : PARAPET.depth / 2);
      return t => { const v = -0.5 + t * n; const p = fixed[0] === 'c' ? L.pos(v, fixed[1]) : L.pos(fixed[1], v); return [p.x + ox * off, p.z + oz * off]; };
    };
  }

  buildMarkers() {
    const L = this.layout, n = this.n, w = this.world;
    const corners = [
      { p: L.pos(0, 0), o: [-1, 0] }, { p: L.pos(0, n - 1), o: [0, -1] },
      { p: L.pos(n - 1, n - 1), o: [1, 0] }, { p: L.pos(n - 1, 0), o: [0, 1] },
    ];
    this.lanterns = [];
    for (const { p, o } of corners) {
      const x = p.x + o[0] * 0.95, z = p.z + o[1] * 0.78;
      const post = new THREE.Mesh(w.geo.lanternPost, w.mat.prop);
      post.position.set(x, 0.0, z);
      post.rotation.y = o[0] > 0 ? Math.PI : o[1] > 0 ? Math.PI / 2 : o[1] < 0 ? -Math.PI / 2 : 0;
      post.castShadow = true;
      const glass = new THREE.Mesh(w.geo.lanternGlass, this.mat.glass);
      post.add(glass);
      this.root.add(post);
      const lp = new THREE.Vector3(0.29, 0.87, 0).applyEuler(post.rotation).add(post.position);
      const light = new THREE.PointLight(0xffb060, 0, 4.5, 2);
      light.position.copy(lp);
      w.addLamp(light, 2.2, 0.12, 'lantern');
      this.lanterns.push({ post, light, glass });
    }
    // Banners along the far edges only (the near edges stay low so nothing hides a cell).
    this.banners = [];
    const banner = (x, z, team, rotY, side) => {
      const pole = new THREE.Mesh(w.geo.bannerPole, w.mat.prop);
      this.banners.push({ pole, side });
      pole.position.set(x, 0, z); pole.rotation.y = rotY; pole.castShadow = true;
      const cloth = new THREE.Mesh(w.geo.bannerCloth.clone(), w.mat.cloth[team]);
      cloth.position.set(0, 1.46, 0.2); cloth.rotation.y = Math.PI / 2;
      cloth.castShadow = true;
      pole.add(cloth);
      this.root.add(pole);
      w.cloths.push({ mesh: cloth, base: Float32Array.from(cloth.geometry.attributes.position.array), phase: Math.random() * 6 });
    };
    const R = HEX_R;
    for (const f of [0.18, 0.5, 0.82]) {
      const pf = L.pos((n - 1) * f, n - 1), [fx, fz] = this.outward.far;
      banner(pf.x + fx * (R + 0.48), pf.z + fz * (R + 0.48), 'red', Math.PI * 0.85, 'far');
      const pu = L.pos(0, (n - 1) * f), [ux, uz] = this.outward.up;     // planted in the parapet
      banner(pu.x + ux * (R + PARAPET.depth / 2), pu.z + uz * (R + PARAPET.depth / 2), 'blue', Math.PI * 0.15, 'up');
    }

    // Hover ring, hint ring, last-move ring: flat hexagonal outlines.
    const ringGeo = hexRing(HEX_R * 0.93, HEX_R * 0.74);
    this.hoverRing = new THREE.Mesh(ringGeo, this.mat.ring[WOOD]);
    this.hoverRing.visible = false; this.hoverRing.renderOrder = 4; this.hoverRing.layers.set(1);
    this.root.add(this.hoverRing);
    this.hintRing = new THREE.Mesh(ringGeo, this.mat.hint);
    this.hintRing.visible = false; this.hintRing.renderOrder = 4; this.hintRing.layers.set(1);
    this.root.add(this.hintRing);
    this.lastRing = new THREE.Mesh(hexRing(HEX_R * 0.95, HEX_R * 0.86), this.mat.last);
    this.lastRing.visible = false; this.lastRing.renderOrder = 4; this.lastRing.layers.set(1);
    this.root.add(this.lastRing);
    this.ghost = {
      [WOOD]: new THREE.Mesh(this.geo.deck, this.mat.ghost[WOOD]),
      [STONE]: new THREE.Mesh(this.geo.tower, this.mat.ghost[STONE]),
    };
    for (const g of Object.values(this.ghost)) {
      g.visible = false; g.layers.set(1); g.renderOrder = 5; this.root.add(g);
      // Depth first, so only the ghost's front surface is blended (no inner faces showing through).
      // That shape sits on layer 0 like a real piece, so the outline pass sees its surfaces as well as its
      // depth and traces it as it would a built piece: a clean silhouette, nothing in it to shimmer.
      const d = new THREE.Mesh(g.geometry, this.mat.ghostDepth);
      d.renderOrder = 5;
      g.add(d);
    }
  }

  // The camera has turned: hide banners that would stand between it and the board.
  setYaw(yaw) {
    this.yaw = yaw;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);     // towards the camera
    for (const b of this.banners || []) {
      const [ox, oz] = this.outward[b.side];
      b.pole.visible = ox * fx + oz * fz < 0.2;
    }
  }

  buildLabels() {
    for (const s of this.labels) this.root.remove(s);
    this.labels = [];
    const L = this.layout, n = this.n;
    const make = (text, x, z) => {
      const { texture, w, h } = labelTexture(text, { size: 11 });
      const mat = new THREE.SpriteMaterial({ map: texture, depthTest: false, transparent: true });
      const s = new THREE.Sprite(mat);
      s.position.set(x, 0.25, z);
      s.userData.px = [w, h];
      s.layers.set(1);
      s.renderOrder = 6;
      s.visible = false;
      this.root.add(s);
      this.labels.push(s);
    };
    const [ux, uz] = this.outward.up, [nx, nz] = this.outward.near;
    for (let c = 0; c < n; c++) { const p = L.pos(0, c); make(letters(c), p.x + ux * 1.05, p.z + uz * 1.05); }
    for (let r = 0; r < n; r++) { const p = L.pos(r, 0); make(String(r + 1), p.x + nx * 1.15, p.z + nz * 1.15); }
  }

  // Which stone of the atlas each cell's column shows: new for every game, about half of them brown and
  // the rest sand or grey, and never the same stone as a neighbour already chosen.
  pickTiles(n) {
    const { brown, sand, grey } = this.tiles.families, r = rng((Math.random() * 2 ** 31) | 0);
    const out = new Int16Array(n * n);
    for (let i = 0; i < n * n; i++) {
      const row = Math.floor(i / n), col = i % n, x = r();
      const pool = x < 0.48 ? brown : x < 0.74 ? sand : grey;
      const near = [row > 0 ? out[i - n] : -1, row > 0 && col < n - 1 ? out[i - n + 1] : -1, col > 0 ? out[i - 1] : -1];
      let t;
      do t = pool[Math.floor(r() * pool.length)]; while (near.includes(t));
      out[i] = t;
    }
    return out;
  }

  // How close the view is, in art pixels per world unit. Each stone texture shows the finest of its
  // levels whose texels are still no smaller than an art pixel (a little leeway, so the whole-board
  // view keeps its 16-texel look), and the cranes' crews come out once they would be big enough to read.
  // In Sharp, `scale` of the renderer's art pixels make one of Fine's: the textures use the finer pixels,
  // while what shows up close goes by Fine's, so it comes out at the same zoom on every setting.
  setDetail(pxPerUnit, scale = 1) {
    this.closeness = pxPerUnit / scale;
    this.artCloseness = pxPerUnit;
    const pick = texelsPerUnit => { for (let L = 0; L < 2; L++) if (texelsPerUnit * (4 >> L) <= pxPerUnit * 1.1) return L; return 2; };
    this.detail.top.value = pick(16 / (2 * HEX_R * 0.955));     // a column's top: 16 texels across it
    this.detail.side.value = pick(1.6 * 16 * 0.8);             // its sides repeat 1.6 times a unit, seen at a slant
    this.detail.masonry.value = pick(16);                       // walls: 16 texels a unit
  }

  showLabels(on, unitsPerArtPixel) {
    for (const s of this.labels) {
      s.visible = on;
      const [w, h] = s.userData.px;
      s.scale.set(w * unitsPerArtPixel, h * unitsPerArtPixel, 1);
    }
  }

  // ---- hover & markers --------------------------------------------------------------------------

  // Highlight a cell: a ring, a see-through preview of the piece and a little lift. With `ring`, the ring
  // shows even on an occupied cell (the keyboard cursor), and `show` false hides everything.
  setHover(cell, player, show = true, { ring = false } = {}) {
    if (this.hover >= 0 && this.hover !== cell) this.setLift(this.hover, 0);
    this.hover = cell;
    this.hoverPlayer = player;
    const ok = cell >= 0 && show && this.cells[cell] === EMPTY;
    this.hoverRing.visible = ok || (ring && cell >= 0);
    for (const [p, g] of Object.entries(this.ghost)) g.visible = ok && Number(p) === player;
    if (this.hoverRing.visible) this.hoverRing.material = this.mat.ring[player];
    if (ok) this.setLift(cell, 0.055);
    else if (cell >= 0) this.setLift(cell, 0);
  }

  setHint(cell) {
    this.hint = cell;
    this.hintRing.visible = cell >= 0;
    this.hintT = 0;
  }

  setLastMove(cell) {
    this.last = cell;
    this.lastRing.visible = cell >= 0;
  }

  setLift(i, y) { this.liftTarget[i] = y; this.active.add(i); }
  kick(i, v) { this.liftV[i] += v; this.active.add(i); }

  // ---- pieces -----------------------------------------------------------------------------------

  cellPos(i) { const p = this.layout.posOf(i); return [p.x, this.lift[i] || 0, p.z]; }

  // Put the board in a given state at once (loading, reviewing, resetting).
  // Show exactly `cells`, with nothing animating. Pieces and links are rebuilt from scratch, so a
  // placement, removal or swap cut short by this call cannot leave a half-built piece behind.
  sync(cells) {
    this.tweens.clear();
    const N = this.n * this.n;
    for (const c of this.locked) { this.liftTarget[c] = this.lift[c] = this.liftV[c] = 0; this.active.add(c); }
    this.locked.clear();
    for (let i = 0; i < N; i++) {
      this.clearPiece(i);
      if (cells[i]) this.makePiece(i, cells[i], 1);
    }
    this.cells.set(cells);
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const m of [this.I.walk, this.I.wall, this.I.ramp, this.I.stub, this.I.railA, this.I.railB]) {
      for (let k = 0; k < m.count; k++) m.setMatrixAt(k, zero);
      m.instanceMatrix.needsUpdate = true;
    }
    this.links.clear();
    this.slotLink.clear();
    this.railDirty.clear();
    this.refreshLinks(true);
    this.setHover(-1, WOOD, false);
    this.wild.resync();
  }

  // A cell's content is changing: stop whatever was animating it, and hand back an owner for what comes next.
  renew(i) {
    this.tweens.cancel(this.cellTok[i]);
    return (this.cellTok[i] = {});
  }

  clearPiece(i) {
    const st = this.pieceState[i];
    if (!st) return;
    for (const p of st.parts) this.writePart(p, 0);
    this.pieceState[i] = null;
  }

  // Build part records for a piece; `done` = 1 shows it finished, 0 hidden (to be animated).
  makePiece(i, player, done) {
    const parts = [];
    const [x, , z] = this.cellPos(i);
    if (player === WOOD) {
      const cr = Math.cos(WOOD_ROT), sr = Math.sin(WOOD_ROT);
      const local = ([a, y, b]) => [x + a * cr + b * sr, y, z - a * sr + b * cr];
      DECK.post.forEach((o, k) => parts.push({ mesh: this.I.post, slot: i * 4 + k, pos: local(o), rot: WOOD_ROT, kind: 'post' }));
      DECK.beam.forEach((o, k) => parts.push({ mesh: this.I.beam, slot: i * 2 + k, pos: local(o), rot: WOOD_ROT, kind: 'beam' }));
      DECK.plank.forEach((o, k) => parts.push({ mesh: this.I.plank, slot: i * 5 + k, pos: local(o), rot: WOOD_ROT, kind: 'plank', tint: COLORS.wood.plank[(i + k) % 4] }));
    } else {
      parts.push({ mesh: this.I.base, slot: i, pos: [x, TOWER.base, z], rot: 0, kind: 'base' });
      parts.push({ mesh: this.I.mid, slot: i, pos: [x, TOWER.mid, z], rot: 0, kind: 'mid' });
      parts.push({ mesh: this.I.cap, slot: i, pos: [x, TOWER.cap, z], rot: 0, kind: 'cap' });
    }
    for (const p of parts) { p.cell = i; p.drop = 0; p.s = done; p.glow = 0; p.dim = 1; this.writePart(p, done); }
    this.pieceState[i] = { player, parts };
    return parts;
  }

  // Write one part's instance matrix and colour. s: 0 = gone, 1 = in place.
  writePart(p, s, extra = 0) {
    const lift = this.lift[p.cell] || 0;
    _o.position.set(p.pos[0], p.pos[1] + lift + (p.drop || 0) + extra, p.pos[2]);
    _o.rotation.set(0, p.rot, 0);
    const sq = p.squash || 0;
    _o.scale.set(s * (1 + sq * 0.5), s * (1 - sq), s * (1 + sq * 0.5));
    _o.updateMatrix();
    p.mesh.setMatrixAt(p.slot, _o.matrix);
    const base = p.tint != null ? _col.setHex(p.tint) : _col.setRGB(1, 1, 1);
    const glow = p.glow || 0, team = this.pieceState[p.cell]?.player;
    if (glow > 0) { const [mix, lift] = this.glow[team] || this.glow[WOOD]; base.lerp(_col2.setHex(team === STONE ? COLORS.stone.glow : COLORS.wood.glow), glow * mix).multiplyScalar(1 + glow * lift); }
    base.multiplyScalar(p.dim ?? 1);
    p.mesh.setColorAt(p.slot, base);
    p.mesh.instanceMatrix.needsUpdate = true;
    if (p.mesh.instanceColor) p.mesh.instanceColor.needsUpdate = true;
  }

  // Animated placement. Returns the time (s) until it has settled.
  place(i, player, { fast = false } = {}) {
    const tok = this.renew(i);
    this.clearPiece(i);
    this.cells[i] = player;
    this.wild.disturb(i);
    if (this.hover === i) this.setHover(i, player, false);
    const parts = this.makePiece(i, player, 0);
    const T = { add: (delay, dur, fn, done) => this.tweens.add(delay, dur, fn, done, tok) };
    const speed = fast ? 0.55 : 1;
    const [x, , z] = this.cellPos(i);
    if (player === WOOD) {
      const posts = parts.filter(p => p.kind === 'post'), beams = parts.filter(p => p.kind === 'beam'), planks = parts.filter(p => p.kind === 'plank');
      posts.forEach((p, k) => T.add((k * 0.02) * speed, 0.12 * speed, t => { p.s = easeOut(t); this.writePart(p, p.s, -0.1 * (1 - t)); }));
      beams.forEach((p, k) => T.add((0.08 + k * 0.03) * speed, 0.16 * speed, t => { p.s = 1; p.drop = (1 - bounce(t)) * 0.45; this.writePart(p, 1); }));
      planks.forEach((p, k) => {
        T.add((0.16 + k * 0.065) * speed, 0.17 * speed, (t, first) => {
          if (first) p.s = 1;
          p.drop = (1 - bounce(t)) * 0.7;
          this.writePart(p, 1);
        }, () => {
          this.sound('plank', { index: k, x, z });
          this.kick(i, -0.22);
          if (k === 0 || k === 4) this.dust(x, z, 5, 0x9a7a5a);
        });
      });
      T.add(0.55 * speed, 0, () => this.refreshLinks(false, i));
      this.sparkle(x, z, WOOD, 0.5 * speed);
      return 0.8 * speed;
    } else {
      const [base, mid, cap] = parts;
      const drop = (p, delay, dur, h, sfx, kick) => T.add(delay * speed, dur * speed, (t, first) => {
        if (first) p.s = 1;
        const e = t < 0.75 ? easeIn(t / 0.75) : 1 - Math.sin(((t - 0.75) / 0.25) * Math.PI) * 0.08;
        p.drop = (1 - e) * h;
        this.writePart(p, 1);
      }, () => { this.sound(sfx, { x, z }); this.kick(i, kick); });
      drop(base, 0, 0.2, 0.9, 'stone-heavy', -0.6);
      drop(mid, 0.15, 0.17, 0.8, 'stone', -0.3);
      drop(cap, 0.28, 0.15, 0.7, 'stone-light', -0.2);
      T.add(0.2 * speed, 0, () => { this.dust(x, z, 14, 0x9a958c, true); this.shake = Math.max(this.shake || 0, 0.12); });
      T.add(0.5 * speed, 0, () => this.refreshLinks(false, i));
      this.sparkle(x, z, STONE, 0.45 * speed);
      return 0.8 * speed;
    }
  }

  // Animated removal (undo).
  // Parts still on their way in (a piece taken back while it is being built) lift off from where they are.
  remove(i, { fast = false, silent = false } = {}) {
    const tok = this.renew(i);
    const st = this.pieceState[i];
    this.cells[i] = EMPTY;
    this.wild.vacate(i);
    this.refreshLinks(false);
    if (!st) return 0;
    const speed = fast ? 0.6 : 1;
    st.parts.forEach((p, k) => {
      const s0 = p.s ?? 1, d0 = p.drop || 0;
      p.squash = 0;
      this.tweens.add(k * 0.025 * speed, 0.22 * speed, t => { p.drop = d0 + easeIn(t) * 0.6; this.writePart(p, s0 * (1 - easeIn(t))); }, null, tok);
    });
    this.tweens.add(0.36 * speed, 0, () => { if (this.cells[i] === EMPTY && this.pieceState[i] === st) this.clearPiece(i); }, null, tok);
    if (!silent) this.sound('lift');
    return 0.4 * speed;
  }

  // The Mason claims the opening: the deck comes apart and a tower rises at the mirrored cell.
  swap(from, to) {
    const tok = this.renew(from);
    const st = this.pieceState[from];
    this.cells[from] = EMPTY;
    this.wild.vacate(from);
    this.refreshLinks(false);
    if (st) {
      const [x, , z] = this.cellPos(from);
      st.parts.forEach((p, k) => {
        const s0 = p.s ?? 1, d0 = p.drop || 0;
        this.tweens.add(k * 0.03, 0.35, t => { p.drop = d0 + easeOut(t) * 0.9; this.writePart(p, s0 * (1 - t)); }, null, tok);
      });
      this.tweens.add(0.45, 0, () => { if (this.pieceState[from] === st) this.clearPiece(from); }, null, tok);
      this.fx.burst(16, x, 0.3, z, () => ({ dx: (Math.random() - 0.5) * 0.4, dz: (Math.random() - 0.5) * 0.4, vx: (Math.random() - 0.5) * 0.8, vy: 1 + Math.random(), vz: (Math.random() - 0.5) * 0.8, color: Math.random() < 0.5 ? 0xc46636 : 0xffd9a0, size: 2, life: 0.8, gravity: 2.5 }));
    }
    this.sound('swap');
    this.tweens.add(0.4, 0, () => this.place(to, STONE), null, this.renew(to));
    return 1.2;
  }

  // Connectors between neighbouring pieces of one player, and from edge pieces to their edges.
  // `animate` grows new ones out of `from` (the cell just placed).
  refreshLinks(instant, from = -1) {
    const n = this.n, N = n * n, cells = this.cells, L = this.layout;
    this.an = analyse(cells, n);
    const want = new Map();
    for (let i = 0; i < N; i++) {
      const p = cells[i];
      if (!p) continue;
      const r = Math.floor(i / n), c = i % n;
      FWD.forEach((k, f) => {
        const rr = r + DIRS[k][0], cc = c + DIRS[k][1];
        if (rr < 0 || cc < 0 || rr >= n || cc >= n) return;
        const j = rr * n + cc;
        if (cells[j] === p) want.set(`${i}:${f}`, { a: i, b: j, p, slot: i * 3 + f, mesh: p === WOOD ? this.I.walk : this.I.wall, len: 1 });
      });
      // edge links
      const edges = [];
      if (p === WOOD && c === 0) edges.push(['near', 0]);
      if (p === WOOD && c === n - 1) edges.push(['far', 1]);
      if (p === STONE && r === 0) edges.push(['up', 0]);
      if (p === STONE && r === n - 1) edges.push(['down', 1]);
      for (const [side, s] of edges) want.set(`${i}:e${s}`, { a: i, edge: side, p, slot: i * 2 + s, mesh: p === WOOD ? this.I.ramp : this.I.stub, len: p === WOOD ? 0.86 : 0.72 });
    }
    // remove stale
    for (const [key, l] of this.links) {
      if (want.has(key)) continue;
      this.links.delete(key);
      this.railDirty.delete(l);
      this.tweens.cancel(l);                       // it may still be growing
      const s0 = Math.max(0, l.s ?? 1);
      if (instant || s0 <= 0) this.writeLink(l, 0);
      else this.tweens.add(0, 0.18, t => this.writeLink(l, s0 * (1 - t)), null, l);
    }
    // add new
    for (const [key, l] of want) {
      if (this.links.has(key)) continue;
      this.links.set(key, l);
      const slotKey = `${l.mesh.id}:${l.slot}`, dying = this.slotLink.get(slotKey);
      if (dying) this.tweens.cancel(dying);        // still shrinking out of this slot: it stops here
      this.slotLink.set(slotKey, l);
      const [ax, , az] = this.cellPos(l.a);
      if (l.edge) { const [ox, oz] = this.outward[l.edge]; l.dir = [ox, oz]; }
      else { const d = L.dir(l.a, l.b); l.dir = [d.x, d.z]; }
      l.origin = [ax, az];
      // grow from the newly placed cell
      if (!l.edge && l.b === from) { const d = L.dir(l.b, l.a); l.dir = [d.x, d.z]; const [bx, , bz] = this.cellPos(l.b); l.origin = [bx, bz]; }
      if (l.p === WOOD) { l.railSlot = l.edge ? N * 3 + l.slot : l.slot; l.ra = l.rb = instant ? 1 : 0; l.ta = l.tb = 1; }
      if (instant) this.writeLink(l, 1);
      else {
        this.writeLink(l, 0);
        this.tweens.add(0.02, l.p === WOOD ? 0.22 : 0.26, t => this.writeLink(l, l.p === WOOD ? backOut(t) : easeOut(t)),
          () => { const [mx, mz] = [l.origin[0] + l.dir[0] * 0.5 * l.len, l.origin[1] + l.dir[1] * 0.5 * l.len]; this.dust(mx, mz, l.p === WOOD ? 3 : 7, l.p === WOOD ? 0x9a7a5a : 0x9a958c); }, l);
        this.sound(l.p === WOOD ? 'creak' : 'grind', { delay: 0.02 });
      }
    }
    // Walkway rails stand only where the walkway runs along the outside of a group: inside a fused
    // platform (a third piece touching both ends on that side) the rail drops away.
    for (const l of this.links.values()) {
      if (l.p !== WOOD) continue;
      let ta = 1, tb = 1;
      if (!l.edge) {
        const nx = -l.dir[1], nz = l.dir[0];            // the rail A side (the walkway's local +z)
        for (let k = 0; k < 6; k++) {
          const c = this.ring[l.a * 6 + k];
          if (c < 0 || cells[c] !== WOOD || c === l.b) continue;
          const ring = this.ring;
          let shared = false;
          for (let q = 0; q < 6; q++) if (ring[l.b * 6 + q] === c) shared = true;
          if (!shared) continue;
          const pc = L.posOf(c);
          if ((pc.x - l.origin[0]) * nx + (pc.z - l.origin[1]) * nz > 0) ta = 0; else tb = 0;
        }
      }
      l.ta = ta; l.tb = tb;
      if (instant) { l.ra = ta; l.rb = tb; this.writeLink(l, l.s ?? 1); }
      else if (l.ra !== ta || l.rb !== tb) this.railDirty.add(l);
    }
    this.st.refresh(this.an, instant, from);
  }

  writeLink(l, s) {
    const rot = Math.atan2(-l.dir[1], l.dir[0]);
    if (l.p === WOOD) {
      _o.position.set(l.origin[0], 0, l.origin[1]);
      _o.scale.set(Math.max(0, s) * l.len, s > 0 ? 1 : 0, s > 0 ? 1 : 0);
    } else {
      _o.position.set(l.origin[0], 0, l.origin[1]);
      _o.scale.set(s > 0 ? l.len : 0, Math.max(0, s), s > 0 ? 1 : 0);
    }
    _o.rotation.set(0, rot, 0);
    _o.updateMatrix();
    l.mesh.setMatrixAt(l.slot, _o.matrix);
    const g = Math.max(this.lit[l.a] || 0, l.b != null ? this.lit[l.b] || 0 : 0);
    _col.setRGB(1, 1, 1);
    if (g > 0) { const [mix, lift] = this.glow[l.p] || this.glow[WOOD]; _col.lerp(_col2.setHex(l.p === STONE ? COLORS.stone.glow : COLORS.wood.glow), g * mix).multiplyScalar(1 + g * lift); }
    const dimmed = this.winner && l.p !== this.winner ? this.dim : 1;
    _col.multiplyScalar(dimmed);
    l.mesh.setColorAt(l.slot, _col);
    l.mesh.instanceMatrix.needsUpdate = true;
    l.mesh.instanceColor.needsUpdate = true;
    l.s = s;
    if (l.p === WOOD && l.railSlot != null) {
      // both rails ride on the walkway's middle; B is A turned round
      const len = Math.max(0, s) * l.len;
      const mx = l.origin[0] + l.dir[0] * 0.5 * len, mz = l.origin[1] + l.dir[1] * 0.5 * len;
      for (const [mesh, r, turn] of [[this.I.railA, l.ra, 0], [this.I.railB, l.rb, Math.PI]]) {
        if (s <= 0 || r <= 0.001) mesh.setMatrixAt(l.railSlot, _zeroM);
        else {
          _o.position.set(mx, 0, mz);
          _o.rotation.set(0, rot + turn, 0);
          _o.scale.set(len, r, 1);
          _o.updateMatrix();
          mesh.setMatrixAt(l.railSlot, _o.matrix);
        }
        mesh.setColorAt(l.railSlot, _col);
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor.needsUpdate = true;
      }
    }
  }

  // ---- effects ----------------------------------------------------------------------------------

  dust(x, z, count, color, ring = false) {
    for (let k = 0; k < count; k++) {
      const a = Math.random() * Math.PI * 2, sp = ring ? 0.9 + Math.random() * 0.6 : 0.3 + Math.random() * 0.5;
      this.fx.emit(x + Math.cos(a) * 0.25, 0.05 + Math.random() * 0.05, z + Math.sin(a) * 0.25, {
        vx: Math.cos(a) * sp, vy: 0.3 + Math.random() * 0.5, vz: Math.sin(a) * sp, color, size: 2 + (Math.random() < 0.3 ? 1 : 0),
        life: 0.55 + Math.random() * 0.4, gravity: 0.8, drag: 3, alpha: 0.85, shrink: 1,
      });
    }
  }

  sparkle(x, z, player, delay) {
    this.tweens.add(delay, 0, () => {
      const cols = player === WOOD ? [0xffd9a0, 0xffb070, 0xfff4d8] : [0xcfe6ff, 0x9fd0ff, 0xffffff];
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        this.fx.emit(x + Math.cos(a) * 0.32, 0.32, z + Math.sin(a) * 0.32, { vx: Math.cos(a) * 0.4, vy: 0.9 + Math.random() * 0.5, vz: Math.sin(a) * 0.4, color: cols[k % 3], size: 1, life: 0.6, gravity: 1.2, flicker: 0.3 });
      }
    });
  }

  // Victory, in steps the caller paces: victoryBegin() dims the loser, lightCell() lights one piece of the
  // winning chain (call it as the winner reaches each), edgeGlow() celebrates a goal edge.
  victoryBegin(winner, path = null) {
    this.winner = winner;
    this.wild.scatter();
    if (path) this.st.victoryBegin(path, winner);
    this.tweens.add(0, 0.8, t => {
      this.dim = 1 - 0.28 * t;
      for (let i = 0; i < this.n * this.n; i++) {
        const st = this.pieceState[i];
        if (!st || st.player === winner) continue;
        for (const p of st.parts) { p.dim = this.dim; this.writePart(p, 1); }
      }
      for (const l of this.links.values()) if (l.p !== winner) this.writeLink(l, l.s ?? 1);
      this.st.redrawAll();
    });
  }

  lightCell(cell, { burst = true } = {}) {
    const winner = this.winner;
    const [x, , z] = this.cellPos(cell);
    if (burst) {
      const cols = winner === WOOD ? [0xffe2a8, 0xffb060, 0xffffff] : [0xd6ecff, 0x8cc4ff, 0xffffff];
      for (let q = 0; q < 10; q++) this.fx.emit(x + (Math.random() - 0.5) * 0.5, 0.4, z + (Math.random() - 0.5) * 0.5, { vx: (Math.random() - 0.5) * 0.6, vy: 1.2 + Math.random() * 1.2, vz: (Math.random() - 0.5) * 0.6, color: cols[q % 3], size: 1 + (q % 3 === 0 ? 1 : 0), life: 0.9 + Math.random() * 0.5, gravity: 1.4, flicker: 0.3 });
      this.kick(cell, 0.9);
    }
    this.tweens.add(0, 0.5, t => {
      this.lit[cell] = Math.max(this.lit[cell], t < 0.3 ? t / 0.3 * 1.3 : 1.3 - (t - 0.3) / 0.7 * 0.75);
      const st = this.pieceState[cell];
      if (st) for (const p of st.parts) { p.glow = this.lit[cell]; this.writePart(p, 1); }
      for (const l of this.links.values()) if (l.a === cell || l.b === cell) this.writeLink(l, l.s ?? 1);
    });
  }

  // The victory wave reaches a piece of the winning path: it flashes, drops into place with a little
  // bounce and settles a touch lower, locked in, while its rims gild and its lantern blazes. With
  // `instant` it is simply shown locked (returning to a finished game).
  waveCell(cell, { instant = false } = {}) {
    this.locked.add(cell);
    if (instant) {
      this.liftTarget[cell] = this.lift[cell] = LOCK; this.liftV[cell] = 0; this.active.add(cell);
      this.lightCell(cell, { burst: false });
      this.st.victoryCell(cell, true);
      return;
    }
    this.setLift(cell, LOCK);
    this.kick(cell, -0.8);
    const st = this.pieceState[cell];
    if (st) this.tweens.add(0, 0.42, t => {
      const sq = 0.18 * Math.sin(Math.PI * Math.min(1, t * 1.5)) * (1 - t);
      for (const p of st.parts) { p.squash = sq; this.writePart(p, p.s ?? 1); }
    }, () => { for (const p of st.parts) { p.squash = 0; this.writePart(p, p.s ?? 1); } });
    this.lightCell(cell, { burst: false });
    const [x, , z] = this.cellPos(cell), winner = this.winner;
    const cols = winner === WOOD ? [0xffe2a8, 0xffb060, 0xfff6e0] : [0xd6ecff, 0x8cc4ff, 0xffffff];
    for (let q = 0; q < 6; q++) {
      const a = (q / 6) * Math.PI * 2 + Math.random() * 0.5;
      this.fx.emit(x + Math.cos(a) * 0.3, 0.35, z + Math.sin(a) * 0.3, { vx: Math.cos(a) * 0.25, vy: 1.1 + Math.random() * 0.8, vz: Math.sin(a) * 0.25, color: cols[q % 3], size: 1 + (q % 3 === 0 ? 1 : 0), life: 0.8 + Math.random() * 0.4, gravity: 1.2, flicker: 0.3 });
    }
    this.st.victoryCell(cell);
  }

  // Sparks rising all along a goal edge.
  edgeGlow(side, winner) {
    const line = this.edgeLine(side);
    const cols = winner === WOOD ? [0xffd08a, 0xff9a5a, 0xfff0d0] : [0xbfe0ff, 0x8cc4ff, 0xffffff];
    for (let k = 0; k < 26; k++) {
      const [x, z] = line(Math.random());
      this.fx.emit(x, 0.3 + Math.random() * 0.2, z, { vx: (Math.random() - 0.5) * 0.3, vy: 0.8 + Math.random() * 1.0, vz: (Math.random() - 0.5) * 0.3, color: cols[k % 3], size: 1 + (k % 4 === 0 ? 1 : 0), life: 1.1 + Math.random() * 0.7, gravity: 0.6, flicker: 0.35 });
    }
  }

  // The whole run on a timer (used when nobody walks it). Returns its length in seconds.
  victory(path, winner, { step, done, per } = {}) {
    this.victoryBegin(winner);
    per = per ?? Math.max(0.11, Math.min(0.24, 2.6 / path.length));
    path.forEach((cell, k) => this.tweens.add(0.5 + k * per, 0, () => { step && step(k, cell); this.lightCell(cell); }));
    const total = 0.5 + path.length * per + 0.3;
    this.tweens.add(total, 0, () => done && done());
    return total;
  }

  clearVictory() {
    this.winner = 0; this.dim = 1;
    this.lit.fill(0);
    for (const c of this.locked) this.setLift(c, 0);
    this.locked.clear();
    for (let i = 0; i < this.n * this.n; i++) {
      const st = this.pieceState[i];
      if (st) for (const p of st.parts) { p.glow = 0; p.dim = 1; this.writePart(p, 1); }
    }
    for (const l of this.links.values()) this.writeLink(l, 1);
    this.st.clearVictory();
    this.st.redrawAll();
  }

  // ---- per frame --------------------------------------------------------------------------------

  update(dt, time) {
    this.tweens.update(dt);
    // column springs (hover lift, impact dips)
    if (this.active.size) {
      const cols = this.columns;
      for (const i of [...this.active]) {
        const k = 260, d = 18;
        const a = (this.liftTarget[i] - this.lift[i]) * k - this.liftV[i] * d;
        this.liftV[i] += a * dt;
        this.lift[i] += this.liftV[i] * dt;
        if (Math.abs(this.liftTarget[i] - this.lift[i]) < 0.0005 && Math.abs(this.liftV[i]) < 0.005) {
          this.lift[i] = this.liftTarget[i]; this.liftV[i] = 0; this.active.delete(i);
        }
        const p = this.layout.posOf(i);
        _o.position.set(p.x, this.lift[i], p.z); _o.rotation.set(0, this.colRot[i], 0); _o.scale.set(1, 1, 1); _o.updateMatrix();
        cols.setMatrixAt(i, _o.matrix);
        const st = this.pieceState[i];
        if (st) for (const q of st.parts) this.writePart(q, q.s ?? 1);
        this.st.dirty.add(i);             // rims and lanterns ride on the column
      }
      cols.instanceMatrix.needsUpdate = true;
    }
    // walkway rails easing in or out
    if (this.railDirty.size) {
      const step = (a, b, r) => (a < b ? Math.min(b, a + dt * r) : Math.max(b, a - dt * r));
      for (const l of [...this.railDirty]) {
        l.ra = step(l.ra, l.ta, l.ta > l.ra ? 4.5 : 7);
        l.rb = step(l.rb, l.tb, l.tb > l.rb ? 4.5 : 7);
        this.writeLink(l, l.s ?? 1);
        if (l.ra === l.ta && l.rb === l.tb) this.railDirty.delete(l);
      }
    }
    const lampScale = 0.45 + 0.55 * clamp(this.world.tod.lamp / 1.5, 0, 1.5);
    this.st.update(dt, time, lampScale);
    this.wild.update(dt, time);
    // hover ring + ghost follow the lifted column
    if (this.hoverRing.visible && this.hover >= 0) {
      const [x, y, z] = this.cellPos(this.hover);
      this.hoverRing.position.set(x, y + 0.012, z);
      // a slow breath in the ring; the ghost itself holds still (a bob of less than a pixel only shimmers)
      this.hoverRing.material.opacity = 0.84 + 0.14 * Math.sin(time * 3.2);
      this.ghost[this.hoverPlayer].position.set(x, y + 0.02, z);
    }
    if (this.hintRing.visible && this.hint >= 0) {
      const [x, y, z] = this.cellPos(this.hint);
      this.hintRing.position.set(x, y + 0.014, z);
      this.hintRing.scale.setScalar(1 + 0.08 * Math.sin(time * 5));
      this.mat.hint.opacity = 0.6 + 0.4 * Math.abs(Math.sin(time * 3));
    }
    if (this.lastRing.visible && this.last >= 0) {
      const [x, y, z] = this.cellPos(this.last);
      this.lastRing.position.set(x, y + (this.cells[this.last] ? 0.062 : 0.01), z);   // above the rim
    }
  }

  // A lantern catching: a few sparks where it hangs.
  sparkLamp(i, player) {
    const g = this.st.glassAt(i, player);
    const cols = player === WOOD ? [0xffe2a8, 0xffb060, 0xfff6e0] : [0xe6f4ff, 0xa8d8ff, 0xffffff];
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + Math.random();
      this.fx.emit(g.x, g.y + 0.02, g.z, { vx: Math.cos(a) * 0.35, vy: 0.5 + Math.random() * 0.5, vz: Math.sin(a) * 0.35, color: cols[k % 3], size: 1, life: 0.45 + Math.random() * 0.25, gravity: 1.4, flicker: 0.3 });
    }
  }
}

const _o = new THREE.Object3D(), _col = new THREE.Color(), _col2 = new THREE.Color(), _zeroM = new THREE.Matrix4().makeScale(0, 0, 0);
const LOCK = -0.035;                    // how far a piece of the winning path settles when it locks in
// The Mason's end walls: the ledge's height, the parapet's top (below its coping) and its thickness.
const PARAPET = { ledge: -0.05, top: 0.26, depth: 0.28 };

// A box, optionally moved, whose texture coordinates are in world units on every face, so a repeating
// texture keeps one scale all round and lines up across boxes that share a frame.
function worldBox(w, h, d, [cx, cy, cz] = [0, 0, 0]) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(cx, cy, cz);
  const p = g.attributes.position, nrm = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (Math.abs(nrm.getX(i)) > 0.5) uv.setXY(i, z, y);
    else if (Math.abs(nrm.getY(i)) > 0.5) uv.setXY(i, x, z);
    else uv.setXY(i, x, y);
  }
  return g;
}

function hexRing(R1, R2) {
  const pos = [];
  for (let k = 0; k < 6; k++) {
    const a1 = (k * Math.PI) / 3, a2 = ((k + 1) * Math.PI) / 3;
    const o1 = [Math.cos(a1) * R1, Math.sin(a1) * R1], o2 = [Math.cos(a2) * R1, Math.sin(a2) * R1];
    const i1 = [Math.cos(a1) * R2, Math.sin(a1) * R2], i2 = [Math.cos(a2) * R2, Math.sin(a2) * R2];
    pos.push(o1[0], 0, o1[1], i2[0], 0, i2[1], o2[0], 0, o2[1]);
    pos.push(o1[0], 0, o1[1], i1[0], 0, i1[1], i2[0], 0, i2[1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

// A see-through preview: flat colour, blended over the board. With `depthOnly`, the depth-only twin drawn
// first: the same vertex code, so both land on exactly the same depths, nudged back a hair so the colour
// pass always wins on the front surface (otherwise the two fight and the preview speckles).
function ghostMaterial(color, depthOnly = false) {
  return new THREE.ShaderMaterial({
    transparent: !depthOnly,
    depthWrite: depthOnly,
    colorWrite: !depthOnly,
    polygonOffset: depthOnly, polygonOffsetFactor: 1, polygonOffsetUnits: 2,
    uniforms: { color: { value: new THREE.Color(color) } },
    vertexShader: /* glsl */`
      attribute vec3 color;
      varying vec3 vCol;
      void main() { vCol = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */`
      uniform vec3 color;
      varying vec3 vCol;
      void main() {
        gl_FragColor = vec4(mix(vCol, color, 0.55) * 1.15, 0.55);
      }
    `,
  });
}
