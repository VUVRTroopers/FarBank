// A board going up. When the next game is on another size of board, the old one drops away into the river,
// the gorge is laid out afresh at its new size while the camera eases to the new scale, and the new board
// falls into place: its four corners, the borders between them, then its tiles, in a different order each time.
//
// It takes about two seconds from one board to the next. A tap hurries it along, and a player who
// asks for less motion is spared it altogether (main.js, putUpBoard).

import THREE from './three.js';
import { merge, clamp } from './geo.js';
import { WOOD } from './hex.js';
import { WATER_Y } from './world.js';
import { anOrder } from './orders.js';
import { stumbled, safely } from './safely.js';

const LEAVING = 0.5;                     // the old board's time to drop away
const LAYING = 0.6, EASING = 0.9;        // the new gorge spreading over the old one, and the camera easing with it
const SUNK = 4.2;                        // how far down the old board goes: well under the water
const HURRY = 3.5;                       // how much faster it goes once hurried

// Put the parts of a border in order along it and make one geometry of them, noting which vertices belong to
// which of its `count` equal lengths. Any one length can then be drawn, and moved, by itself.
export function inRuns(parts, len, count) {
  const lists = Array.from({ length: count }, () => []), runs = [];
  for (const p of parts) {
    p.computeBoundingBox();
    const x = (p.boundingBox.min.x + p.boundingBox.max.x) / 2;
    lists[clamp(Math.floor((x / len + 0.5) * count), 0, count - 1)].push(p);
  }
  let at = 0;
  for (const list of lists) {
    const n = list.reduce((sum, p) => sum + p.attributes.position.count, 0);
    runs.push([at, n]); at += n;
  }
  return { geo: merge(lists.flat()), runs };
}

const smooth = t => t * t * (3 - 2 * t);
const drawBack = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);   // to a bigger board, once the ground has gone down
const closeIn = t => 1 - (1 - t) ** 3 * (1 + 1.5 * t);                              // to a smaller one, at once
// A heavy thing coming down: it gathers speed, lands at 1, and gives a little.
const fall = u => (u < 0.8 ? 1 - (u / 0.8) ** 2 : 0.05 * Math.sin((u - 0.8) / 0.2 * Math.PI));
// Timber coming down: it bounces, twice.
const bounce = u => { const v = u < 0.5 ? 1 - (u / 0.5) ** 2 : u < 0.8 ? 0.1 * (1 - ((u - 0.65) / 0.15) ** 2) : 0.025 * (1 - ((u - 0.9) / 0.1) ** 2); return Math.max(0, v); };

export class Raising {
  constructor(stage) { this.stage = stage; this.now = null; }

  get busy() { return !!this.now; }

  // Change to a board of size n. `measure` frames the new board once it is there; `laid` is told when the new
  // gorge starts to show. Resolves when the board stands. Asked again on the way, it goes on to the size
  // asked for last, and all who asked are told together.
  to(n, { measure = () => {}, laid = () => {} } = {}) {
    let R = this.now;
    if (R && R.laid && R.n === n) { laid(); return R.standing; }
    if (R && !R.laid) { Object.assign(R, { n, measure, onLaid: laid }); return R.standing; }
    if (R) this.finish();
    R = this.now = { n, measure, onLaid: laid, laid: false, t: 0, pace: 1, moves: [], bits: [], lamps: [], end: LEAVING };
    R.standing = new Promise(done => { R.done = done; });
    this.attempt(() => this.leave());
    return R.standing;
  }

  hurry() { if (this.now) this.now.pace = HURRY; }

  // What is left of it happens at once.
  finish() {
    const R = this.now;
    if (!R) return;
    if (!R.laid) { this.tighten(); R.laid = 'laying'; this.stage.build(R.n); R.measure(); R.onLaid(); }
    this.settle();
  }

  // The stage has been built anew by someone else: forget about it.
  forget() {
    const R = this.now;
    if (!R || R.laid === 'laying') return;
    this.now = null;
    this.stage.pr.dropPicture();
    R.done();
  }

  // It is only a flourish, and a game is waiting for it: if a step of it trips, the board simply stands there.
  attempt(fn) {
    try { fn(); } catch (err) {
      const R = this.now;
      stumbled('The board going up', err);
      try { this.finish(); } catch (again) {
        stumbled('The board going up, at once', again);
        this.now = null;
        this.stage.pr.dropPicture();
        this.stage.build(R.n);
        R.measure();
        R.done();
      }
    }
  }

  // ---- the old board goes ------------------------------------------------------------------------

  leave() {
    const st = this.stage, b = st.board, order = anOrder();
    b.setHover(-1, WOOD, false); b.setHint(-1); b.setLastMove(-1); b.setHeat(null);
    if (b.winner) b.clearVictory();
    this.loosen();
    b.sound('drop-away', { span: LEAVING });
    for (let i = 0; i < b.cells.length; i++) {
      const w = clamp(order(Math.floor(i / b.n), i % b.n, b.n) + (Math.random() - 0.5) * 0.08, 0, 1), p = b.layout.posOf(i);
      if (b.cells[i]) this.move(w * 0.16, 0, () => { if (b.cells[i]) b.remove(i, { fast: true, silent: true }); });
      let wet = false;
      this.move(0.05 + w * 0.2, 0.28, u => {
        b.air.y[i] = -SUNK * u * u;
        if (u >= 1) b.air.w[i] = 0;
        b.writeColumn(i);
        if (!wet && b.air.y[i] < WATER_Y) { wet = true; if (Math.random() < 0.3) this.splash(p.x, p.z, Math.random() < 0.4); }
      });
    }
    for (const bit of this.bits('border')) {
      this.move(0.07 + bit.w * 0.14, 0.32, u => { this.put(bit, -SUNK * u * u); if (u >= 1) this.show(bit, false); });
    }
    this.bits('pier').forEach(bit => {
      if (bit.lamp) bit.lamp.base = 0;
      this.move(0.12 + bit.k * 0.03, 0.34, u => { this.put(bit, -(SUNK + 1.4) * u * u); if (u >= 1) this.show(bit, false); }, () => { if (!bit.late) this.splash(bit.x, bit.z, true); });
    });
    for (const { pole } of b.banners) this.move(0.05, 0.3, u => { pole.position.y = -SUNK * u * u; if (u >= 1) pole.scale.setScalar(0); });
    // whoever was up on the board celebrating is back at work before it goes from under them
    this.move(0.08, 0, () => { for (const who of [st.cast.wood, st.cast.stone]) if (who.mode !== 'idle') who.goHome(); });
  }

  // ---- the gorge is laid out afresh, and the new board comes down -----------------------------------

  lay() {
    const R = this.now, st = this.stage, cam = st.camera, yaw = st.camYaw, before = st.n;
    const was = { l: cam.left, r: cam.right, b: cam.bottom, t: cam.top, view: { ...st.view } };
    this.tighten();
    st.pr.keepPicture();
    R.laid = 'laying';                   // (so that build() knows it is us)
    st.build(R.n);
    R.measure();
    R.laid = true;
    R.moves = []; R.t = 0; R.was = was;
    R.ends = { s: st.base.s, x: st.base.cx - st.base.scx * st.base.s, y: st.base.cy - (st.cssH - st.base.scy) * st.base.s };
    // the camera starts from the old board's scale and eases to the new one's
    const to = st.base, H = st.cssH;
    let reach = 1;
    const look = (s, x, y) => { for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const g = st.groundAtView(x + i * st.cssW * s, y + j * H * s); reach = Math.max(reach, Math.hypot((g.x * 0.866 + g.z * 0.5) * 0.6, g.z * 0.866 - g.x * 0.5)); } };
    look(to.s, to.cx - to.scx * to.s, to.cy - (H - to.scy) * to.s);
    if (!st.turn && yaw === st.camYaw) {
      const v = was.view;
      st.base = { ...to, s: v.s, cx: v.x + to.scx * v.s, cy: v.y + (H - to.scy) * v.s };
      st.baseTween = { from: { ...st.base }, to, t: 0, dur: EASING, ease: to.s > v.s ? drawBack : closeIn };
      st.applyView();
      look(v.s, v.x, v.y);
    }
    st.pr.post.uniforms.patches.value.set(st.board.n > 9 ? 2.1 : 1.6, reach, Math.random() * 50);
    // The river looks the same in both, so it begins with the banks of whichever gorge is the narrower.
    const banks = 0.92 / 1.3 * (Math.min(R.n, before) * 0.433 - 0.5) / reach;
    this.move(0, LAYING, u => { st.pr.post.uniforms.laid.value = Math.min(banks + (1 - banks) * u, 0.999); });
    this.move(EASING + 0.05, 0, () => st.pr.dropPicture());      // once the camera is still: what it closed in on is all new
    this.raise();
    R.onLaid();
  }

  raise() {
    const st = this.stage, b = st.board, n = b.n, order = anOrder();
    this.loosen();
    for (const bit of this.now.bits) this.show(bit, false);
    b.air.w.fill(0);
    for (let i = 0; i < b.cells.length; i++) b.writeColumn(i);
    b.sound('lay-out', { span: LAYING });

    // the corners, one after another round the board
    const first = Math.floor(Math.random() * 4), way = Math.random() < 0.5 ? 1 : 3;
    this.bits('pier').forEach(bit => {
      const turn = ((bit.k - first) * way + 12) % 4;
      const lamp = bit.lamp, glow = lamp && lamp.base;
      if (lamp) lamp.base = 0;
      this.move(0.04 + turn * 0.07 + (bit.late ? 0.08 : 0), 0.28, u => { this.show(bit, true); this.put(bit, fall(u) * 3, bit.stretch ? 0.12 + 0.88 * Math.min(1, u / 0.8) ** 3 : 1); }, null, () => {
        if (bit.late) { if (lamp) { lamp.base = glow; lamp.flare = 1.4; } return; }
        b.sound('pier', { k: turn });
        b.dust(bit.x, bit.z, 12, 0x9a958c, true);
        b.shake = Math.max(b.shake || 0, 0.11);
        this.splash(bit.x, bit.z, true);
      });
      if (lamp) this.now.lamps.push([lamp, glow]);
    });

    // the borders, from corner to corner: the Woodsman's timber and the Mason's stone, each as they build
    const meet = Math.random() < 0.5, back = Math.random() < 0.5;
    for (const bit of this.bits('border')) {
      const w = meet ? 1 - Math.abs(2 * bit.w - 1) : back ? 1 - bit.w : bit.w, wood = bit.player === WOOD;
      this.move(0.24 + w * 0.32 + (bit.late ? 0.07 : 0), wood ? 0.34 : 0.28, u => {
        this.show(bit, true);
        this.put(bit, wood ? bounce(u) * 1.7 : fall(u) * (bit.late ? 1.5 : 2.2), bit.stretch ? 0.12 + 0.88 * Math.min(1, u / 0.8) ** 3 : 1);
      }, null, () => {
        if (!bit.late) b.sound(wood ? 'bank-wood' : 'bank-stone', { up: 0.9 + 0.4 * w });
        b.dust(bit.x, bit.z, wood ? 3 : 4, wood ? 0x9a7a5a : 0x9a958c);
      }, wood ? 0.5 : 0.8);
    }

    // the tiles
    const span = 0.32 + n * 0.024, from = 0.36;
    for (let i = 0; i < b.cells.length; i++) {
      const w = clamp(order(Math.floor(i / n), i % n, n) + (Math.random() - 0.5) * 0.07, 0, 1), p = b.layout.posOf(i), high = 2.3 + Math.random() * 0.5;
      this.move(from + w * span, 0.28, u => {
        b.air.y[i] = high * (1 - u * u);
        b.air.w[i] = smooth(Math.min(1, u / 0.22 + 0.25));
        b.air.h[i] = 0.06 + 0.94 * u ** 4;           // a slab as it falls, a column by the time it lands
        b.writeColumn(i);
      }, null, () => {
        b.kick(i, -0.42);
        b.sound('tile', { up: 0.86 + 0.5 * w });
        if (Math.random() < 0.3) b.dust(p.x, p.z, 2, 0x9a8f7c);
      }, 1);
    }

    // and the banners planted along the far borders
    b.banners.forEach(({ pole }, k) => {
      pole.scale.setScalar(0);
      this.move(from + 0.12 + span * 0.5 + (k % 3) * 0.07, 0.3, u => { pole.scale.setScalar(1); pole.position.y = bounce(u) * 1.6; });
    });
    this.now.end = from + span + 0.29;
  }

  // The whole of it stands: put the borders back in one piece and let go of everything.
  settle() {
    const R = this.now, st = this.stage;
    this.now = null;
    this.tighten(R);
    st.pr.dropPicture();
    R.done();
  }

  // ---- taking a board apart and putting it back together -----------------------------------------------

  // Its columns come loose, its borders come apart into lengths, and the river shows underneath.
  loosen() {
    const R = this.now, st = this.stage, b = st.board;
    R.bits = []; R.lamps = [];
    b.fly(true);
    st.showLabels(st.labelsOn);
    if (st.world.underWater) st.world.underWater.visible = true;
    for (const side of b.borders) {
      const [m] = side.whole, cos = Math.cos(m.rotation.y), sin = Math.sin(m.rotation.y);
      const add = (geos, mat, x, o) => {
        const meshes = geos.map(geo => {
          const mesh = new THREE.Mesh(geo, mat);
          mesh.position.copy(m.position); mesh.rotation.copy(m.rotation);
          mesh.castShadow = mesh.receiveShadow = true;
          b.root.add(mesh);
          return mesh;
        });
        R.bits.push({ kind: 'border', player: side.player, meshes, own: true, x: m.position.x + x * cos, z: m.position.z - x * sin, w: x / side.len + 0.5, ...o });
      };
      side.runs.forEach(([start, count], k) => {
        const x0 = side.len * (k / side.lengths - 0.5), x1 = side.len * ((k + 1) / side.lengths - 0.5), x = (x0 + x1) / 2;
        // the whole border's own vertices, only those of this length
        const part = new THREE.BufferGeometry();
        for (const [name, a] of Object.entries(m.geometry.attributes)) part.setAttribute(name, a);
        part.boundingSphere = m.geometry.boundingSphere;
        part.setDrawRange(start, count);
        add([part], m.material, x, { late: !!side.stretch, lent: true });
        if (side.stretch) add(side.stretch(x0, x1), b.mat.masonry, x, { stretch: side.top });
      });
      for (const whole of side.whole) whole.visible = false;
    }
    b.piers.forEach((p, k) => {
      R.bits.push({ kind: 'pier', k, meshes: [p.shaft], x: p.x, z: p.z, stretch: p.top });
      R.bits.push({ kind: 'pier', k, meshes: p.crown, x: p.x, z: p.z, late: true, lamp: p.lamp });
    });
  }

  // Everything back in its place, whatever it was doing.
  tighten(R = this.now) {
    const st = this.stage, b = st.board;
    for (const bit of R.bits) {
      if (bit.own) for (const m of bit.meshes) {
        b.root.remove(m);
        if (bit.lent) for (const name of Object.keys(m.geometry.attributes)) m.geometry.deleteAttribute(name);   // the whole border still needs them
        m.geometry.dispose();
      }
      else { this.show(bit, true); this.put(bit, 0); }
    }
    for (const [lamp, glow] of R.lamps) lamp.base = glow;
    for (const side of b.borders) for (const m of side.whole) m.visible = true;
    for (const { pole } of b.banners) { pole.scale.setScalar(1); pole.position.y = 0; }
    if (st.world.underWater) st.world.underWater.visible = false;
    b.fly(false);
    st.showLabels(st.labelsOn);
    R.bits = []; R.lamps = []; R.moves = [];
  }

  bits(kind) { return this.now.bits.filter(b => b.kind === kind); }
  show(bit, on) { for (const m of bit.meshes) m.visible = on; }
  // Hold a bit `up` above its place. One that reaches down to the river (stretch: the height of its top) has only
  // `long` of its length, its top staying put.
  put(bit, up, long = 1) {
    for (const m of bit.meshes) { m.scale.y = long; m.position.y = up + (bit.stretch ? bit.stretch * (1 - long) : 0); }
  }

  splash(x, z, ring) {
    safely('A splash', () => {
      const F = this.stage.fauna;
      F.splash(x + (Math.random() - 0.5) * 0.5, z + (Math.random() - 0.5) * 0.5, ring ? 6 : 3, 0.9);
      if (ring) { F.ripple(x, z, 0.7); this.stage.board.sound('drop-in', { pan: F.pan(x, WATER_Y, z) }); }
    });
  }

  // ---- time --------------------------------------------------------------------------------------------

  // After `delay`, call step(0..1) every frame for `dur`, `then` when it is done, and `land` as it touches down
  // (`touch` of the way through).
  move(delay, dur, step, then = null, land = null, touch = 0.8) { this.now.moves.push({ t0: delay, dur, step, then, land, touch }); }

  step(dt, real = dt) { if (this.now) this.attempt(() => this.advance(dt, real)); }

  // A game is waiting, so it keeps to real time on a slow machine too (`dt` is held to a twentieth of a
  // second, for everything else): only the wait while the new gorge was made is not counted.
  advance(dt, real) {
    const R = this.now, by = (R.fresh ? Math.min(real, 1 / 60) : Math.min(real, 0.15)) * R.pace;
    R.fresh = false;
    R.t += by;
    const view = this.stage.baseTween;
    if (view && view.ease) view.t += by - dt;             // the camera keeps up with it
    const moving = R.moves;
    R.moves = [];
    let flown = false;
    for (const m of moving) {
      if (R.t < m.t0) { R.moves.push(m); continue; }
      const u = m.dur ? Math.min(1, (R.t - m.t0) / m.dur) : 1;
      m.step(u);
      flown = true;
      if (m.land && u >= m.touch) { m.land(); m.land = null; }
      if (u < 1) R.moves.push(m); else if (m.then) m.then();
    }
    if (flown) this.stage.board.columns.instanceMatrix.needsUpdate = true;
    if (R.t < R.end) return;
    if (!R.laid) { this.lay(); R.fresh = true; }
    else if (!R.moves.length) { this.stage.board.sound('board-stands'); this.settle(); }
  }

  // Once the camera is where it will be this frame: where the old picture lies in the new one.
  frame() {
    const R = this.now, st = this.stage, U = st.pr.post.uniforms;
    if (!R || !R.was || !U.tWas.value) return;
    const cam = st.camera, o = R.was, w = o.r - o.l, h = o.t - o.b;
    U.was.value.set((cam.right - cam.left) / w, (cam.top - cam.bottom) / h, (cam.left - o.l) / w, (cam.bottom - o.b) / h);
    const e = R.ends, W = st.cssW * e.s, H = st.cssH * e.s;
    U.ends.value.set((cam.right - cam.left) / W, (cam.top - cam.bottom) / H, (cam.left - e.x) / W, (cam.bottom - e.y) / H);
    const g = st.groundAtView(cam.left, cam.bottom), gx = st.groundAtView(cam.right, cam.bottom), gy = st.groundAtView(cam.left, cam.top);
    U.ground.value.set(g.x, g.z); U.groundX.value.set(gx.x - g.x, gx.z - g.z); U.groundY.value.set(gy.x - g.x, gy.z - g.z);
  }
}
