// The living board: how the pieces dress themselves as they gather.
//
// Every occupied cell reads its six neighbours (a 6-bit mask, see analysis.js) after each change:
//   • rims: a crisp border in the owner's colours runs along each edge a piece does not share with a
//     piece of its own, so a connected group is drawn with one outline around it;
//   • clumps: three pieces that all touch each other fuse, the Woodsman's into one boarded platform,
//     the Mason's into a solid rampart (each lattice triangle is filled between its three cells);
//   • lanterns: in the middle game each side's longest chain lights a lantern on every piece along
//     it, and they burn brighter when that side is a move from winning (or cannot be stopped);
//   • cranes: a group of three or more gets a little jib crane (timber) or block-and-tackle hoist
//     (stone) on one of its pieces, which turns or hoists now and then on a slow loop.
// Everything stays inside the cells it belongs to, so the board reads exactly as before: which cells
// are empty, who owns the rest, and what joins what.

import THREE from './three.js';
import { SQ3, part, merge, box, cyl, dodeca, clamp, lerp } from './geo.js';
import { WOOD, STONE, EMPTY, DIRS } from './hex.js';
import { LAMPS } from './analysis.js';
import { Cranes } from './cranes.js';
import { clumpFloor } from './timber.js';

// Rim band: outer line just inside the column top, this wide and this tall: a slim kerb in the owner's
// colour, so it reads as a crisp line round the piece and leaves the column's own stone inside it.
const RIM = { d: 0.468, w: 0.05, h: 0.045 };
export const RIM_COLORS = {
  [WOOD]: { top: 0xb03f27, side: 0x5c1d12 },
  [STONE]: { top: 0x5f88bd, side: 0x2f4c78 },
};
export const LAMP_COLORS = {
  [WOOD]: { glass: 0xffc66e, light: 0xffa456 },
  [STONE]: { glass: 0xc4e8ff, light: 0x9fd2ff },
};
const GLOW = { [WOOD]: 0xffd27a, [STONE]: 0xbfe2ff };   // victory gilding of rims

const easeOut = t => 1 - (1 - t) ** 3;
const backOut = t => { const s = 1.7; t -= 1; return t * t * ((s + 1) * t + s) + 1; };

// A convex prism from a 2D outline (x, z pairs, counter-clockwise seen from above), y0 to y1.
function prism(poly, y0, y1, top, side) {
  const pos = [], col = [];
  const cTop = new THREE.Color(top), cSide = new THREE.Color(side);
  const push = (c, ...v) => { for (let i = 0; i < v.length; i += 3) { pos.push(v[i], v[i + 1], v[i + 2]); col.push(c.r, c.g, c.b); } };
  // The top always faces up, whichever way round the outline runs: wound the wrong way it was culled,
  // and what showed through it was the ground in the band's own shadow, a smeared brown ribbon.
  let area = 0;
  for (let i = 0; i < poly.length; i++) { const [ax, az] = poly[i], [bx, bz] = poly[(i + 1) % poly.length]; area += ax * bz - bx * az; }
  for (let i = 1; i + 1 < poly.length; i++) {
    const [ax, az] = poly[0], [bx, bz] = poly[area < 0 ? i : i + 1], [cx, cz] = poly[area < 0 ? i + 1 : i];
    push(cTop, ax, y1, az, bx, y1, bz, cx, y1, cz);
  }
  for (let i = 0; i < poly.length; i++) {
    const [ax, az] = poly[i], [bx, bz] = poly[(i + 1) % poly.length];
    push(cSide, ax, y1, az, ax, y0, az, bx, y0, bz, ax, y1, az, bx, y0, bz, bx, y1, bz);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  g.computeVertexNormals();
  return g;
}

// Geometry shared by all boards.
function structureGeometries(K) {
  const g = {};
  // One rim segment: the outer line along x at z = 0, the band running inward to z = -w, ends mitred
  // at 60° so neighbouring segments close around the corners.
  for (const p of [WOOD, STONE]) {
    const a = RIM.d / SQ3, b = (RIM.d - RIM.w) / SQ3, C = RIM_COLORS[p];
    // drawn counter-clockwise seen from above (x right, z towards the camera)
    g['rim' + p] = prism([[-a, 0], [-b, -RIM.w], [b, -RIM.w], [a, 0]].reverse(), 0, RIM.h, C.top, C.side);
  }
  // A lattice triangle around its centroid, one corner pointing +x (circumradius 1/√3).
  const R = 1 / SQ3;
  const tri = k => [Math.cos(k * 2 * Math.PI / 3) * R, -Math.sin(k * 2 * Math.PI / 3) * R];
  const T = [tri(0), tri(1), tri(2)];
  // Woodsman: the little triangle left open where three decks and their gangways meet, boarded over on
  // the same plank grid, with a post under it (one shape for each of a cell's two triangles).
  g.triWood = [0, 1].map(t => clumpFloor(t).geo);
  // Mason: a solid rampart up to the walls' coping, paved on top.
  g.triStone = merge([prism(T.slice().reverse(), 0, 0.352 * K, 0x8797ae, 0x66758b)]);

  // Woodsman lantern on a short crook post (the lantern hangs at local -x, the post's foot at 0).
  {
    const F = 0x4a2a16, IRON = 0x2e2b2a;
    g.lampPost = merge([
      part(box(0.05, 0.34, 0.05), { color: F, at: [0, 0.17, 0] }),
      part(box(0.15, 0.04, 0.04), { color: F, at: [-0.055, 0.325, 0] }),
      part(box(0.012, 0.04, 0.012), { color: IRON, at: [-0.11, 0.29, 0] }),
      part(box(0.07, 0.018, 0.07), { color: IRON, at: [-0.11, 0.265, 0] }),     // cap
      part(box(0.06, 0.014, 0.06), { color: IRON, at: [-0.11, 0.15, 0] }),      // base
    ]);
    g.lampGlassWood = part(box(0.08, 0.1, 0.08), { color: 0xffffff, at: [0, 0, 0] });
  }
  // Mason beacon: a lamp that takes the place of the finial on the tower's roof.
  g.lampGlassStone = merge([part(dodeca(0.062), { color: 0xffffff })]);
  return g;
}

const _o = new THREE.Object3D(), _c = new THREE.Color(), _c2 = new THREE.Color(), _zero = new THREE.Matrix4().makeScale(0, 0, 0);

export class Structures {
  constructor(board) {
    this.board = board;
    this.K = board.K;
    this.geo = structureGeometries(this.K);
    this.glassMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.cranes = new Cranes(board);
  }

  build(n) {
    const b = this.board, N = n * n, L = b.layout;
    this.n = n;
    const inst = (geo, count, mat = b.mat.piece, shadow = true) => {
      const m = new THREE.InstancedMesh(geo, mat, count);
      m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false;
      const white = new THREE.Color(1, 1, 1);
      for (let i = 0; i < count; i++) { m.setMatrixAt(i, _zero); m.setColorAt(i, white); }
      b.root.add(m);
      return m;
    };
    this.I = {
      rim: { [WOOD]: inst(this.geo['rim' + WOOD], N * 6), [STONE]: inst(this.geo['rim' + STONE], N * 6) },
      tri: { [WOOD]: this.geo.triWood.map(g => inst(g, N)), [STONE]: inst(this.geo.triStone, N * 2) },
      lampPost: inst(this.geo.lampPost, N),
      glass: { [WOOD]: inst(this.geo.lampGlassWood, N, this.glassMat, false), [STONE]: inst(this.geo.lampGlassStone, N, this.glassMat, false) },
    };
    // Directions to the six neighbours, on the ground.
    const o = L.pos(0, 0);
    this.dirK = DIRS.map(([dr, dc]) => { const p = L.pos(dr, dc); return { x: p.x - o.x, z: p.z - o.z }; });
    // Animated state. Each entry eases from its current value toward its target.
    this.rim = { s: new Float32Array(N * 6), t: new Float32Array(N * 6), p: new Int8Array(N * 6) };
    this.tri = { s: { [WOOD]: new Float32Array(N * 2), [STONE]: new Float32Array(N * 2) }, t: { [WOOD]: new Float32Array(N * 2), [STONE]: new Float32Array(N * 2) }, delay: new Float32Array(N * 2) };
    this.lamp = { s: new Float32Array(N), t: new Float32Array(N), post: new Float32Array(N), delay: new Float32Array(N), p: new Int8Array(N), level: new Float32Array(N), levelT: new Float32Array(N) };
    this.gild = new Float32Array(N);
    this.dirty = new Set();          // cells whose rims or lantern need rewriting
    this.dirtyTri = new Set();       // triangle ids (×2 + side) animating
    this.chains = { [WOOD]: [], [STONE]: [] };
    this.levels = { [WOOD]: 0, [STONE]: 0 };
    this.victory = null;
    // A few real lights for the lit chains (a fixed number, so shaders never need rebuilding).
    this.lights = [];
    for (const p of [WOOD, STONE]) {
      for (let k = 0; k < 4; k++) {
        const light = new THREE.PointLight(LAMP_COLORS[p].light, 0, 3.2, 2);
        light.castShadow = false;
        b.root.add(light);
        this.lights.push({ light, p, cell: -1, spill: k === 3, cur: 0, target: 0, pos: new THREE.Vector3() });
      }
    }
    this.cranes.build(n);
  }

  // ---- positions -------------------------------------------------------------------------------

  // The Woodsman's lantern stands at the front right of the deck (towards the camera at either turn).
  lampPostAt(i) {
    const p = this.board.layout.posOf(i), lift = this.board.lift[i] || 0;
    return { x: p.x + 0.24, y: this.board.deckTop + lift, z: p.z + 0.15 };
  }
  glassAt(i, player) {
    const p = this.board.layout.posOf(i), lift = this.board.lift[i] || 0;
    if (player === STONE) return { x: p.x, y: this.board.towerTop + lift, z: p.z };
    const f = this.lampPostAt(i), s = this.lamp.post[i];
    // the crook's lantern: 0.11 in from the post (towards the cell centre), 0.21 up
    return { x: f.x - 0.11 * Math.cos(Math.PI / 6), y: f.y + 0.21 * s, z: f.z - 0.11 * Math.sin(Math.PI / 6) };
  }

  // ---- refreshing ------------------------------------------------------------------------------

  // Bring every structure in line with the analysis `an` of the board's cells. With `instant`
  // everything snaps; otherwise new parts grow in (from the cell just placed, `from`, outward).
  refresh(an, instant, from = -1) {
    const b = this.board, n = this.n, N = n * n, cells = b.cells, still = instant || b.reduced;   // still: whole at once, but heard
    this.an = an;
    // Rims on every edge not shared with a piece of the same side.
    for (let i = 0; i < N; i++) {
      const p = cells[i], m = an.masks[i];
      for (let k = 0; k < 6; k++) {
        const s = i * 6 + k;
        const want = p && !(m & (1 << k)) ? 1 : 0;
        if (p && this.rim.p[s] !== p && this.rim.s[s] > 0) { this.rim.s[s] = 0; }   // the owner changed (undo then replay)
        if (p) this.rim.p[s] = p;
        if (this.rim.t[s] !== want || instant) {
          this.rim.t[s] = want;
          if (still) this.rim.s[s] = want;
          this.dirty.add(i);
        }
      }
    }
    // Clumps.
    const wantTri = { [WOOD]: new Uint8Array(N * 2), [STONE]: new Uint8Array(N * 2) };
    for (const t of an.tris) wantTri[t.p][t.id] = 1;
    for (const p of [WOOD, STONE]) {
      const T = this.tri.t[p], S = this.tri.s[p];
      for (let id = 0; id < N * 2; id++) {
        const want = wantTri[p][id];
        if (T[id] === want && !instant) continue;
        if (T[id] !== want && want && !instant) {
          // a new clump: build it a moment after the links reach it
          this.tri.delay[id] = from >= 0 ? 0.18 : 0;
          b.sound(p === WOOD ? 'infill-wood' : 'infill-stone', { delay: 0.2 });
        }
        T[id] = want;
        if (still) { S[id] = want; this.tri.delay[id] = 0; }
        this.dirtyTri.add(id * 2 + (p - 1));
      }
    }
    // Lanterns, and the cranes on groups of three or more.
    this.setLamps(an, instant);
    this.cranes.refresh(an, instant);
    if (instant) this.writeAll();
  }

  // Which lanterns burn: the victory path when there is one, else each side's chain (see analysis.js).
  setLamps(an, instant) {
    const b = this.board, N = this.n * this.n, cells = b.cells;
    const want = new Float32Array(N), order = new Float32Array(N).fill(-1);
    const levels = { [WOOD]: 0, [STONE]: 0 };
    if (this.victory) {
      // The winning path: lanterns burn on all of it, and blaze once the wave has passed. The loser's
      // chain stays lit, dimmed with its pieces.
      const { path, winner, lit } = this.victory;
      path.forEach((c, k) => { want[c] = lit.has(c) ? 1.6 : 1.35; order[c] = k; });
      levels[winner] = LAMPS.WON;
      this.chains[winner] = path;
      const q = 3 - winner, s = an.sides[q];
      levels[q] = Math.min(s.level, LAMPS.THREAT);
      this.chains[q] = s.level >= LAMPS.CHAIN && s.level < LAMPS.WON ? s.chain : [];
      this.chains[q].forEach((c, k) => { if (cells[c] === q) { want[c] = 1; order[c] = k; } });
    } else {
      for (const p of [WOOD, STONE]) {
        const s = an.sides[p];
        levels[p] = s.level;
        // a finished chain (the winning move, before the victory takes over) stays lit
        this.chains[p] = s.level >= LAMPS.CHAIN ? s.chain : [];
        const v = s.level >= LAMPS.THREAT ? 1.35 : 1;
        this.chains[p].forEach((c, k) => { if (cells[c] === p) { want[c] = v; order[c] = k; } });
      }
    }
    this.levels = levels;
    let lit = 0;
    for (let i = 0; i < N; i++) {
      const p = cells[i];
      const t = p ? want[i] : 0;
      const L = this.lamp;
      if (p && L.p[i] !== p) { L.s[i] = 0; L.post[i] = 0; L.level[i] = 0; }
      if (p) L.p[i] = p;
      const on = t > 0 ? 1 : 0, was = L.t[i] > 0 ? 1 : 0;
      if (on !== was || L.levelT[i] !== t || instant) {
        if (on && !was && !instant) { L.delay[i] = 0.05 + 0.07 * Math.max(0, order[i]); lit++; }
        else L.delay[i] = 0;
        L.t[i] = on; L.levelT[i] = t;
        if (instant || b.reduced) { L.s[i] = on; L.post[i] = on; L.level[i] = t; L.delay[i] = 0; }
        this.dirty.add(i);
      }
    }
    if (lit && !instant) b.sound('ignite', { delay: 0.08, count: Math.min(lit, 6) });
    this.placeLights(instant || b.reduced);
  }

  // Spread each side's real lights along its lit chain; the fourth spills toward the bank it lacks.
  placeLights(instant) {
    const b = this.board, L = b.layout, n = this.n;
    for (const p of [WOOD, STONE]) {
      const chain = this.chains[p], level = this.levels[p];
      const mine = this.lights.filter(l => l.p === p);
      // once the game is won, only the winner's lanterns throw real light
      if (this.victory && p !== this.victory.winner) { for (const l of mine) { l.target = 0; l.cell = -1; } continue; }
      const pick = [];
      if (chain.length) for (let k = 0; k < 3; k++) pick.push(chain[Math.min(chain.length - 1, Math.floor((k + 0.5) * chain.length / 3))]);
      mine.forEach((l, k) => {
        if (l.spill) {
          l.target = 0;
          if (level !== LAMPS.THREAT || !chain.length) return;
          // The far bank (or falls) the chain still has to reach, opposite its nearer end.
          const axis = c => (p === WOOD ? c % n : Math.floor(c / n));
          const a = chain[0], z = chain[chain.length - 1];
          const touchesStart = chain.some(c => axis(c) === 0), touchesEnd = chain.some(c => axis(c) === n - 1);
          let toward = !touchesEnd ? 'end' : !touchesStart ? 'start' : null;
          if (!toward) return;
          const end = toward === 'end' ? (axis(a) > axis(z) ? a : z) : (axis(a) < axis(z) ? a : z);
          const r = Math.floor(end / n), c = end % n;
          const q = p === WOOD ? L.pos(r, toward === 'end' ? n - 1 : 0) : L.pos(toward === 'end' ? n - 1 : 0, c);
          const out = b.outward[p === WOOD ? (toward === 'end' ? 'far' : 'near') : (toward === 'end' ? 'down' : 'up')];
          l.pos.set(q.x + out[0] * 0.9, 0.9, q.z + out[1] * 0.9);
          l.target = 1;
          if (instant || l.cur === 0) l.light.position.copy(l.pos);
          return;
        }
        const cell = pick[k] ?? -1;
        l.cell = cell;
        l.target = cell >= 0 ? (level >= LAMPS.WON ? 1.5 : level >= LAMPS.THREAT ? 1.25 : 1) : 0;
        if (cell >= 0) {
          const g = this.glassAt(cell, p);
          l.pos.set(g.x, g.y + 0.25, g.z);
          if (instant || l.cur === 0) l.light.position.copy(l.pos);
        }
        if (instant) l.cur = l.target;
      });
    }
  }

  // ---- victory -----------------------------------------------------------------------------------

  victoryBegin(path, winner) { this.victory = { path, winner, lit: new Set() }; this.cranes.victoryBegin(winner); }
  // The wave reaches a piece on the winning path: gild its rims and light its lantern.
  victoryCell(cell, instant = false) {
    if (!this.victory) return;
    this.victory.lit.add(cell);
    this.cranes.lock(cell, instant);
    this.gild[cell] = instant ? 1 : Math.max(this.gild[cell], 0.001);
    this.dirty.add(cell);
    this.setLamps(this.an, instant);
  }
  clearVictory() {
    this.victory = null;
    this.cranes.clearVictory();
    this.gild.fill(0);
    for (let i = 0; i < this.n * this.n; i++) this.dirty.add(i);
    if (this.an) this.setLamps(this.an, true);
  }

  // ---- writing instances -----------------------------------------------------------------------

  writeAll() {
    const N = this.n * this.n;
    for (let i = 0; i < N; i++) this.writeCell(i);
    for (const p of [WOOD, STONE]) for (let id = 0; id < N * 2; id++) this.writeTri(id, p);
    this.flush();
  }

  writeCell(i) {
    const b = this.board, L = b.layout, p0 = L.posOf(i), lift = b.lift[i] || 0;
    const dim = b.winner && b.cells[i] && b.cells[i] !== b.winner ? b.dim : 1;
    // rims
    for (let k = 0; k < 6; k++) {
      const s = i * 6 + k, v = this.rim.s[s], p = this.rim.p[s];
      for (const q of [WOOD, STONE]) {
        const mesh = this.I.rim[q];
        if (q !== p || v <= 0.001) { mesh.setMatrixAt(s, _zero); continue; }
        const d = this.dirK[k];
        _o.position.set(p0.x + d.x * RIM.d, lift, p0.z + d.z * RIM.d);
        _o.rotation.set(0, Math.atan2(d.x, d.z), 0);
        _o.scale.set(0.5 + 0.5 * v, v, 1);
        _o.updateMatrix();
        mesh.setMatrixAt(s, _o.matrix);
        const g = this.gild[i];
        _c.setRGB(1, 1, 1);
        if (g > 0) _c.lerp(_c2.setHex(GLOW[q]), 0.55 * g).multiplyScalar(1 + 0.45 * g);
        mesh.setColorAt(s, _c.multiplyScalar(dim));
      }
    }
    // lantern
    const lp = this.lamp, p = lp.p[i];
    if (p === WOOD && lp.post[i] > 0.001) {
      const f = this.lampPostAt(i), s = lp.post[i];
      _o.position.set(f.x, f.y, f.z);
      _o.rotation.set(0, -Math.PI / 6, 0);   // the crook reaches in over the deck
      _o.scale.set(1, s, 1);
      _o.updateMatrix();
      this.I.lampPost.setMatrixAt(i, _o.matrix);
      this.I.lampPost.setColorAt(i, _c.setRGB(dim, dim, dim));
    } else this.I.lampPost.setMatrixAt(i, _zero);
    for (const q of [WOOD, STONE]) {
      const mesh = this.I.glass[q];
      const v = lp.s[i];
      if (q !== p || v <= 0.001) { mesh.setMatrixAt(i, _zero); continue; }
      const g = this.glassAt(i, q);
      _o.position.set(g.x, g.y, g.z);
      _o.rotation.set(0, 0, 0);
      const pop = v < 1 ? backOut(v) : 1;
      _o.scale.setScalar(pop * (q === STONE ? 1 : 1));
      _o.updateMatrix();
      mesh.setMatrixAt(i, _o.matrix);
      // brightness follows the level (lit chain, threat, victory) with a slow, faint breath
      const lvl = lp.level[i];
      const breath = 1 + (lvl > 1.05 && lvl < 1.45 ? 0.07 * (b.reduced ? 0 : Math.sin(this.time * 2.1 + i * 0.7)) : 0);
      _c.setHex(LAMP_COLORS[q].glass).multiplyScalar((0.85 + 0.25 * (lvl - 1)) * breath * dim);
      mesh.setColorAt(i, _c);
    }
  }

  writeTri(id, p) {
    const b = this.board, L = b.layout;
    const i = id >> 1, type = id & 1, ring = b.ring, v = this.tri.s[p][id];
    // the Woodsman's two triangle shapes are separate meshes, one slot per cell
    const mesh = p === WOOD ? this.I.tri[WOOD][type] : this.I.tri[STONE], slot = p === WOOD ? i : id;
    if (v <= 0.001) { mesh.setMatrixAt(slot, _zero); return; }
    const cs = type === 0 ? [i, ring[i * 6], ring[i * 6 + 1]] : [i, ring[i * 6 + 1], ring[i * 6 + 2]];
    let x = 0, z = 0, y = 0;
    for (const c of cs) { const q = L.posOf(c); x += q.x / 3; z += q.z / 3; y += (b.lift[c] || 0) / 3; }
    if (p === WOOD) {
      // boarded on the world's plank grid, so never turned; it closes in from its corners, flush (an
      // overshoot would push its boards into the gangways')
      const s = easeOut(v);
      _o.position.set(x, y, z);
      _o.rotation.set(0, 0, 0);
      _o.scale.set(s, 1, s);
    } else {
      _o.position.set(x, 0, z);
      _o.rotation.set(0, type === 0 ? 0 : Math.PI / 3, 0);
      _o.scale.set(1, easeOut(v), 1);
    }
    _o.updateMatrix();
    mesh.setMatrixAt(slot, _o.matrix);
    const dim = b.winner && p !== b.winner ? b.dim : 1;
    mesh.setColorAt(slot, _c.setRGB(dim, dim, dim));
  }

  // Columns that moved: the Woodsman's clump floors over them follow.
  liftTris(cells) {
    if (!this.an) return;
    for (const t of this.an.tris) if (t.p === WOOD && t.cells.some(c => cells.has(c))) this.dirtyTri.add(t.id * 2 + (WOOD - 1));
  }


  flush() {
    for (const m of [this.I.rim[WOOD], this.I.rim[STONE], ...this.I.tri[WOOD], this.I.tri[STONE], this.I.lampPost, this.I.glass[WOOD], this.I.glass[STONE]]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }

  // The loser's structures dim with its pieces.
  redrawAll() { for (let i = 0; i < this.n * this.n; i++) this.dirty.add(i); for (const p of [WOOD, STONE]) for (let id = 0; id < this.n * this.n * 2; id++) this.dirtyTri.add(id * 2 + (p - 1)); }

  // ---- per frame -------------------------------------------------------------------------------

  update(dt, time, lampScale) {
    this.time = time;
    const b = this.board;
    let wrote = false;
    // rims and lanterns
    const step = (cur, target, rate) => (cur < target ? Math.min(target, cur + dt * rate) : Math.max(target, cur - dt * rate));
    const next = new Set();
    for (const i of this.dirty) {
      let moving = false;
      for (let k = 0; k < 6; k++) {
        const s = i * 6 + k, t = this.rim.t[s];
        if (this.rim.s[s] !== t) { this.rim.s[s] = step(this.rim.s[s], t, t > 0 ? 5 : 7); moving = moving || this.rim.s[s] !== t; }
      }
      const lp = this.lamp;
      if (lp.delay[i] > 0) { lp.delay[i] -= dt; moving = true; }
      else {
        const t = lp.t[i];
        // the post rises first, then the lantern catches; going out, the light dies first
        if (t > 0) {
          if (lp.post[i] < 1) { lp.post[i] = step(lp.post[i], 1, 5); moving = true; }
          else if (lp.s[i] < 1) {
            const was = lp.s[i];
            lp.s[i] = step(lp.s[i], 1, 6);
            if (was === 0) b.sparkLamp(i, lp.p[i]);
            moving = true;
          }
        } else {
          if (lp.s[i] > 0) { lp.s[i] = step(lp.s[i], 0, 5); moving = true; }
          else if (lp.post[i] > 0) { lp.post[i] = step(lp.post[i], 0, 4); moving = true; }
        }
        if (lp.level[i] !== lp.levelT[i]) { lp.level[i] = step(lp.level[i], lp.levelT[i], 1.2); moving = true; }
      }
      if (this.gild[i] > 0 && this.gild[i] < 1) { this.gild[i] = step(this.gild[i], 1, 3.5); moving = true; }
      this.writeCell(i);
      wrote = true;
      if (moving) next.add(i);
    }
    this.dirty = next;
    // lanterns at a raised level breathe slowly; keep rewriting their colour
    for (const p of [WOOD, STONE]) if (this.levels[p] >= LAMPS.THREAT) for (const c of this.chains[p]) { this.writeCell(c); wrote = true; }
    // clumps
    const nextT = new Set();
    for (const key of this.dirtyTri) {
      const id = key >> 1, p = (key & 1) + 1;
      if (this.tri.delay[id] > 0) { this.tri.delay[id] -= dt; nextT.add(key); continue; }
      const t = this.tri.t[p][id];
      this.tri.s[p][id] = step(this.tri.s[p][id], t, t > 0 ? 3.2 : 6);
      this.writeTri(id, p);
      wrote = true;
      if (this.tri.s[p][id] !== t) nextT.add(key);
    }
    this.dirtyTri = nextT;
    if (wrote) this.flush();
    // real lights: ease in and out, a faint flicker, scaled to the time of day
    for (const l of this.lights) {
      l.cur = step(l.cur, l.target, 1.5);
      if (l.cur > 0) l.light.position.lerp(l.pos, Math.min(1, dt * 6));
      if (b.reduced) { l.cur = l.target; l.light.position.copy(l.pos); }
      const flick = b.reduced ? 1 : 1 - 0.06 * (0.5 + 0.5 * Math.sin(time * 7.1 + l.pos.x * 3) * Math.sin(time * 3.3 + l.pos.z));
      const pulse = l.spill ? 0.75 + (b.reduced ? 0.1 : 0.25 * Math.sin(time * 1.4)) : 1;
      l.light.intensity = l.cur * flick * pulse * lampScale * (l.spill ? 1.9 : 0.85);
      l.light.distance = l.spill ? 6.5 : (this.levels[l.p] >= LAMPS.THREAT ? 3.6 : 3.0);
    }
    this.cranes.update(dt, time);
  }
}
