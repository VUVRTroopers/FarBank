// The playing surface: basalt columns, the four goal edges, hover feedback, and the two kinds of
// piece — the Woodsman's six-sided timber decks on stilts (joined by gangways, see timber.js) and the
// Mason's stone towers (joined by walls) — with the animations that put them up and take them down.

import THREE from './three.js';
import { Layout, SQ3, HEX_R, hexPrism, part, merge, box, cyl, cone, dodeca, lerp, clamp } from './geo.js';
import { tileAtlas, tileMaterial, basaltSideTexture, masonryTexture, labelTexture, detailMaterial, rng } from './textures.js';
import { WOOD, STONE, EMPTY, DIRS, letters, geometry } from './hex.js';
import { WATER_Y, KERB } from './world.js';
import * as P from './props.js';
import { analyse } from './analysis.js';
import { Structures } from './structures.js';
import { Wildlife } from './wildlife.js';
import { safely, stumbled, ForShow } from './safely.js';
import * as Tm from './timber.js';
import { assemblyPace } from './tunes.js';
import { inRuns } from './raise.js';
import { Trail } from './trail.js';

const FWD = [0, 1, 5];                  // DIRS indices that own a connector (the other three are opposites)
const K = Tm.K;                         // overall piece scale

export const COLORS = {
  wood: { plank: Tm.TIMBER.plank, frame: Tm.TIMBER.frame, glow: 0xffc070, ui: '#c8432b' },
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
  const g = {
    base: part(cyl(0.34, 0.36, 0.2, 6), { color: COLORS.stone.base, rot: [0, Math.PI / 6, 0] }),
    mid: part(cyl(0.29, 0.31, 0.17, 6), { color: COLORS.stone.mid }),
    cap: merge([
      part(cyl(0.35, 0.35, 0.06, 6), { color: COLORS.stone.rim, rot: [0, Math.PI / 6, 0], at: [0, 0.03, 0] }),
      part(cone(0.33, 0.13, 6), { color: COLORS.stone.cap, rot: [0, Math.PI / 6, 0], at: [0, 0.125, 0] }),
      part(dodeca(0.04), { color: 0xe0bc5e, at: [0, 0.205, 0] }),
    ]),
  };
  // the Woodsman's six-sided deck: boards, a frame under their edges, stilts at the corners (timber.js)
  g.deckParts = Tm.deckParts();
  // a gangway for each of the three directions a link is owned in, fixed to the world's plank grid
  g.gangway = FWD.map(k => Tm.gangway(Tm.NEIGHBOUR[k]));
  g.gangplank = Tm.gangplank();
  // stone wall from x=0 to x=1, with two merlons
  g.wall = merge([
    part(box(1, 0.3, 0.22), { color: COLORS.stone.base, at: [0.5, 0.15, 0] }),
    part(box(1, 0.06, 0.27), { color: COLORS.stone.mid, at: [0.5, 0.33, 0] }),
    part(box(0.11, 0.08, 0.25), { color: COLORS.stone.mid, at: [0.4, 0.4, 0] }),
    part(box(0.11, 0.08, 0.25), { color: COLORS.stone.mid, at: [0.6, 0.4, 0] }),
  ]);
  for (const name of ['base', 'mid', 'cap']) g[name].scale(K, K, K);
  g.wall.scale(1, K, K);
  // whole pieces, for ghosts
  g.deck = Tm.deckGhost();
  g.tower = merge([
    part(cyl(0.34, 0.36, 0.2, 6), { color: COLORS.stone.base, rot: [0, Math.PI / 6, 0], at: [0, TOWER0.base, 0] }),
    part(cyl(0.29, 0.31, 0.17, 6), { color: COLORS.stone.mid, at: [0, TOWER0.mid, 0] }),
    part(cyl(0.35, 0.35, 0.06, 6), { color: COLORS.stone.rim, rot: [0, Math.PI / 6, 0], at: [0, TOWER0.cap + 0.03, 0] }),
    part(cone(0.33, 0.13, 6), { color: COLORS.stone.cap, rot: [0, Math.PI / 6, 0], at: [0, TOWER0.cap + 0.125, 0] }),
  ]);
  g.tower.scale(K, K, K);
  return g;
}

const TOWER0 = { base: 0.1, mid: 0.285, cap: 0.37 };
const TOWER = Object.fromEntries(Object.entries(TOWER0).map(([k, v]) => [k, v * K]));
// Where a figure stands on top of a piece.
export const STAND = { wood: Tm.DECK_TOP, stone: (0.37 + 0.17) * K };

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
      try {
        tw.fn(t, !tw.started);
        tw.started = true;
        if (tw.dead) continue;            // its own step cancelled it
        if (t >= 1) { tw.dead = true; if (tw.done) tw.done(); } else keep.push(tw);
      } catch (err) { tw.dead = true; stumbled('A step of an animation', err); }   // one that trips is dropped: the rest go on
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
      piece: world.lit(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })),
      top: world.lit(tileMaterial(this.tiles.texture, this.detail.top)),
      side: detailMaterial(new THREE.MeshLambertMaterial({ map: basaltSideTexture(5) }), this.detail.side, 'side'),
      masonry: detailMaterial(new THREE.MeshLambertMaterial({ map: masonryTexture(9) }), this.detail.masonry, 'masonry'),
      redLog: world.lit(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })),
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
    this.deckTop = Tm.DECK_TOP;           // top of a deck's planks
    this.towerTop = (0.37 + 0.205) * K;   // a tower's finial
    this.st = new Structures(this);
    // the pieces' measurements, for the wildlife that perches and grows on them
    this.shape = {
      K, deckTop: this.deckTop,
      deckA: Tm.DECK_A,                   // a deck's apothem: its six sides face the six neighbours
      stilt: Tm.STILT, frame: Tm.FRAME,   // the stilts at its corners and the frame round its boards
      walkTop: Tm.LINK_TOP,               // a gangway's boards
      wallTop: 0.36 * K,                  // a wall's coping, between its two merlons
      ledge: (TOWER0.base + 0.1) * K,     // where a tower's middle tier steps in from its base
      roofBase: (TOWER0.cap + 0.06) * K, roofR: 0.33 * K, roofH: 0.13 * K,   // the six-sided cone of a roof
    };
    this.wild = new Wildlife(this);
    this.wildLife = new ForShow('The life on the board', () => this.wild.tidy());
    this.trailGuard = new ForShow('A ladder drawn out', () => this.trail.show(null));
  }

  // ---- building ---------------------------------------------------------------------------------

  build(n) {
    for (const o of [...this.root.children]) this.root.remove(o);
    this.trail?.dispose();
    for (const m of [this.columns, this.heat, ...(this.borders || []).flatMap(b => b.whole), ...Object.values(this.borderGlow || {}).map(g => g.mesh)]) if (m) m.geometry.dispose();
    this.heat = null; this.heatSpots = null;      // made to the board's size when the coach first asks for it
    this.borderGlow = null;
    this.tweens.clear();
    this.n = n;
    const L = this.layout = new Layout(n);
    const N = n * n;
    this.cells = new Int8Array(N);
    this.lift = new Float32Array(N); this.liftV = new Float32Array(N); this.liftTarget = new Float32Array(N);
    this.active = new Set();
    this.lit = new Float32Array(N);     // victory glow per cell
    this.chain = null; this.flare = 0;  // a chain lit up to be shown, and the marks flaring
    this.locked = new Set();            // cells of the winning path, settled into place
    this.cellTok = new Array(N).fill(null);   // owner of each cell's running build or removal
    this.slotLink = new Map();          // instance slot → the link drawing it (a dying link may share it)
    this.dim = 1;

    // Columns: one per cell, then a skirt of lower columns stepping down to the water.
    const skirt = [];   // (no stepped columns: the river ends drop sheer to the water)
    const r0 = rng(n * 31);
    const colGeo = hexPrism(HEX_R * 0.955, 7, 1.6);
    const cols = this.columns = new THREE.InstancedMesh(colGeo, [this.mat.top, this.mat.side], N + skirt.length);
    cols.frustumCulled = false;         // (they may be anywhere while the board goes up)
    this.air = null;                    // each column's height, width and length while it falls into place, see fly()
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
    const D = this.geo.deckParts;
    this.I = {
      stilt: inst(D.stilt, N * 6), frame: inst(D.frame.geo, N),
      boards: D.boards.map(b => inst(b.geo, N)),              // one mesh per board of a deck, slot = cell
      base: inst(this.geo.base, N), mid: inst(this.geo.mid, N), cap: inst(this.geo.cap, N),
      gangway: this.geo.gangway.map(g => inst(g, N)),        // one mesh per owned direction, slot = cell
      wall: inst(this.geo.wall, N * 3),
      ramp: inst(this.geo.gangplank, N * 2), stub: inst(this.geo.wall, N * 2),
    };
    this.pieceState = new Array(N).fill(null);   // per cell: animated part states
    this.links = new Map();                       // "i:k" → {mesh, slot, from, to, s}
    this.ring = geometry(n).ring;
    this.an = null;

    this.buildEdges();
    this.buildMarkers();
    this.buildLabels();
    this.st.build(n);
    this.wildLife.fresh();
    this.showOff('build', n);
  }

  buildEdges() {
    const L = this.layout, n = this.n;
    const add = (geo, mat, cast = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; this.root.add(m); return m; };
    const outward = { near: [-0.5, SQ3 / 2], far: [0.5, -SQ3 / 2], up: [-0.5, -SQ3 / 2], down: [0.5, SQ3 / 2] };
    this.outward = outward;
    this.edgeMeshes = {};
    this.borders = [];                  // how each border comes apart into lengths, for when it goes up (raise.js)
    const R = HEX_R;
    // At its two sharp corners (left and right) the borders run on past the cells to end inside a pier; at
    // the two wide ones they already reach it (see buildPiers).
    const sharp = { near: [-SQ3 / 2, -0.5], far: [SQ3 / 2, 0.5], up: [-SQ3 / 2, 0.5], down: [SQ3 / 2, -0.5] };
    // Woodsman's banks: a plank landing, a step below the cells, runs from under the edge cells out to the
    // bank and fills the notches between them; a kerb of red-stained squared timbers holds the bank back
    // along its outer side, strapped with iron and cleated to the landing. The timber twin of the Mason's
    // paved ledge and parapet: the landing is built onto the board, not laid beside it.
    for (const side of ['near', 'far']) {
      const c = side === 'near' ? 0 : n - 1;
      const mid = L.pos((n - 1) / 2, c);
      const K = KERB, more = 0.54, len = n + 0.12 + more, r = rng(c * 7 + n * 3 + 1);
      const past = x => -x + more / 2 - (n - 1) / 2;       // how far beyond the sharp corner's cell a spot along it lies
      const parts = [];
      // landing: planks laid outward from under the cells to under the kerb, in a darker, weathered stain
      // than the Woodsman's decks, each a hair higher or lower so the outlines pick out every board
      const pw = len / Math.round(len / 0.125);
      for (let x = -len / 2; x < len / 2 - 1e-6; x += pw) {
        const k = Math.floor(r() * 4), grey = r() < 0.18;
        const col = grey ? 0x6b5444 : LANDING[k];
        const dy = (r() - 0.5) * 0.008, inner = Math.max(K.landIn - r() * 0.03, past(x) / SQ3);   // mitred where it meets the paving
        parts.push(part(box(pw - 0.012, K.plankH, K.kerbIn - inner), { color: col, at: [x + pw / 2, K.landTop - K.plankH / 2 + dy, (inner + K.kerbIn) / 2] }));
      }
      // a dark bed under the boards (no glimpse of the gorge through the gaps), dropping away as a timber
      // crib face where the landing meets the river at either end
      const lengths = Math.round(len / 1.15), bed = len / lengths;
      for (let s = 0; s < lengths; s++) parts.push(part(box(bed, 0.05, K.kerbIn - K.landIn), { color: 0x2b170d, at: [(s + 0.5) * bed - len / 2, K.landTop - K.plankH - 0.025, (K.landIn + K.kerbIn) / 2] }));
      for (const e of [-1, 1]) {
        for (let y = K.landTop - K.plankH, k = 0; y > -1.6; y -= 0.17, k++) {
          parts.push(part(box(0.1, 0.15, K.kerbIn - K.landIn), { color: k % 2 ? 0x4a2a17 : 0x553119, at: [e * (len / 2 - 0.05), y - 0.075, (K.landIn + K.kerbIn) / 2] }));
        }
      }
      // kerb: two courses of squared timber, red-stained, their joints staggered like a log crib's, the
      // lower course a shade darker and set back a hair so a line runs between them; a capping board on top
      const kd = K.out - K.kerbIn, kz = (K.kerbIn + K.out) / 2, mid1 = 0.075;
      const course = (y0, y1, inset, cols, shift) => {
        const segs = Math.max(2, Math.round(len / 1.9)), sl = len / segs;
        for (let s = -1; s < segs; s++) {
          const xa = Math.max(-len / 2, -len / 2 + (s + shift) * sl), xb = Math.min(len / 2, -len / 2 + (s + 1 + shift) * sl);
          if (xb - xa < 0.05) continue;
          parts.push(part(box(xb - xa - 0.012, y1 - y0, kd - inset * 2), { color: cols[(s + 2) % 2], at: [(xa + xb) / 2, (y0 + y1) / 2, kz] }));
        }
        return sl;
      };
      course(K.base, mid1, 0.02, [0x761e19, 0x82221c], 0.5);
      const sl = course(mid1, K.top, 0, [0x9a2a22, 0xa32e25], 0);
      // the capping: boards of uneven length in a brighter stain, each a hair proud or shy of the next so
      // the seams show, overhanging the courses so a shadow line runs beneath, pegged near both ends
      for (let x = -len / 2 - 0.01; x < len / 2 + 0.01 - 0.05;) {
        const bl = Math.min(0.5 + r() * 0.4, len / 2 + 0.01 - x), col = CAP[Math.floor(r() * CAP.length)];
        const y = K.top + K.capH / 2 + (r() - 0.5) * 0.006;
        parts.push(part(box(bl - 0.012, K.capH, kd + 0.05), { color: col, at: [x + bl / 2, y, kz] }));
        for (const e of [0.09, bl - 0.09]) if (bl > 0.25) for (const dz of [-kd * 0.25, kd * 0.25]) {
          parts.push(part(box(0.028, 0.006, 0.028), { color: 0x4a1c12, at: [x + e, y + K.capH / 2 + 0.002, kz + dz] }));
        }
        x += bl;
      }
      // iron straps over the upper course's joints and the kerb's ends, and cleats down its inner face
      const segs = Math.round(len / sl);
      for (let s = 0; s <= segs; s++) {
        const x = -len / 2 + s * sl + (s === 0 ? 0.07 : s === segs ? -0.07 : 0);
        parts.push(part(box(0.045, K.top + K.capH - mid1 + 0.012, kd + 0.062), { color: 0x3b3a3e, at: [x, (K.top + K.capH + mid1) / 2, kz] }));
      }
      // an iron shoe where it runs into the pier at either end
      for (const x of [more / 2 - (n - 1) / 2 - PIER.meets.sharp + 0.035, more / 2 + (n - 1) / 2 + PIER.meets.wide - 0.035]) {
        parts.push(part(box(0.09, K.top + K.capH - K.base + 0.02, kd + 0.085), { color: 0x34343a, at: [x, (K.top + K.capH + K.base) / 2 + 0.01, kz] }));
      }
      for (let s = 0; s < segs; s++) {
        for (const f of [0.3, 0.7]) {
          parts.push(part(box(0.07, K.top - K.landTop + 0.01, 0.045), { color: 0x4a2a16, at: [-len / 2 + (s + f) * sl, (K.top + K.landTop) / 2, K.kerbIn - 0.022] }));
        }
      }
      const { geo, runs } = inRuns(parts, len, lengths);
      const m = add(geo, this.mat.piece);
      m.position.set(mid.x + sharp[side][0] * more / 2, 0, mid.z + sharp[side][1] * more / 2);
      // local x runs along the edge, v = (√3/2, 1/2); local +z points out of the board
      m.rotation.y = -Math.atan2(0.5, SQ3 / 2) + (side === 'far' ? Math.PI : 0);
      this.edgeMeshes[side] = [m];
      this.borders.push({ player: WOOD, len, lengths, whole: [m], runs });
    }
    // Mason's ends: a crenellated parapet crowning a stone wall that rises sheer from the river. A paved
    // ledge, a step below the cells, runs from the wall in to the edge cells and fills the notches between
    // them, so the wall is built onto the board rather than standing off it.
    this.merlons = {};
    for (const side of ['up', 'down']) {
      const r = side === 'up' ? 0 : n - 1;
      const more = 0.41, mid = L.pos(r, (n - 1) / 2);
      mid.x += sharp[side][0] * more / 2; mid.z += sharp[side][1] * more / 2;
      const sgn = side === 'down' ? 1 : -1;            // local +z is the 'down' side's outward
      const len = n + 0.3 + more;
      const inner = R * 0.48, wallIn = R, outer = R + PARAPET.depth;   // distances out from the edge cells' centres
      // the wall and its ledge, down below the water (uv in world units: the courses run on unbroken)
      const stretch = (a, b) => [        // the two of them from a to b along the border
        worldBox(b - a, PARAPET.ledge + 7, outer - inner, [(a + b) / 2, (PARAPET.ledge - 7) / 2, sgn * (inner + outer) / 2]),
        worldBox(b - a, PARAPET.top - PARAPET.ledge, outer - wallIn, [(a + b) / 2, (PARAPET.top + PARAPET.ledge) / 2, sgn * (wallIn + outer) / 2]),
      ];
      const rotY = -Math.atan2(-0.5, SQ3 / 2);
      const meshes = stretch(-len / 2, len / 2).map(g => { const m = add(g, this.mat.masonry); m.position.set(mid.x, 0, mid.z); m.rotation.y = rotY; return m; });
      const cz = sgn * (wallIn + outer) / 2;
      const lengths = Math.round(len / 1.15), cl = (len + 0.08) / lengths;
      const caps = [];
      for (let s = 0; s < lengths; s++) caps.push(part(box(cl, 0.06, PARAPET.depth + 0.06), { color: 0x9fb0c8, at: [(s + 0.5) * cl - (len + 0.08) / 2, PARAPET.top + 0.03, cz] }));
      // merlons between the piers, evenly
      const m0 = (n - 1) / 2 + PIER.meets.wide - 0.24, m1 = (n - 1) / 2 + PIER.meets.sharp - 0.24, shift = sgn * more / 2;
      const merlons = Math.round((m0 + m1) / 0.75) + 1;
      const stands = this.merlons[side] = [];            // the tops of them, where a bird can stand
      for (let k = 0; k < merlons; k++) {
        const x = sgn * lerp(-m0, m1, k / (merlons - 1)) - shift;
        caps.push(part(box(0.26, 0.11, PARAPET.depth), { color: k % 2 ? 0x8a9bb5 : 0x95a6bf, at: [x, PARAPET.top + 0.115, cz] }));
        stands.push([mid.x + x * Math.cos(rotY) + cz * Math.sin(rotY), PARAPET.top + 0.17, mid.z - x * Math.sin(rotY) + cz * Math.cos(rotY)]);
      }
      const { geo, runs } = inRuns(caps, len, lengths);
      const cap = add(geo, this.mat.piece);
      cap.position.set(mid.x, 0, mid.z); cap.rotation.y = rotY;
      this.edgeMeshes[side] = [...meshes, cap];
      this.borders.push({ player: STONE, len, lengths, whole: [cap, ...meshes], runs, stretch, top: PARAPET.top });
    }
    this.edgeLine = side => {
      const fixed = side === 'near' ? ['c', 0] : side === 'far' ? ['c', n - 1] : side === 'up' ? ['r', 0] : ['r', n - 1];
      const [ox, oz] = outward[side], off = side === 'near' || side === 'far' ? (KERB.kerbIn + KERB.out) / 2 : R + PARAPET.depth / 2;
      return t => { const v = -0.5 + t * n; const p = fixed[0] === 'c' ? L.pos(v, fixed[1]) : L.pos(fixed[1], v); return [p.x + ox * off, p.z + oz * off]; };
    };
  }

  // The four corners, where timber meets stone: a six-sided pier of the Mason's masonry, rising from the
  // river, that both borders run into. A coping crowns it, and on that a block of the Woodsman's red
  // timber, the foot of the lantern post.
  buildPiers() {
    const L = this.layout, n = this.n, w = this.world;
    this.lanterns = [];
    this.piers = [];
    for (const [p, o] of [[L.pos(0, 0), [-1, 0]], [L.pos(0, n - 1), [0, -1]], [L.pos(n - 1, n - 1), [1, 0]], [L.pos(n - 1, 0), [0, 1]]]) {
      const x = p.x + o[0] * PIER.sharp, z = p.z + o[1] * PIER.wide, circ = a => a * 2 / SQ3;
      const shaft = new THREE.Mesh(hexShaft(circ(PIER.a), PIER.top, 7), this.mat.masonry);
      const crown = new THREE.Mesh(merge([
        part(cyl(circ(PIER.a + 0.045), circ(PIER.a + 0.045), 0.065, 6), { color: 0x9fb0c8, at: [0, PIER.top + 0.0325, 0], rot: [0, Math.PI / 6, 0] }),
        part(cyl(circ(0.185), circ(0.2), 0.07, 6), { color: 0x5a1a15, at: [0, PIER.top + 0.1, 0], rot: [0, Math.PI / 6, 0] }),
        // five boards across the block, cut to its six sides
        ...[-2, -1, 0, 1, 2].map(k => part(box(2 * (circ(0.185) - (Math.abs(k) * 0.074 + 0.01) / SQ3), 0.022, 0.064), { color: [0x8c2a22, 0x9a3026, 0x84261f][(k + 5) % 3], at: [0, PIER.top + 0.144, k * 0.074] })),
        part(cyl(circ(0.207), circ(0.207), 0.024, 6), { color: 0x34343a, at: [0, PIER.top + 0.088, 0], rot: [0, Math.PI / 6, 0] }),
      ]), this.mat.piece);
      for (const m of [shaft, crown]) { m.position.set(x, 0, z); m.castShadow = m.receiveShadow = true; this.root.add(m); }
      const post = new THREE.Mesh(w.geo.lanternPost, w.mat.prop);
      post.position.set(x, 0.0, z);
      post.rotation.y = o[0] > 0 ? Math.PI : o[1] > 0 ? Math.PI / 2 : o[1] < 0 ? -Math.PI / 2 : 0;
      post.castShadow = true;
      const glass = new THREE.Mesh(w.geo.lanternGlass, this.mat.glass);
      post.add(glass);
      this.root.add(post);
      this.piers.push({ x, z, top: PIER.top, shaft, crown: [crown, post] });
      const lp = new THREE.Vector3(0.29, 0.87, 0).applyEuler(post.rotation).add(post.position);
      const light = new THREE.PointLight(0xffb060, 0, 4.5, 2);
      light.position.copy(lp);
      w.addLamp(light, 2.2, 0.12, 'lantern');
      this.piers[this.piers.length - 1].lamp = w.lamps[w.lamps.length - 1];
      this.lanterns.push({ post, light, glass });
    }
  }

  buildMarkers() {
    const L = this.layout, n = this.n, w = this.world;
    this.buildPiers();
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
    // They stand between two cells: a winner always finishes level with one, and wants room to jump.
    const apart = Math.round((n - 1) * 0.32);
    for (const k of [-1, 0, 1]) {
      const f = (Math.floor((n - 1) / 2) + k * apart + 0.5) / (n - 1);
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
    this.named = [];                               // the cells being talked about, see nameCell()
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

  // The view has settled on a turn: what faces the camera (growth, climbing critters) follows it.
  setYaw(yaw) {
    this.yaw = yaw;
    this.showBanners(yaw);
  }

  // The camera stands at this angle (also while it swings): hide banners that would stand between it and the board.
  showBanners(yaw) {
    const fx = Math.sin(yaw), fz = Math.cos(yaw);     // towards the camera
    for (const b of this.banners || []) {
      const [ox, oz] = this.outward[b.side];
      b.pole.visible = ox * fx + oz * fz < 0.2;
    }
  }

  // For a photo (album.js): the board as it stands, without the marks on it or a flagpole in front of whoever is
  // at `who`, and with its textures as fine as `px` pixels to a unit asks for. Returns a way to put it all back.
  plain(camera, who, px) {
    const marks = [this.hoverRing, this.hintRing, this.lastRing, this.heat, ...Object.values(this.ghost), ...this.named, ...this.labels, ...(this.trail ? [this.trail.ring, this.trail.cross, ...Object.values(this.trail.pegs)] : [])];
    const e = camera.matrixWorldInverse.elements, across = p => e[0] * (p.x - who.x) + e[8] * (p.z - who.z), nearer = p => e[2] * (p.x - who.x) + e[10] * (p.z - who.z) > 0;
    const near = (this.banners || []).map(b => b.pole).filter(p => nearer(p.position) && Math.abs(across(p.position)) < 0.7);
    const gone = [...marks, ...near].filter(m => m && m.visible), fine = Object.entries(this.detail).map(([k, v]) => [k, v.value]), close = [this.closeness, this.artCloseness];
    for (const m of gone) m.visible = false;
    this.setDetail(px);
    return () => { for (const m of gone) m.visible = true; for (const [k, v] of fine) this.detail[k].value = v; [this.closeness, this.artCloseness] = close; };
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
      s.visible = on && !this.air;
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

  // The move the coach would make, and with it the ladder it is about, if it is (see trail.js). Returns the
  // beats that is drawn in.
  setHint(cell, run = null) {
    this.hint = cell;
    this.hintRing.visible = cell >= 0;
    if (!this.trail && (cell < 0 || !run)) return [];
    return safely('A ladder drawn out', () => (this.trail ||= new Trail(this)).show(cell >= 0 ? run : null, cell), []);
  }

  // The cells being talked about, each in a ring of its owner's colour (gold where nobody has built). Named
  // again, a ring opens out and closes in once more. Null puts them all out.
  nameCell(cell) {
    if (cell === null) { for (const r of this.named) r.visible = false; return; }
    let r = this.named.find(m => m.visible && m.userData.cell === cell) || this.named.find(m => !m.visible);
    if (!r) {
      r = new THREE.Mesh(this.named.geo ||= hexRing(HEX_R * 0.95, HEX_R * 0.8), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
      r.renderOrder = 4; r.layers.set(1);
      this.root.add(r); this.named.push(r);
    }
    r.userData.cell = cell; r.userData.in = 1;
    r.material.color.setHex({ [WOOD]: 0xff8f4d, [STONE]: 0x7dbbff }[this.cells[cell]] || 0xffd873);
    r.visible = true;
  }

  setLastMove(cell) {
    this.last = cell;
    this.lastRing.visible = cell >= 0;
  }

  // The coach's hot spots: empty columns glow warm where the strong moves are, brighter for stronger.
  // spots: [{ cell, t }] with t in 0..1, or null to clear. Each glow is a flat hexagon on the column's own
  // top, inside its rim, so it never reaches a neighbour or hides a piece.
  setHeat(spots) {
    this.heatSpots = spots && spots.length ? spots : null;
    if (!this.heatSpots) { if (this.heat) this.heat.visible = false; return; }
    if (!this.heat) {
      const N = this.n * this.n;
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
      const mesh = this.heat = new THREE.InstancedMesh(hexDisc(HEX_R * 0.8), mat, N);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3);
      mesh.renderOrder = 3; mesh.layers.set(1); mesh.frustumCulled = false;
      this.root.add(mesh);
    }
    let k = 0;
    for (const { cell, t } of this.heatSpots) {
      if (cell < 0 || cell >= this.cells.length || this.cells[cell] !== EMPTY) continue;
      _col.setHex(0xffd88a).multiplyScalar(0.14 + 0.46 * clamp(t, 0, 1));   // pale sunlight: no team's colour
      this.heat.setColorAt(k++, _col);
    }
    this.heat.count = k;
    this.heat.instanceColor.needsUpdate = true;
    this.heat.visible = k > 0;
    this.placeHeat();
  }

  placeHeat() {
    let k = 0;
    for (const { cell } of this.heatSpots) {
      if (cell < 0 || cell >= this.cells.length || this.cells[cell] !== EMPTY) continue;
      const [x, y, z] = this.cellPos(cell);
      _o.position.set(x, y + 0.008, z); _o.rotation.set(0, 0, 0); _o.scale.setScalar(1); _o.updateMatrix();
      this.heat.setMatrixAt(k++, _o.matrix);
    }
    this.heat.instanceMatrix.needsUpdate = true;
  }

  // The columns come loose, for a board going up or coming down (raise.js): how high above its place each
  // stands (y), how much of its width (w) and of its length (h) it has. Its top stays where it is as it
  // grows longer. With `on` false they are all back in their places.
  fly(on) {
    const N = this.n * this.n;
    this.air = on ? { y: new Float32Array(N), w: new Float32Array(N).fill(1), h: new Float32Array(N).fill(1) } : null;
    for (let i = 0; i < N; i++) this.writeColumn(i);
    this.columns.instanceMatrix.needsUpdate = true;
  }

  writeColumn(i) {
    const p = this.layout.posOf(i), a = this.air;
    _o.position.set(p.x, this.lift[i] + (a ? a.y[i] : 0), p.z); _o.rotation.set(0, this.colRot[i], 0);
    if (a) _o.scale.set(a.w[i], a.h[i], a.w[i]); else _o.scale.set(1, 1, 1);
    _o.updateMatrix();
    this.columns.setMatrixAt(i, _o.matrix);
  }

  setLift(i, y) { this.liftTarget[i] = y; this.active.add(i); }
  kick(i, v) { if (this.reduced) return; this.liftV[i] += v; this.active.add(i); }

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
    this.lit.fill(0);
    // Every piece part and link goes, drawn or not, before the position is built: a part still easing out
    // when the reset came (a removal, a win's flourish) is wiped with the rest instead of left behind.
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const m of [this.I.stilt, this.I.frame, ...this.I.boards, this.I.base, this.I.mid, this.I.cap, ...this.I.gangway, this.I.wall, this.I.ramp, this.I.stub]) {
      for (let k = 0; k < m.count; k++) m.setMatrixAt(k, zero);
      m.instanceMatrix.needsUpdate = true;
    }
    for (let i = 0; i < N; i++) {
      this.pieceState[i] = null;
      if (cells[i]) this.makePiece(i, cells[i], 1);
    }
    this.cells.set(cells);
    this.links.clear();
    this.slotLink.clear();
    this.refreshLinks(true);
    this.setHover(-1, WOOD, false);
    this.showOff('resync');
  }

  // A cell's content is changing: stop whatever was animating it, and hand back an owner for what comes next.
  renew(i) {
    this.tweens.cancel(this.cellTok[i]);
    return (this.cellTok[i] = {});
  }
  // The owner of what is animating the cell's piece now, for a flourish on a piece that is already built:
  // the next renew() (the piece taken off, or built over) stops it too.
  owner(i) { return this.cellTok[i] || (this.cellTok[i] = {}); }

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
      const D = this.geo.deckParts;
      D.stilts.forEach((o, k) => parts.push({ mesh: this.I.stilt, slot: i * 6 + k, pos: [x + o.at[0], o.at[1], z + o.at[2]], rot: o.rot, kind: 'stilt' }));
      parts.push({ mesh: this.I.frame, slot: i, pos: [x, D.frame.at[1], z], rot: 0, kind: 'frame' });
      // each deck's boards are a shade lighter or darker than the next deck's, so every deck reads as a piece
      const tone = 0.95 + 0.1 * (((i * 2654435761) >>> 0) % 1000) / 1000;
      D.boards.forEach((o, k) => parts.push({ mesh: this.I.boards[k], slot: i, pos: [x + o.at[0], o.at[1], z + o.at[2]], rot: 0, kind: 'plank',
        tint: _col.setHex(Tm.tintOf(o.k)).multiplyScalar(tone).getHex() }));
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

  // Tell the life on the board something. It is only for show, so nothing that goes wrong in it can stop a move.
  showOff(what, ...args) { safely(`The life on the board (${what})`, () => this.wild[what](...args)); }

  // Animated placement. Returns the time (s) until it has settled.
  // `quiet`: one of many pieces going up at once (assemble), so no sounds or sparkle of its own.
  // With reduced motion the piece is simply there, joined up, with a knock.
  place(i, player, { fast = false, quiet = false } = {}) {
    const tok = this.renew(i);
    this.clearPiece(i);
    this.cells[i] = player;
    this.showOff('disturb', i);
    if (this.hover === i) this.setHover(i, player, false);
    if (this.reduced) {
      this.makePiece(i, player, 1);
      this.refreshLinks(false, i);
      const [x, , z] = this.cellPos(i);
      if (!quiet) for (const [sfx, delay, index] of player === WOOD ? [['plank', 0, 0], ['plank', 0.07, 3]] : [['stone-heavy', 0, 0], ['stone-light', 0.08, 0]]) this.sound(sfx, { x, z, delay, index, force: true });
      return 0;
    }
    const parts = this.makePiece(i, player, 0);
    const T = { add: (delay, dur, fn, done) => this.tweens.add(delay, dur, fn, done, tok) };
    const speed = fast ? 0.55 : 1;
    const [x, , z] = this.cellPos(i);
    if (player === WOOD) {
      // stilts rise round the corners, the frame drops onto them, then the boards come down one by one
      // from the back of the deck to the front
      const stilts = parts.filter(p => p.kind === 'stilt'), frame = parts.find(p => p.kind === 'frame'), planks = parts.filter(p => p.kind === 'plank');
      stilts.forEach((p, k) => T.add((k * 0.018) * speed, 0.12 * speed, t => { p.s = easeOut(t); this.writePart(p, p.s, -0.1 * (1 - t)); }));
      T.add(0.09 * speed, 0.16 * speed, t => { frame.s = 1; frame.drop = (1 - bounce(t)) * 0.45; this.writePart(frame, 1); });
      const order = planks.map((p, k) => k).sort((a, b) => planks[a].pos[2] - planks[b].pos[2]);
      order.forEach((m, k) => {
        const p = planks[m];
        T.add((0.17 + k * 0.058) * speed, 0.17 * speed, (t, first) => {
          if (first) p.s = 1;
          p.drop = (1 - bounce(t)) * 0.7;
          this.writePart(p, 1);
        }, () => {
          if (!quiet) this.sound('plank', { index: k, x, z });
          this.kick(i, quiet ? -0.1 : -0.2);
          if (k === 0 || k === order.length - 1) this.dust(p.pos[0], p.pos[2], 4, 0x9a7a5a);
        });
      });
      T.add(0.6 * speed, 0, () => this.refreshLinks(false, i));
      if (!quiet) this.sparkle(x, z, WOOD, 0.55 * speed);
      return 0.85 * speed;
    } else {
      const [base, mid, cap] = parts;
      const drop = (p, delay, dur, h, sfx, kick) => T.add(delay * speed, dur * speed, (t, first) => {
        if (first) p.s = 1;
        const e = t < 0.75 ? easeIn(t / 0.75) : 1 - Math.sin(((t - 0.75) / 0.25) * Math.PI) * 0.08;
        p.drop = (1 - e) * h;
        this.writePart(p, 1);
      }, () => { if (!quiet) this.sound(sfx, { x, z }); this.kick(i, quiet ? kick * 0.5 : kick); });
      drop(base, 0, 0.2, 0.9, 'stone-heavy', -0.6);
      drop(mid, 0.15, 0.17, 0.8, 'stone', -0.3);
      drop(cap, 0.28, 0.15, 0.7, 'stone-light', -0.2);
      T.add(0.2 * speed, 0, () => { this.dust(x, z, quiet ? 5 : 14, 0x9a958c, true); if (!quiet) this.shake = Math.max(this.shake || 0, 0.12); });
      T.add(0.5 * speed, 0, () => this.refreshLinks(false, i));
      if (!quiet) this.sparkle(x, z, STONE, 0.45 * speed);
      return 0.8 * speed;
    }
  }

  // A whole position going up at speed on an empty board: its pieces ([cell, player], in the order they
  // were played) come down one after another, the first few at a builder's pace and the rest faster and
  // faster. Opening a saved game, or joining one that is being played. Returns how long it takes (s).
  assemble(pieces, span) {
    const at = k => span * assemblyPace(k / pieces.length);
    pieces.forEach(([cell, player], k) => this.tweens.add(at(k), 0, () => { if (this.cells[cell] === EMPTY) this.place(cell, player, { fast: true, quiet: true }); }));
    return pieces.length ? at(pieces.length - 1) + 0.5 : 0;
  }

  // Animated removal (undo).
  // Parts still on their way in (a piece taken back while it is being built) lift off from where they are.
  remove(i, { fast = false, silent = false } = {}) {
    const tok = this.renew(i);
    const st = this.pieceState[i];
    this.cells[i] = EMPTY;
    this.showOff('vacate', i);
    this.refreshLinks(false);
    if (!st) return 0;
    if (this.reduced) { this.clearPiece(i); if (!silent) this.sound('lift'); return 0; }
    const speed = fast ? 0.6 : 1;
    st.parts.forEach((p, k) => {
      const s0 = p.s ?? 1, d0 = p.drop || 0;
      p.squash = 0;
      this.tweens.add(k * 0.025 * speed, 0.22 * speed, t => { p.drop = d0 + easeIn(t) * 0.6; this.writePart(p, s0 * (1 - easeIn(t))); }, null, tok);
    });
    // The piece is forgotten only once its last part has gone. Forgotten sooner, a reset (or anything
    // else that stops these steps) would leave its last boards hanging over an empty cell, where
    // nothing knows to clear them.
    const end = ((st.parts.length - 1) * 0.025 + 0.22) * speed;
    this.tweens.add(end, 0, () => { if (this.cells[i] === EMPTY && this.pieceState[i] === st) this.clearPiece(i); }, null, tok);
    if (!silent) this.sound('lift');
    return end;
  }

  // The Mason claims the opening: the deck comes apart and a tower rises at the mirrored cell.
  swap(from, to) {
    const tok = this.renew(from);
    const st = this.pieceState[from];
    this.cells[from] = EMPTY;
    this.showOff('vacate', from);
    this.refreshLinks(false);
    if (this.reduced) { this.clearPiece(from); this.sound('swap'); return this.place(to, STONE); }
    if (st) {
      const [x, , z] = this.cellPos(from);
      st.parts.forEach((p, k) => {
        const s0 = p.s ?? 1, d0 = p.drop || 0;
        p.squash = 0;
        this.tweens.add(k * 0.03, 0.35, t => { p.drop = d0 + easeOut(t) * 0.9; this.writePart(p, s0 * (1 - t)); }, null, tok);
      });
      // forgotten once its last part has gone (see remove)
      this.tweens.add((st.parts.length - 1) * 0.03 + 0.35, 0, () => { if (this.pieceState[from] === st) this.clearPiece(from); }, null, tok);
      this.fx.burst(16, x, 0.3, z, () => ({ dx: (Math.random() - 0.5) * 0.4, dz: (Math.random() - 0.5) * 0.4, vx: (Math.random() - 0.5) * 0.8, vy: 1 + Math.random(), vz: (Math.random() - 0.5) * 0.8, color: Math.random() < 0.5 ? 0xc46636 : 0xffd9a0, size: 2, life: 0.8, gravity: 2.5 }));
    }
    this.sound('swap');
    this.tweens.add(0.4, 0, () => this.place(to, STONE), null, this.renew(to));
    return 1.2;
  }

  // Connectors between neighbouring pieces of one player, and from edge pieces to their edges.
  // `animate` grows new ones out of `from` (the cell just placed).
  refreshLinks(instant, from = -1) {
    const still = instant || this.reduced;         // drawn whole at once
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
        if (cells[j] !== p) return;
        if (p === WOOD) want.set(`${i}:${f}`, { a: i, b: j, p, f, slot: i, mesh: this.I.gangway[f], len: 1 });
        else want.set(`${i}:${f}`, { a: i, b: j, p, f, slot: i * 3 + f, mesh: this.I.wall, len: 1 });
      });
      // edge links
      const edges = [];
      if (p === WOOD && c === 0) edges.push(['near', 0]);
      if (p === WOOD && c === n - 1) edges.push(['far', 1]);
      if (p === STONE && r === 0) edges.push(['up', 0]);
      if (p === STONE && r === n - 1) edges.push(['down', 1]);
      for (const [side, s] of edges) want.set(`${i}:e${s}`, { a: i, edge: side, p, slot: i * 2 + s, mesh: p === WOOD ? this.I.ramp : this.I.stub, len: p === WOOD ? 1 : 0.72 });
    }
    // remove stale
    for (const [key, l] of this.links) {
      if (want.has(key)) continue;
      this.links.delete(key);
      this.tweens.cancel(l);                       // it may still be growing
      const s0 = Math.max(0, l.s ?? 1);
      if (still || s0 <= 0) this.writeLink(l, 0);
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
      if (!still && !l.edge && l.b === from) { const d = L.dir(l.b, l.a); l.dir = [d.x, d.z]; const [bx, , bz] = this.cellPos(l.b); l.origin = [bx, bz]; }
      if (still) this.writeLink(l, 1);
      else this.writeLink(l, 0);
      if (!still) {
        // a gangway slides across from the new deck and stops flush with the other (an overshoot would
        // push its boards into the deck's); a gangplank swings out with a little overshoot
        const ease = l.p === WOOD && l.edge ? backOut : easeOut;
        const at = l.edge ? 0.75 : 0.5;
        this.tweens.add(0.02, l.p === WOOD ? 0.22 : 0.26, t => this.writeLink(l, ease(t)),
          () => { const [mx, mz] = [l.origin[0] + l.dir[0] * at * l.len, l.origin[1] + l.dir[1] * at * l.len]; this.dust(mx, mz, l.p === WOOD ? 3 : 7, l.p === WOOD ? 0x9a7a5a : 0x9a958c); }, l);
      }
      if (!instant) this.sound(l.p === WOOD ? 'creak' : 'grind', { delay: 0.02 });
    }
    this.st.refresh(this.an, instant, from);
  }

  writeLink(l, s) {
    if (l.p === WOOD && !l.edge) this.writeGangway(l, s);
    else {
      const rot = Math.atan2(-l.dir[1], l.dir[0]);
      if (s <= 0.001) _o.scale.set(0, 0, 0);
      else if (l.p === WOOD) _o.scale.set(s * l.len, 1, 1);
      else _o.scale.set(l.len, s, 1);
      _o.position.set(l.origin[0], l.p === WOOD ? this.lift[l.a] || 0 : 0, l.origin[1]);
      _o.rotation.set(0, rot, 0);
      _o.updateMatrix();
      l.mesh.setMatrixAt(l.slot, _o.matrix);
    }
    const g = Math.max(this.lit[l.a] || 0, l.b != null ? this.lit[l.b] || 0 : 0);
    _col.setRGB(1, 1, 1);
    if (g > 0) { const [mix, lift] = this.glow[l.p] || this.glow[WOOD]; _col.lerp(_col2.setHex(l.p === STONE ? COLORS.stone.glow : COLORS.wood.glow), g * mix).multiplyScalar(1 + g * lift); }
    const dimmed = this.winner && l.p !== this.winner ? this.dim : 1;
    _col.multiplyScalar(dimmed);
    l.mesh.setColorAt(l.slot, _col);
    l.mesh.instanceMatrix.needsUpdate = true;
    l.mesh.instanceColor.needsUpdate = true;
    l.s = s;
  }
  // A gangway's boards are fixed to the world's plank grid, so it is never turned: it grows across the
  // gap from whichever deck was built last (scaled along the link only), and each end rides its own
  // column as it springs, so the boards always meet both decks.
  writeGangway(l, s) {
    if (s <= 0.001) { l.mesh.setMatrixAt(l.slot, _zeroM); return; }
    const [ax, , az] = this.cellPos(l.a), [d0, d1] = l.dir, [ox, oz] = l.origin, k = s - 1;
    const A00 = 1 + k * d0 * d0, A01 = k * d0 * d1, A11 = 1 + k * d1 * d1;
    const ex = ax - ox, ez = az - oz;
    const g = Tm.NEIGHBOUR[FWD[l.f]], la = this.lift[l.a] || 0, lb = this.lift[l.b] || 0;
    const c1 = (lb - la) / (1 - 2 * Tm.DECK_A), c0 = la - Tm.DECK_A * c1;
    _m4.set(A00, 0, A01, ox + A00 * ex + A01 * ez,
      c1 * g[0], 1, c1 * g[1], c0,
      A01, 0, A11, oz + A01 * ex + A11 * ez,
      0, 0, 0, 1);
    l.mesh.setMatrixAt(l.slot, _m4);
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
    this.showOff('scatter');
    if (path) this.st.victoryBegin(path, winner);
    const fall = t => {
      this.dim = 1 - 0.28 * t;
      for (let i = 0; i < this.n * this.n; i++) {
        const st = this.pieceState[i];
        if (!st || st.player === winner) continue;
        for (const p of st.parts) { p.dim = this.dim; this.writePart(p, 1); }
      }
      for (const l of this.links.values()) if (l.p !== winner) this.writeLink(l, l.s ?? 1);
      this.st.redrawAll();
    };
    if (this.reduced) fall(1); else this.tweens.add(0, 0.8, fall);
  }

  lightCell(cell, { burst = true } = {}) {
    const winner = this.winner;
    const [x, , z] = this.cellPos(cell);
    if (burst) {
      const cols = winner === WOOD ? [0xffe2a8, 0xffb060, 0xffffff] : [0xd6ecff, 0x8cc4ff, 0xffffff];
      for (let q = 0; q < 10; q++) this.fx.emit(x + (Math.random() - 0.5) * 0.5, 0.4, z + (Math.random() - 0.5) * 0.5, { vx: (Math.random() - 0.5) * 0.6, vy: 1.2 + Math.random() * 1.2, vz: (Math.random() - 0.5) * 0.6, color: cols[q % 3], size: 1 + (q % 3 === 0 ? 1 : 0), life: 0.9 + Math.random() * 0.5, gravity: 1.4, flicker: 0.3 });
      this.kick(cell, 0.9);
    }
    const glow = t => {
      this.lit[cell] = Math.max(this.lit[cell], t < 0.3 ? t / 0.3 * 1.3 : 1.3 - (t - 0.3) / 0.7 * 0.75);
      const st = this.pieceState[cell];
      if (st) for (const p of st.parts) { p.glow = this.lit[cell]; this.writePart(p, 1); }
      for (const l of this.links.values()) if (l.a === cell || l.b === cell) this.writeLink(l, l.s ?? 1);
    };
    if (this.reduced) glow(0.3); else this.tweens.add(0, 0.5, glow, null, this.owner(cell));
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
    }, () => { for (const p of st.parts) { p.squash = 0; this.writePart(p, p.s ?? 1); } }, this.owner(cell));
    this.lightCell(cell, { burst: false });
    const [x, , z] = this.cellPos(cell), winner = this.winner;
    const cols = winner === WOOD ? [0xffe2a8, 0xffb060, 0xfff6e0] : [0xd6ecff, 0x8cc4ff, 0xffffff];
    for (let q = 0; q < 6; q++) {
      const a = (q / 6) * Math.PI * 2 + Math.random() * 0.5;
      this.fx.emit(x + Math.cos(a) * 0.3, 0.35, z + Math.sin(a) * 0.3, { vx: Math.cos(a) * 0.25, vy: 1.1 + Math.random() * 0.8, vz: Math.sin(a) * 0.25, color: cols[q % 3], size: 1 + (q % 3 === 0 ? 1 : 0), life: 0.8 + Math.random() * 0.4, gravity: 1.2, flicker: 0.3 });
    }
    this.st.victoryCell(cell);
  }

  // One side's two borders in a glow of their own light, or only its far one: where that side is to build from
  // and to. 0 puts them out.
  // `flare`: brighter for a moment, for someone who has asked which they are.
  lightBorders(player, side = null, flare = false) {
    this.borderGlow ||= {};
    for (const g of Object.values(this.borderGlow)) g.goal = 0;
    if (!player) return;
    for (const s of side ? [side] : player === WOOD ? ['near', 'far'] : ['up', 'down']) {
      this.borderGlow[s] ||= this.makeGlow(s, player);
      this.borderGlow[s].goal = 1;
      if (flare) this.borderGlow[s].flare = 1;
      if (!this.reduced) this.edgeGlow(s, player);
    }
  }
  // A shell of light just outside the border, from its foot on the board to its top.
  makeGlow(side, player) {
    const wood = player === WOOD, of = this.edgeMeshes[side][this.edgeMeshes[side].length - 1], len = this.borders.find(b => b.whole.includes(of)).len;
    const inner = wood ? KERB.kerbIn : HEX_R, outer = wood ? KERB.out : HEX_R + PARAPET.depth, y0 = wood ? KERB.landTop : PARAPET.ledge, y1 = wood ? KERB.top + KERB.capH : PARAPET.top + 0.17;
    const sgn = side === 'up' ? -1 : 1, geo = box(len + 0.1, y1 - y0 + 0.05, outer - inner + 0.12);
    geo.translate(0, (y0 + y1) / 2 + 0.02, sgn * (inner + outer) / 2);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: wood ? 0xff7a3c : 0x4c9cff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    mesh.position.copy(of.position); mesh.rotation.copy(of.rotation);
    mesh.renderOrder = 3; mesh.layers.set(1);
    this.root.add(mesh);
    return { mesh, goal: 0, on: 0 };
  }

  // The marks on the board (a hint, the hot spots) flare up for a moment, for someone who has asked which they are.
  flareMarks() { this.flare = 1; }

  // A light runs along these pieces from end to end, and stays on them: the chain that is being talked about.
  // Null takes it off them again.
  lightChain(cells) {
    if (this.chain) this.chainGlow(this.chain.cells, () => 0);
    this.chain = cells && { cells, t: 0 };
  }
  chainStep(dt) {
    if (this.chain.still) return;
    const { cells } = this.chain, t = this.chain.t += dt;
    this.chainGlow(cells, k => {              // each flares up in its turn, and settles to a steady glow
      const u = this.reduced ? 1 : (t - k * 0.09) / 0.55;
      return u <= 0 ? 0 : u < 0.4 ? 1.7 * u / 0.4 : 1.7 - Math.min(1, (u - 0.4) / 0.6);
    });
    this.chain.still = this.reduced || t > cells.length * 0.09 + 0.55;
  }
  chainGlow(cells, lit) {
    cells.forEach((cell, k) => {
      this.lit[cell] = lit(k);
      for (const p of this.pieceState[cell]?.parts || []) { p.glow = this.lit[cell]; this.writePart(p, p.s ?? 1); }
    });
    for (const l of this.links.values()) if (cells.includes(l.a) || cells.includes(l.b)) this.writeLink(l, l.s ?? 1);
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
    const breath = (rate, f = Math.sin) => (this.reduced ? 0.6 : f(time * rate));   // the marks breathe; with reduced motion they hold
    // column springs (hover lift, impact dips)
    if (this.active.size) {
      const cols = this.columns, moved = new Set();
      for (const i of [...this.active]) {
        const k = 260, d = 18;
        const a = (this.liftTarget[i] - this.lift[i]) * k - this.liftV[i] * d;
        this.liftV[i] += a * dt;
        this.lift[i] += this.liftV[i] * dt;
        if (this.reduced || Math.abs(this.liftTarget[i] - this.lift[i]) < 0.0005 && Math.abs(this.liftV[i]) < 0.005) {
          this.lift[i] = this.liftTarget[i]; this.liftV[i] = 0; this.active.delete(i);
        }
        this.writeColumn(i);
        const st = this.pieceState[i];
        if (st) {
          for (const q of st.parts) this.writePart(q, q.s ?? 1);
          if (st.player === WOOD) moved.add(i);
        }
        this.st.dirty.add(i);             // rims and lanterns ride on the column
      }
      cols.instanceMatrix.needsUpdate = true;
      // the Woodsman's gangways and clump floors ride the columns at both ends
      if (moved.size) {
        for (const l of this.links.values()) if (l.p === WOOD && l.s > 0 && (moved.has(l.a) || moved.has(l.b))) this.writeLink(l, l.s);
        this.st.liftTris(moved);
      }
    }
    const lampScale = 0.45 + 0.55 * clamp(this.world.tod.lamp / 1.5, 0, 1.5);
    this.st.update(dt, time, lampScale);
    this.wildLife.step(() => this.wild.update(dt, time));
    // hover ring + ghost follow the lifted column
    if (this.hoverRing.visible && this.hover >= 0) {
      const [x, y, z] = this.cellPos(this.hover);
      this.hoverRing.position.set(x, y + 0.012, z);
      // a slow breath in the ring; the ghost itself holds still (a bob of less than a pixel only shimmers)
      this.hoverRing.material.opacity = 0.84 + 0.14 * breath(3.2);
      this.ghost[this.hoverPlayer].position.set(x, y + 0.02, z);
    }
    if (this.hintRing.visible && this.hint >= 0) {
      const [x, y, z] = this.cellPos(this.hint);
      this.hintRing.position.set(x, y + 0.014, z);
      this.hintRing.scale.setScalar(1 + 0.08 * breath(5) + (this.reduced ? 0 : 0.9 * this.flare * this.flare));
      this.mat.hint.opacity = 0.6 + 0.4 * breath(3, a => Math.abs(Math.sin(a)));
    }
    if (this.trail) this.trailGuard.step(() => this.trail.update(dt));
    if (this.heat && this.heat.visible) {
      if (this.active.size) this.placeHeat();
      this.heat.material.opacity = 0.8 + 0.2 * breath(2.2) + 1.6 * this.flare;   // a slow breath: plainly a light, not a stone
    }
    this.flare = Math.max(0, this.flare - dt * 1.4);
    if (this.chain) this.chainStep(dt);
    for (const g of Object.values(this.borderGlow || {})) {
      g.on = this.reduced ? g.goal : clamp(g.on + (g.goal > g.on ? 1 : -1) * dt * 3, 0, 1);
      g.mesh.visible = g.on > 0;
      g.flare = Math.max(0, (g.flare || 0) - dt * 1.4);
      g.mesh.material.opacity = Math.min(1, g.on * (0.34 + 0.16 * breath(3.4) + 0.6 * g.flare));
    }
    for (const r of this.named) if (r.visible) {
      const u = r.userData, [x, y, z] = this.cellPos(u.cell);
      u.in = this.reduced ? 0 : Math.max(0, u.in - dt * 2.6);
      r.position.set(x, y + (this.cells[u.cell] ? 0.066 : 0.016), z);
      r.scale.setScalar(1 + 0.75 * u.in * u.in);
      r.material.opacity = 1 - 0.5 * u.in;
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

const _o = new THREE.Object3D(), _col = new THREE.Color(), _col2 = new THREE.Color(), _zeroM = new THREE.Matrix4().makeScale(0, 0, 0), _m4 = new THREE.Matrix4();
const LOCK = -0.035;                    // how far a piece of the winning path settles when it locks in
// The Mason's end walls: the ledge's height, the parapet's top (below its coping) and its thickness.
const PARAPET = { ledge: -0.05, top: 0.26, depth: 0.28 };
// The corner piers: from the middle of a face to the pier's own middle, the top of its shaft, and how far out
// from the corner cell's middle it stands at a sharp corner and at a wide one. `meets` is where its face cuts
// across a border, along that border from the same cell.
const PIER = { a: 0.33, top: 0.37, sharp: 1.3, wide: 0.845 };
PIER.meets = { sharp: PIER.sharp * SQ3 / 2 - PIER.a, wide: PIER.wide / 2 - PIER.a };
const LANDING = [0x7b3f2a, 0x6f3824, 0x84452d, 0x733a26];
const CAP = [0xb8382b, 0xa93226, 0xc2412f, 0xb03528];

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

// The six sides of a pier of radius R, from `deep` below the ground up to `top`, laid out like worldBox.
function hexShaft(R, top, deep) {
  const pos = [], uv = [], at = k => [Math.cos(k * Math.PI / 3) * R, Math.sin(k * Math.PI / 3) * R];
  for (let k = 0; k < 6; k++) {
    const [ax, az] = at(k), [bx, bz] = at(k + 1), u = k * R, v = u + R;
    pos.push(ax, -deep, az, ax, top, az, bx, top, bz, ax, -deep, az, bx, top, bz, bx, -deep, bz);
    uv.push(u, -deep, u, top, v, top, u, -deep, v, top, v, -deep);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

function hexDisc(R) {
  const pos = [];
  for (let k = 0; k < 6; k++) {
    const a1 = (k * Math.PI) / 3, a2 = ((k + 1) * Math.PI) / 3;
    pos.push(0, 0, 0, Math.cos(a2) * R, 0, Math.sin(a2) * R, Math.cos(a1) * R, 0, Math.sin(a1) * R);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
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
