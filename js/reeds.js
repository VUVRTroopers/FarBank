// The reeds along the water's edge: beds of cattails, reeds and sedge with a few lily pads, drawn and
// swayed. Where they stand is decided afresh for every game (reedplan.js); what lives in them is the
// creatures' business (fauna.js).
//
// Every shoot is a small clump on a spring of its own. The breeze comes over the water in slow gusts and
// leans them one after another; a hand, a pebble or a duck parts them, and they swing past upright and
// settle, each in its own time. The bending itself is done as they are drawn, so it costs next to nothing.

import THREE from './three.js';
import { part, merge, box, clamp } from './geo.js';
import { WATER_Y } from './world.js';
import { BEND, REED_TALL as TALL } from './pixel.js';
import { ReedPlan, Shallows } from './reedplan.js';

const rand = (a, b) => a + Math.random() * (b - a);
const pick = list => list[Math.floor(Math.random() * list.length)];
const TAU = Math.PI * 2;
const STEP = 0.14;                       // the shallows' grid spacing
const MOST = 7;                          // beds, however often the view turns

// ---- shapes ------------------------------------------------------------------------------------------

// A blade or a stem: three-sided, tapering, and curving over towards its tip.
function blade({ x, z, a, h, lean, curl, w, tip, color }) {
  const g = new THREE.BufferGeometry(), pos = [], rings = [], N = 3;
  let px = x, py = -0.03, pz = z;
  for (let i = 0; i <= N; i++) {
    const u = i / N, th = lean + curl * u * u, r = (w + (tip - w) * u) * 0.6;
    rings.push([0, 1, 2].map(k => { const b = a + (k * TAU) / 3; return [px + Math.sin(b) * r, py, pz + Math.cos(b) * r]; }));
    px += Math.sin(a) * Math.sin(th) * (h / N); pz += Math.cos(a) * Math.sin(th) * (h / N); py += Math.cos(th) * (h / N);
  }
  for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) {
    const p = rings[i][k], q = rings[i][(k + 1) % 3], r = rings[i + 1][k], s = rings[i + 1][(k + 1) % 3];
    pos.push(...p, ...q, ...r, ...q, ...s, ...r);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.computeVertexNormals();
  const end = rings[N].reduce((m, p) => [m[0] + p[0] / 3, m[1] + p[1] / 3, m[2] + p[2] / 3], [0, 0, 0]);
  return { geo: part(g, { color }), end };
}

const GREEN = [0x74b552, 0x5fa046, 0x8cc65e, 0x7dbb56];
const STRAW = [0xc9c270, 0xb4b862];
function clump(kind) {
  const P = [], put = o => { const b = blade(o); P.push(b.geo); return b.end; };
  const leaf = () => (Math.random() < 0.1 ? pick(STRAW) : pick(GREEN));
  if (kind === 'sedge') {                                // a low tussock, arching over
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + rand(-0.3, 0.3); put({ x: Math.sin(a) * 0.015, z: Math.cos(a) * 0.015, a, h: rand(0.36, 0.56), lean: rand(0.1, 0.35), curl: rand(0.5, 1.1), w: 0.05, tip: 0.018, color: leaf() }); }
    return merge(P);
  }
  const n = kind === 'cattail' ? 6 : 7;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + rand(-0.4, 0.4), d = rand(0.005, 0.04);
    put({ x: Math.sin(a) * d, z: Math.cos(a) * d, a, h: TALL * rand(0.62, 1), lean: rand(0.02, 0.13), curl: rand(0.08, 0.5), w: 0.056, tip: 0.018, color: leaf() });
  }
  if (kind === 'cattail') for (let i = 0; i < 1 + (Math.random() < 0.5 ? 1 : 0); i++) {
    const a = rand(0, TAU), d = rand(0, 0.03), lean = rand(0.02, 0.12), h = TALL * rand(0.84, 1.06);
    const [x, y, z] = put({ x: Math.sin(a) * d, z: Math.cos(a) * d, a, h, lean, curl: 0, w: 0.032, tip: 0.026, color: 0x94b85a });
    const rot = [Math.cos(a) * lean, 0, -Math.sin(a) * lean], up = k => [x + Math.sin(a) * Math.sin(lean) * k, y + k, z + Math.cos(a) * Math.sin(lean) * k];
    P.push(part(box(0.058, 0.14, 0.058), { color: pick([0x7a4a28, 0x6a4024, 0x8a5830]), at: up(-0.03), rot }));
    P.push(part(box(0.024, 0.07, 0.024), { color: 0xcbb878, at: up(0.07), rot }));
  }
  if (kind === 'reed') for (let i = 0; i < (Math.random() < 0.5 ? 1 : 0); i++) {     // a feathery head, nodding to one side
    const a = rand(0, TAU), [x, y, z] = put({ x: 0, z: 0, a, h: TALL * rand(0.92, 1.08), lean: 0.06, curl: 0.35, w: 0.03, tip: 0.02, color: 0x98b45a });
    P.push(part(box(0.05, 0.14, 0.036), { color: 0xcdb27c, at: [x + Math.sin(a) * 0.018, y + 0.012, z + Math.cos(a) * 0.018], rot: [Math.cos(a) * 0.6, 0, -Math.sin(a) * 0.6] }));
  }
  return merge(P);
}

// A lily pad: a flat round leaf with its notch, one unit across; and its flower.
function padShape() {
  const g = new THREE.BufferGeometry(), pos = [], n = 9;
  const P = i => { const a = 0.32 + (i / n) * (TAU - 0.64); return [Math.sin(a), 0, Math.cos(a)]; };
  for (let i = 0; i < n; i++) pos.push(0, 0, 0, ...P(i), ...P(i + 1));
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.computeVertexNormals();
  const out = part(g, { color: 0x5fae48 }), c = out.attributes.color;
  for (let i = 0; i < c.count; i++) if (i % 3 === 0) c.setXYZ(i, c.getX(i) * 1.5, c.getY(i) * 1.35, c.getZ(i) * 1.3);   // paler at the heart
  return out;
}
function flowerShape() {
  const P = [part(box(0.04, 0.04, 0.04), { color: 0xf0c64a, at: [0, 0.028, 0] })];
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; P.push(part(box(0.042, 0.016, 0.07), { color: i % 2 ? 0xf7e4ea : 0xf0c8d6, at: [Math.sin(a) * 0.046, 0.024, Math.cos(a) * 0.046], rot: [-0.55, a, 0] })); }
  return merge(P);
}

// Bend each clump as it is drawn (pixel.js says how); its feet, down in the water, are darker than its head in
// the light.
const BEGIN = `#include <begin_vertex>\n${BEND.replace(/\bp\./g, 'transformed.')}`;
function bending(material, tint) {
  material.onBeforeCompile = sh => {
    sh.vertexShader = 'attribute vec2 bend;\n' + sh.vertexShader.replace('#include <begin_vertex>', BEGIN);
    if (tint) sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n  vColor.rgb *= mix(0.5, 1.12, smoothstep(0.0, 0.5, position.y));');
  };
  material.customProgramCacheKey = () => (tint ? 'reeds' : 'reeds-shadow');
  return material;
}

// ---- the beds ------------------------------------------------------------------------------------------

export class ReedBeds {
  constructor(fauna) {
    this.f = fauna; this.stage = fauna.stage;
    this.root = new THREE.Group();
    this.root.name = 'reeds';
    fauna.root.add(this.root);
    this.mat = fauna.world.lit(bending(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }), true));   // seen after dark, as the board is
    this.padMat = fauna.world.lit(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
    this.shade = bending(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), false);
    this.shapes = ['cattail', 'cattail', 'cattail', 'reed', 'reed', 'reed', 'sedge', 'sedge'].map(kind => ({ kind, geo: clump(kind) }));
    this.pad = padShape(); this.flower = flowerShape();
    this.beds = []; this.plan = null; this.version = 0;
    this.had = 0; this.time = rand(0, 60); this.look = ''; this.lookT = 0; this.reset = 0;
  }

  // A new board: everything afresh, once it is in view (update).
  build() { this.clear(); this.plan = null; this.water = null; this.reset = 0; this.had = 0; this.look = ''; this.lookT = 0; }
  clear() {
    for (const m of [...this.root.children]) { this.root.remove(m); if (m.userData.own) m.geometry.dispose(); m.dispose && m.dispose(); }
    this.beds = []; this.sets = []; this.version++;
  }

  // ---- where they may stand ------------------------------------------------------------------------------

  // The shallows round the board: how far each point of the water is from the shore, and whether anything
  // tall could stand there without hiding a cell.
  shallows() {
    if (this.water) return this.water;
    const f = this.f, w = f.world, half = w.layout.half, R = half * 1.8 + 9, e = w.extent;
    const X0 = Math.max(e.X0, -R), Z0 = Math.max(e.Z0, -R), nx = Math.ceil((Math.min(e.X1, R) - X0) / STEP), nz = Math.ceil((Math.min(e.Z1, R) - Z0) / STEP);
    const S = this.water = new Shallows({ nx, nz, X0, Z0, step: STEP }), d = S.shore, falls = w.fallPoints && w.fallPoints.upper;
    for (let k = 0; k < d.length; k++) {
      const x = S.x(k), z = S.z(k);
      if (z > w.zEsc(x) || -w.info(x, z).dU > w.Lup - 0.2 || !f.wetAt(x, z)) continue;
      d[k] = 9;
    }
    // distance to the nearest point that is not water, in two sweeps
    const D = STEP, Q = STEP * Math.SQRT2, at = (i, j) => (i < 0 || j < 0 || i >= nx || j >= nz ? 9 : d[j * nx + i]);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; if (d[k]) d[k] = Math.min(d[k], at(i - 1, j) + D, at(i, j - 1) + D, at(i - 1, j - 1) + Q, at(i + 1, j - 1) + Q); }
    for (let j = nz - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) { const k = j * nx + i; if (d[k]) d[k] = Math.min(d[k], at(i + 1, j) + D, at(i, j + 1) + D, at(i + 1, j + 1) + Q, at(i - 1, j + 1) + Q); }
    const rocks = (w.avoid || []).filter(([x, z]) => w.heightAt(x, z) < WATER_Y + 0.3);
    for (let k = 0; k < d.length; k++) {
      if (!d[k] || d[k] > 1.2) continue;
      const x = S.x(k), z = S.z(k);
      if (z > w.zEsc(x) - 1.5) continue;                                             // the current is too quick by the brink
      if (falls && Math.hypot(x - falls.x, z - falls.z) < 1.75) continue;            // and the water too wild under the falls
      if (rocks.some(([a, b, r]) => Math.hypot(a - x, b - z) < r + 0.06)) continue;
      const at = w.info(x, z);
      if (Math.min(at.tN, at.tF) > 0.3 && Math.max(-at.dU, -at.dD) < 1.3) S.wall[k] = 1;
      if (w.clearOfBoard(x, WATER_Y, z, 0.45, 0.14, 0.6)) S.open[k] = w.clearOfBoard(x, WATER_Y, z, 0.95, 0.16, 0.6) ? 2 : 1;   // 2: room for the tallest
    }
    return S;
  }

  // Can the player see the water at (x, z), in the view as it is: on screen, clear of the panels, with neither
  // cliff nor board between?
  seen(x, z) {
    const f = this.f, w = f.world;
    if (!f.inView(x, WATER_Y, z, 0.45, 10)) return false;
    const foot = f.screen(x, WATER_Y, z, true), head = f.screen(x, WATER_Y + 0.6, z, true);
    for (const c of this.stage.cards) if (foot.x > c.left - 14 && foot.x < c.right + 14 && head.y < c.bottom + 6 && foot.y > c.top) return false;
    const e = this.stage.camera.matrixWorld.elements, dx = e[8], dy = e[9], dz = e[10];
    for (let s = 0.25; s < 14; s += 0.25) {
      const y = WATER_Y + 0.12 + dy * s, px = x + dx * s, pz = z + dz * s;
      if (y > 6) break;
      if (w.heightAt(px, pz) > y) return false;
      if (y < 0.45) { const i = w.info(px, pz); if (Math.min(i.tN, i.tF) > -0.4 && Math.min(i.dU, i.dD) > -0.6) return false; }   // the board and its walls
    }
    return true;
  }
  survey() {
    const S = this.shallows();
    for (let k = 0; k < S.view.length; k++) S.view[k] = S.open[k] && S.shore[k] < 0.7 && this.seen(S.x(k), S.z(k)) ? 1 : 0;
    return S;
  }

  // ---- growing --------------------------------------------------------------------------------------------

  // Beds for the shore in view: all of them for a new game, or a few more where the view has turned to a
  // part of the river that has none.
  plant() {
    const S = this.survey();
    if (!this.plan) this.plan = new ReedPlan(S, Math.floor(Math.random() * 1e9));
    const made = this.plan.grow(Math.min(this.plan.room(), MOST - this.beds.length + this.beds.filter(b => { const k = S.at(b.x, b.z); return k >= 0 && S.view[k]; }).length));
    if (!made.length) return;
    const quick = this.stage.reduced;
    for (const b of made) {
      const wait = rand(0, 0.5), n = b.shoots.length;
      const order = [...b.shoots].sort((p, q) => q.tall - p.tall);
      b.shoots.forEach((s, i) => Object.assign(s, { bed: b, wait: quick ? 0 : wait + i * 0.07, up: 0, bx: 0, bz: 0, vx: 0, vz: 0, hz: rand(0.85, 1.15), size: (s.kind === 'sedge' ? 0.85 : 1) * s.tall * 1.05, note: Math.min(6, Math.round((order.indexOf(s) * 5) / Math.max(4, n - 1))) }));
      b.pads.forEach((p, i) => Object.assign(p, { bed: b, wait: quick ? 0 : wait + 0.5 + i * 0.12, up: 0 }));
      b.last = null;
      this.beds.push(b);
    }
    this.draw();
  }

  // Lay the beds out for drawing: one instanced mesh for each shape of clump, one for the pads.
  draw() {
    const { beds } = this;
    this.clear();
    this.beds = beds;
    const sets = this.shapes.map(s => ({ ...s, list: [] }));
    for (const b of beds) for (const s of b.shoots) { s.shape ??= pick(sets.map((q, i) => (q.kind === s.kind ? i : -1)).filter(i => i >= 0)); sets[s.shape].list.push(s); }
    const c = new THREE.Color();
    for (const q of sets) {
      if (!q.list.length) continue;
      const geo = q.geo.clone(), m = new THREE.InstancedMesh(geo, this.mat, q.list.length);
      q.bend = new THREE.InstancedBufferAttribute(new Float32Array(q.list.length * 2), 2);
      q.bend.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('bend', q.bend);
      m.customDepthMaterial = this.shade;
      m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
      m.layers.set(1); m.layers.enable(3);                 // soft, to the outline pass: leaves this fine would be all outline
      m.userData = { tap: 'reeds', own: true };
      q.list.forEach((s, i) => m.setColorAt(i, c.setRGB(0.86 + 0.3 * s.tint, 0.92 + 0.12 * s.tint, 0.88 + 0.1 * (1 - s.tint))));
      q.mesh = m; q.fresh = true; this.root.add(m); this.sets.push(q);
    }
    const pads = beds.flatMap(b => b.pads);
    for (const [geo, list, flower] of [[this.pad, pads, false], [this.flower, pads.filter(p => p.flower), true]]) {
      if (!list.length) continue;
      const m = new THREE.InstancedMesh(geo, this.padMat, list.length);
      m.receiveShadow = true; m.frustumCulled = false; m.layers.set(1); m.layers.enable(3); m.userData.tap = 'reeds';
      if (!flower) list.forEach((p, i) => m.setColorAt(i, c.setRGB(0.85 + 0.35 * ((i * 0.37) % 1), 0.92 + 0.16 * ((i * 0.61) % 1), 0.9)));
      this.root.add(m); this.sets.push({ mesh: m, list, pad: true, flower, fresh: true });
    }
  }

  // How far the game has come, for the young shoots: 0 on an empty board, 1 when it is about half full.
  ripe() { const c = this.stage.board.cells; let k = 0; for (const v of c) if (v) k++; return { k, u: clamp(k / (c.length * 0.45), 0, 1) }; }

  update(dt) {
    const st = this.stage, quick = st.reduced;
    this.time += dt;
    this.lookT -= dt;
    const { k, u } = this.ripe();
    // the board has been cleared for a new game: the old beds go down, and new ones come up elsewhere
    if (this.plan && !this.reset && this.had >= 2 && k === 0) this.reset = 1.1;
    this.had = k;
    if (this.reset) { this.reset -= dt; if (this.reset <= 0 || quick) { this.clear(); this.plan = null; this.reset = 0; this.look = ''; this.lookT = 0; } }
    if (this.lookT <= 0 && !this.reset && !st.turn && !st.baseTween && !st.zoomed) {
      this.lookT = 1.2;
      const b = st.base, look = `${st.camYaw}:${b.s.toFixed(4)}:${st.cssW}x${st.cssH}`;
      if (look !== this.look) { this.look = look; this.plant(); }
    }
    this.sway(dt, u, quick);
  }

  // One frame: shoots coming up (or going down), and every clump on its spring.
  sway(dt, ripe, quick) {
    const t = this.time, gust = quick ? 0 : Math.max(0, Math.sin(t * 0.31) * Math.sin(t * 0.13 + 1)) ** 2, w = 0.035 + 0.11 * gust, night = this.f.daypart() === 'night';
    for (const q of this.sets || []) {
      let moved = q.fresh;
      const m = q.mesh;
      q.list.forEach((s, i) => {
        const want = this.reset ? 0 : q.flower ? (night ? 0.45 : 1) : 1;                  // the flowers close for the night
        if (ripe + 1e-6 >= s.birth || s.up > 0) {
          if (s.wait > 0) s.wait -= dt;
          else {
            const key = q.flower ? 'bloom' : 'up', now = s[key] ?? 0;
            if (Math.abs(now - want) > 0.002) { s[key] = quick ? want : now + clamp(want - now, -dt * 1.3, dt * (s.birth && !q.pad && !this.reset ? 0.28 : 0.8)); moved = true; s.moving = true; }
          }
        }
        if (q.fresh || s.moving) {
          const e = q.flower ? (s.bloom ?? 0) * Math.min(1, s.up) : 1 - (1 - s.up) ** 3;
          _p.set(s.x, WATER_Y + (q.pad ? 0.012 : -0.012), s.z);
          _q.setFromAxisAngle(UP, s.turn);
          const wide = q.pad ? (q.flower ? 1 : s.r) * e : e > 0 ? s.size * (0.5 + 0.5 * e) : 0;
          _s.set(wide + 1e-4, (q.flower ? e : q.pad ? 1 : s.size * e) + 1e-4, wide + 1e-4);
          m.setMatrixAt(i, _m.compose(_p, _q, _s));
          s.moving = false;
        }
        if (q.pad || quick) return;
        const lag = (s.x + s.z) * 1.6;
        const wx = w * (0.55 + 0.45 * Math.sin(t * 1.3 * s.hz - lag * 2)), wz = w * 0.5 * Math.sin(t * 0.9 * s.hz - lag * 1.4), K = 150 * s.hz, D = 4.2;
        for (let left = Math.min(dt, 0.06); left > 0; left -= 0.016) {
          const h = Math.min(left, 0.016);
          s.vx += ((wx - s.bx) * K - s.vx * D) * h; s.vz += ((wz - s.bz) * K - s.vz * D) * h;
          s.bx += s.vx * h; s.bz += s.vz * h;
        }
        const over = Math.hypot(s.bx, s.bz); if (over > 0.75) { s.bx *= 0.75 / over; s.bz *= 0.75 / over; }
        q.bend.array[i * 2] = s.bx; q.bend.array[i * 2 + 1] = s.bz;
      });
      if (q.bend) q.bend.needsUpdate = true;
      if (moved) { m.instanceMatrix.needsUpdate = true; m.boundingSphere = null; q.fresh = false; }
    }
  }

  // ---- finding and touching them -----------------------------------------------------------------------

  standing(b) { return b.shoots.filter(s => s.up > 0.3); }
  // The bed with a shoot within `reach` of (x, z), or null.
  near(x, z, reach) {
    let best = null, bd = reach;
    for (const b of this.beds) for (const s of b.shoots) { if (s.up < 0.3) continue; const d = Math.hypot(s.x - x, s.z - z); if (d < bd) { bd = d; best = b; } }
    return best;
  }
  // The bed under a point on the screen: reeds are thin things to hit, so near one will do.
  under(px, py) {
    const st = this.stage, r = Math.max(13, 0.13 / st.view.s);
    let best = null, bd = 1;
    for (const b of this.beds) for (const s of b.shoots) {
      if (s.up < 0.3) continue;
      const q = st.toScreen(s.x, WATER_Y + TALL * s.size * 0.5, s.z), h = (TALL * s.size * 0.45) / st.view.s;
      const d = Math.hypot(q.x - px, Math.max(0, Math.abs(q.y - py) - h * 0.7)) / r;
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }

  // Something pushes in among them at (x, z): they lean away from it, the nearest most and first.
  nudge(bed, x, z, power = 1) {
    if (this.stage.reduced) return;
    bed.shoots.map(s => ({ s, dx: s.x - x, dz: s.z - z, d: Math.hypot(s.x - x, s.z - z) })).filter(o => o.d < 1).sort((a, c) => a.d - c.d).forEach(({ s, dx, dz, d }, i) => {
      const v = (power * 9.5) / (1 + d * 4), a = d < 0.03 ? rand(0, TAU) : Math.atan2(dx, dz) + rand(-0.25, 0.25);
      this.f.later(i * 0.045, () => { s.vx += Math.sin(a) * v; s.vz += Math.cos(a) * v; });
    });
  }
}

const UP = new THREE.Vector3(0, 1, 0), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4();
