// The way a ladder runs (ladders.js), drawn on the board for a hint: a peg in each side's colour, one after the
// other in the order they would be built, up to the piece that takes the runner home, ringed in gold, or a cross
// where it runs out. Then, now and again, a ripple goes along them the same way. With reduced motion they are
// simply there.

import THREE from './three.js';
import { box, cyl, part, merge, HEX_R, clamp } from './geo.js';
import { WOOD, STONE, EMPTY } from './hex.js';

const BEAT = 0.17, FIRST = 0.3, POP = 0.26, AGAIN = 3.6;
const _o = new THREE.Object3D();
const settle = t => { const s = 1.6; t = clamp(t, 0, 1) - 1; return t * t * ((s + 1) * t + s) + 1; };

export class Trail {
  constructor(board) {
    this.board = board;
    this.shown = null;                 // { list: [{ cell, p }], ring, cross, t }
    const most = board.n * 4, flat = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
    const many = (geometry, material) => {
      const m = new THREE.InstancedMesh(geometry, material, most);
      m.count = 0; m.frustumCulled = false;
      board.root.add(m);
      return m;
    };
    // solid and bright, day or night: a peg of light wood or pale stone, in a darker collar
    this.paint = new THREE.MeshBasicMaterial({ vertexColors: true });
    const peg = (top, side) => merge([
      part(cyl(HEX_R * 0.52, HEX_R * 0.56, 0.07, 6), { color: side, at: [0, 0.035, 0] }),
      part(cyl(HEX_R * 0.4, HEX_R * 0.4, 0.05, 6), { color: top, at: [0, 0.075, 0] }),
    ]);
    this.pegs = { [WOOD]: many(peg(0xffa04c, 0xa8330f), this.paint), [STONE]: many(peg(0x8fc2ff, 0x1d4a94), this.paint) };
    this.gold = flat(0xffd25e, 0.95);
    this.ring = new THREE.Mesh(board.hintRing.geometry, this.gold);
    const bar = (r, w, y, color) => part(box(HEX_R * 1.5 + w, 0.05, 0.13 + w), { color, rot: [0, r, 0], at: [0, y, 0] }), X = Math.PI / 4;
    this.cross = new THREE.Mesh(merge([bar(X, 0.09, 0, 0x3a0d08), bar(-X, 0.09, 0, 0x3a0d08), bar(X, 0, 0.03, 0xff5a3c), bar(-X, 0, 0.03, 0xff5a3c)]), this.paint);
    for (const m of [this.ring, this.cross]) { m.visible = false; m.renderOrder = 4; board.root.add(m); }
    this.ring.layers.set(1);
  }

  // `run`: see ladders.js. `at`: the cell the hint is on, which has its own ring. null puts everything away.
  // Returns the beats, for the sounds: [{ s (seconds from now), p (whose step) or end ('home' | 'out') }].
  show(run, at = -1) {
    const { board } = this;
    this.shown = null;
    if (!run) { this.draw(); return []; }
    const list = run.path.map((cell, k) => ({ cell, p: k % 2 ? 3 - run.p : run.p })).filter(({ cell }) => cell !== at && board.cells[cell] === EMPTY);
    this.shown = { list, ring: run.home && run.on >= 0 && run.on !== at ? run.on : -1, cross: run.home || run.end === at ? -1 : run.end, t: board.reduced ? 99 : 0 };
    this.draw();
    const beats = list.map(({ p }, k) => ({ s: FIRST + k * BEAT, p }));
    if (this.shown.ring >= 0 || this.shown.cross >= 0) beats.push({ s: FIRST + list.length * BEAT, end: run.home ? 'home' : 'out' });
    return beats;
  }

  update(dt) {
    if (!this.shown) return;
    this.shown.t += dt;
    this.draw();
  }

  draw() {
    const { board, shown } = this, count = { [WOOD]: 0, [STONE]: 0 };
    this.ring.visible = this.cross.visible = false;
    if (shown) {
      const { list, t } = shown, still = board.reduced, whole = FIRST + list.length * BEAT + POP;
      const up = k => (still ? 1 : settle((t - FIRST - k * BEAT) / POP));
      // the ripple
      const wave = k => { if (still || t < whole) return 0; const u = (t - whole) % AGAIN - (AGAIN - 1.4) - k * 0.11; return u > 0 && u < 0.4 ? Math.sin(u / 0.4 * Math.PI) : 0; };
      const put = (m, cell, lift, scale, turn = 0) => { const [x, y, z] = board.cellPos(cell); m.position.set(x, y + lift, z); m.rotation.set(0, turn, 0); m.scale.setScalar(Math.max(0.001, scale)); };
      list.forEach(({ cell, p }, k) => {
        const s = up(k), w = wave(k);
        if (s <= 0 || board.cells[cell] !== EMPTY) return;
        put(_o, cell, 0.01 + 0.07 * w, s * (1 + 0.12 * w));
        _o.updateMatrix();
        this.pegs[p].setMatrixAt(count[p]++, _o.matrix);
      });
      const s = up(list.length), w = wave(list.length);
      if (shown.ring >= 0 && s > 0) { this.ring.visible = true; put(this.ring, shown.ring, board.cells[shown.ring] ? 0.064 : 0.014, s * (1 + 0.08 * w)); }
      if (shown.cross >= 0 && s > 0) {
        const on = board.cells[shown.cross];
        this.cross.visible = true;
        put(this.cross, shown.cross, (on === WOOD ? board.deckTop : on === STONE ? board.towerTop : 0) + 0.06 + 0.04 * w, s);
      }
    }
    for (const p of [WOOD, STONE]) { const m = this.pegs[p]; m.count = count[p]; m.visible = count[p] > 0; m.instanceMatrix.needsUpdate = true; }
  }

  dispose() {
    for (const p of [WOOD, STONE]) { this.pegs[p].geometry.dispose(); this.pegs[p].dispose(); }
    this.cross.geometry.dispose(); this.gold.dispose(); this.paint.dispose();
  }
}
