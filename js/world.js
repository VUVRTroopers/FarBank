// The diorama around the board: a river gorge plugged by a causeway of basalt columns.
// Upstream (back left) the river drops off a high cliff into a pool; downstream (front right) it leaves
// the causeway and plunges over the escarpment into a bank of cloud. The Woodsman camps on the near bank,
// a cabin waits on the far bank, and the Mason quarries stone by the lower falls.

import THREE from './three.js';
import { Layout, SQ3, part, merge, box, fbm, noise2, smooth, lerp, clamp } from './geo.js';
import { rng, canvasTexture } from './textures.js';
import * as P from './props.js';
import * as N from './window-seat.js';

export const WATER_Y = -2.2;
// The Woodsman's banks, in distances out from the edge cells' centres and heights: the plank landing (from
// under the cells to under the kerb), its boards, and the squared kerb timbers with their capping board.
// The bank's grass lies at 0.16, so the kerb stands just proud of it and the gangplanks come down onto it.
// The ground drops from the bank to the gorge under the kerb's middle (see height()).
export const KERB = { landIn: 0.277, landTop: -0.03, plankH: 0.05, kerbIn: 0.655, out: 0.83, base: -0.32, top: 0.19, capH: 0.035 };
const BANK_CUT = SQ3 / 4 - (KERB.kerbIn + KERB.out) / 2;   // that line, as height()'s distance in from the board's side
export const UPPER_WATER_Y = 2.0;
// The land goes on past the part that is played and lived in, in bigger pieces: a small board on a tall
// phone, or beside an open panel, shows a good deal of what lies around it. [left, right, back]
const OUTER = { left: 22.5, right: 40.5, back: 18, step: 0.9 };
const CLOUD_Y = -8.6;   // top of the cloud bank that fills the gorge below the lower falls
const LIP = 0.3;        // the lower river ends this far back from the escarpment's edge
// The upper cliff's edge runs along the board's upper edge (a lattice row), which lies at 30° to the
// river's flow; this is the direction straight out over it.
const UP_OUT = { x: 0.5, z: Math.sqrt(3) / 2 };
export const CAMERA_ELEVATION = 55 * Math.PI / 180;

const CABIN_TURN = -0.5;                    // how the cabin stands on the far bank
export const PORTRAIT_YAW = Math.PI / 2;   // camera turn used on tall screens (the board's long axis runs up the screen)

// Two things keep the board readable as the light goes, both given here at their full strength, which is
// for a phone; a big screen gets part of it (see World.clarity):
//   fill: a soft light on the board and its pieces alone, so they keep the contrast they have by day
//         while the gorge around them still goes dark;
//   soft: how much of the picture's contrast is let go, so the darkest parts aren't crushed to black.
export const TIMES = {
  morning: {
    label: 'Morning', sun: [13, 9, 6], sunColor: 0xffe0c0, sunI: 2.5, sky: 0xa8cde6, ground: 0x5d6a3c, hemiI: 1.45,
    fog: 0xbfd3d8, lamp: 0.35, window: 0.25, water: 0xb8e0e8, stars: 0, flies: 0, grade: [1.1, 1.04, 0.01], fill: [0, 0, 0], soft: 0,
  },
  day: {
    label: 'Midday', sun: [-9, 16, 6], sunColor: 0xfff3df, sunI: 2.9, sky: 0xb0d8f2, ground: 0x6b7b40, hemiI: 1.5,
    fog: 0xc6d9de, lamp: 0.25, window: 0.15, water: 0xc8ecf0, stars: 0, flies: 0, grade: [1.12, 1.05, 0.015], fill: [0, 0, 0], soft: 0,
  },
  afternoon: {
    label: 'Afternoon', sun: [-12, 12, 5], sunColor: 0xffe6c4, sunI: 2.8, sky: 0xaed2ea, ground: 0x6b7440, hemiI: 1.45,
    fog: 0xcdd6d2, lamp: 0.3, window: 0.25, water: 0xd0e8e6, stars: 0, flies: 0, grade: [1.13, 1.05, 0.022], fill: [0, 0, 0], soft: 0,
  },
  golden: {
    label: 'Golden hour', sun: [-14, 7.5, 3], sunColor: 0xffb26a, sunI: 2.7, sky: 0xe9b88e, ground: 0x6a503a, hemiI: 1.25,
    fog: 0xe2b78e, lamp: 0.8, window: 0.7, water: 0xffd9a8, stars: 0, flies: 0.3, grade: [1.14, 1.06, 0.035], fill: [0.04, 0.038, 0.036], soft: 0.01,
  },
  dusk: {
    label: 'Dusk', sun: [-15, 4.2, 1.5], sunColor: 0xff8f68, sunI: 1.9, sky: 0x9c7fa8, ground: 0x45384a, hemiI: 1.12,
    fog: 0xa88a9c, lamp: 1.5, window: 1.25, water: 0xe0b0c0, stars: 0.3, flies: 0.8, grade: [1.1, 1.07, 0.03], fill: [0.205, 0.155, 0.205], soft: 0.04,
  },
  night: {
    label: 'Night', sun: [-6, 12, -5], sunColor: 0xa9bdff, sunI: 1.05, sky: 0x44568c, ground: 0x262a3e, hemiI: 1.0,
    fog: 0x222a48, lamp: 2.2, window: 1.6, water: 0x8aa4e0, stars: 1, flies: 1, grade: [1.05, 1.08, -0.015], fill: [0.13, 0.165, 0.25], soft: 0.045,
  },
};

// "Passing day": the light follows the game, from morning to dusk as the board fills.
const DAY = ['morning', 'day', 'afternoon', 'golden', 'dusk'];
export function timeAt(progress) {
  const x = clamp(progress, 0, 1) * (DAY.length - 1);
  const i = Math.min(DAY.length - 2, Math.floor(x)), t = x - i;
  return mixTimes(TIMES[DAY[i]], TIMES[DAY[i + 1]], t);
}
const LEVELS = ['sunI', 'hemiI', 'lamp', 'window', 'stars', 'flies', 'soft'], TRIPLES = ['sun', 'grade', 'fill'];
export function mixTimes(a, b, t) {
  const out = { label: t < 0.5 ? a.label : b.label };
  for (const key of ['sunColor', 'sky', 'ground', 'fog', 'water']) out[key] = _c1.setHex(a[key]).lerp(_c2.setHex(b[key]), t).getHex();
  for (const key of LEVELS) out[key] = lerp(a[key], b[key], t);
  for (const key of TRIPLES) out[key] = a[key].map((v, i) => lerp(v, b[key][i], t));
  return out;
}

const lambert = opts => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, ...opts });

export class World {
  constructor(scene, fx) {
    this.scene = scene;
    this.fx = fx;
    this.root = new THREE.Group();
    scene.add(this.root);
    this.time = 0;
    this.lamps = [];          // { light, base, flicker, kind }
    this.flames = [];         // meshes to flicker
    this.cloths = [];         // banner cloths { mesh, base positions, phase }
    this.emitters = [];       // { fn(dt) }
    this.fires = [];          // campfire and brazier: { flame, lamp, boost, target, ... }
    this.fine = false;        // the water drawn in finer blocks, for the Sharp picture (set by the stage)
    this.mist = 0;            // extra spray at the falls (1 just after a burst, easing back to 0)
    this.tod = { ...TIMES.day };
    this.todTarget = TIMES.day;
    this.clarity = 0.35;       // how much of the evening's extra light to give, 0 to 1: more on small screens (stage.js)
    this.boardFill = { value: new THREE.Color(0) };
    this.yaw = 0;              // camera turn; the sun turns with it so the light stays the same on screen

    this.hemi = new THREE.HemisphereLight(0xb0d8f2, 0x6b7b40, 1.5);
    scene.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight(0xfff3df, 2.9);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.025;
    scene.add(sun, sun.target);
    scene.fog = new THREE.Fog(0xc6d9de, 66, 100);   // re-ranged by setCameraDistance
    scene.background = new THREE.Color(0xc6d9de);

    this.mat = {
      prop: lambert({}),
      terrain: null,
      glow: new THREE.MeshBasicMaterial({ color: 0xffc46b, fog: false }),
      window: new THREE.MeshBasicMaterial({ color: 0xffb54d }),
      doorway: new THREE.MeshBasicMaterial({ color: 0x1c130c, vertexColors: true }),
      lampglass: new THREE.MeshBasicMaterial({ color: 0xffd98a, fog: false }),       // the lamp on the keeper's desk
      flame: new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }),
      cloth: { red: new THREE.MeshLambertMaterial({ color: 0xb8322a, side: THREE.DoubleSide }), blue: new THREE.MeshLambertMaterial({ color: 0x2f62a8, side: THREE.DoubleSide }) },
    };
    this.geo = {
      pine: P.pineGeometry(), round: P.roundTreeGeometry(), bush: P.bushGeometry(),
      rocks: [P.rockGeometry(1), P.rockGeometry(2), P.rockGeometry(3)],
      flame: P.flameGeometry(), lanternPost: P.lanternPostGeometry(), lanternGlass: P.lanternGlassGeometry(),
      bannerPole: P.bannerPoleGeometry(), bannerCloth: P.bannerClothGeometry(),
    };
    this.detail = canvasTexture(16, 16, (g, w, h) => {
      const r = rng(77);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const v = r(), k = v < 0.12 ? 175 : v < 0.3 ? 205 : v > 0.93 ? 255 : 228;
        g.fillStyle = `rgb(${k},${k},${k})`; g.fillRect(x, y, 1, 1);
      }
    }, { repeat: true, srgb: false });
  }

  // ---- Building ---------------------------------------------------------------------------------

  build(n) {
    this.clear();
    this.n = n;
    const L = this.layout = new Layout(n);
    const half = L.half, k = SQ3 / 2;
    const Wb = n * k;                              // gorge width between the banks
    const Lup = 3.6 + n * 0.22;                    // board edge → upper falls
    this.Lup = Lup;
    const zEsc = x => half + 2.5 + 0.55 * Math.sin(x * 0.33 + 0.6) + 0.35 * Math.sin(x * 0.91 + 1.3) - 0.16 * Math.max(0, x - 1);
    this.zEsc = zEsc;

    const info = (x, z) => {
      const { c, r } = L.lattice(x, z);
      const A = c + 0.5, B = r + 0.5;
      return { tN: A * k, tF: (n - A) * k, dU: B * k, dD: (n - B) * k };
    };
    this.info = info;

    // Ground height: banks near zero, the gorge cut down to the river bed, an upper plateau behind the
    // falls, hills at the back, and the escarpment dropping away at the front.
    const height = (x, z) => {
      const { tN, tF, dU, dD } = info(x, z);
      const outside = Math.max(-tN, -tF);
      const beyond = Math.max(0, -dU, -dD);
      const roll = (fbm(x * 0.13, z * 0.13, 7) - 0.45) * 1.7;
      let land = 0.16 + roll * smooth(1.4, 6.5, Math.max(outside, beyond * 0.7));
      const back = -z - (half + 4.5);
      if (back > 0) land += back * (0.32 + 0.55 * fbm(x * 0.07, z * 0.07, 11)) + Math.max(0, back - 5) * 0.45;
      const up = -dU - Lup;
      land = lerp(land, Math.max(land, 3.3 + roll * 0.6), smooth(-2.2, 0.2, up));
      const w = Math.min(beyond * 0.42, Wb / 2 - 1.25);
      const sd = Math.min(tN - w, tF - w);
      let h = land;
      if (beyond > 0) {
        if (up > 0) {
          const centre = Math.abs((tN - tF) / 2) + Math.sin(up * 0.7) * 0.5;
          h = lerp(land, 1.25 + (fbm(x * 0.5, z * 0.5, 3) - 0.5) * 0.4, smooth(-0.25, 0.3, 1.2 - centre));
        } else {
          const bed = -3.3 + (fbm(x * 0.45, z * 0.45, 5) - 0.5) * 0.8;
          h = lerp(land, bed, smooth(-0.35, 0.3, sd));
        }
      } else if (sd >= BANK_CUT) {
        // alongside the board the bank stops dead under the Woodsman's kerb: below the landing's boards at
        // once, then down into the gorge under the cells (the ground mesh is fine along here, so the step
        // stays hidden under the kerb instead of smearing into the grass or up through the landing)
        h = lerp(-0.25, -3.6, smooth(-0.05, 0.3, sd));
      }
      h = lerp(h, -24, smooth(-0.2, 0.4, z - zEsc(x)));
      return h;
    };
    this.height = height;

    // Extents generous enough for tall phones and wide monitors.
    const bw = (n - 1) * SQ3 / 2 + 1;
    const X0 = -bw - 20, X1 = bw + 20, Z0 = -half - 28, Z1 = half + 16, step = 0.45;
    this.extent = { X0, X1, Z0, Z1 };
    this.buildTerrain(height, X0, X1, Z0, Z1, step);
    this.buildWater(height, info);
    this.buildFalls(height, info);
    this.buildClouds(X0, X1, Z1);
    this.buildVegetation(height, info);
    this.buildProps(height);
    this.fitShadow();
  }

  clear() {
    for (const o of [...this.root.children]) {
      this.root.remove(o);
      o.traverse(c => { if (c.geometry && !c.userData.shared) c.geometry.dispose(); });
    }
    for (const l of this.lamps) this.scene.remove(l.light);
    this.lamps = []; this.flames = []; this.cloths = []; this.emitters = []; this.fires = [];
    for (const k of ['waterMat', 'fallMat', 'cloudMat', 'wispMat']) if (this[k]) { this[k].dispose(); this[k] = null; }
  }

  buildTerrain(height, X0, X1, Z0, Z1, step) {
    const sample = (X0, Z0, nx, nz, step) => {
      const H = new Float32Array((nx + 1) * (nz + 1));
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) H[j * (nx + 1) + i] = height(X0 + i * step, Z0 + j * step);
      return { H, nx, nz, X0, Z0, step };
    };
    // (even counts, so the outer land's bigger pieces meet this one's edges corner to corner)
    const nx = 2 * Math.ceil((X1 - X0) / step / 2), nz = 2 * Math.ceil((Z1 - Z0) / step / 2);
    const { H } = this.grid = sample(X0, Z0, nx, nz, step);
    // the outer land, and the piece of it that this grid already covers
    const o = OUTER, k = o.step, il = Math.round(o.left / k), ib = Math.round(o.back / k), iw = nx * step / k, ih = nz * step / k;
    this.outer = sample(X0 - il * k, Z0 - ib * k, il + iw + Math.round(o.right / k), ib + ih, k);
    this.outer.hole = { i0: il, j0: ib, i1: il + iw, j1: ib + ih };
    const pos = [], col = [], uv = [];
    const c = new THREE.Color();
    const GR = [0x3f7a33, 0x4d8c3a, 0x5c9c41, 0x6fae49].map(h => new THREE.Color(h));
    const ROCK = [0x8a7c69, 0x766a59, 0x9c8f7b, 0x675d50].map(h => new THREE.Color(h));
    const DIRT = new THREE.Color(0x8c6a45), SAND = new THREE.Color(0xb7a27a), BED = new THREE.Color(0x4f5a48), DEEP = new THREE.Color(0x2e2a33);
    const tri = (ax, ay, az, bx, by, bz, cx, cy, cz) => {
      // flat colour per triangle from slope and height
      const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
      let nxv = uy * vz - uz * vy, nyv = uz * vx - ux * vz, nzv = ux * vy - uy * vx;
      const len = Math.hypot(nxv, nyv, nzv) || 1;
      nyv /= len;
      const y = (ay + by + cy) / 3, x = (ax + bx + cx) / 3, z = (az + bz + cz) / 3;
      const ny = Math.abs(nyv);
      if (y < -12) c.copy(DEEP);
      else if (ny < 0.6) {
        const band = Math.floor((y + (noise2(x * 0.6, z * 0.6, 4) - 0.5) * 0.7) / 0.5);
        c.copy(ROCK[((band % 4) + 4) % 4]);
        if (y < -3.5) c.multiplyScalar(0.8 + 0.2 * clamp((y + 12) / 8, 0, 1));
      } else if (y < -2.0) c.copy(BED);
      else if (y < -1.45) c.copy(SAND);
      else if (ny < 0.83) c.copy(DIRT);
      else {
        const v = fbm(x * 0.22, z * 0.22, 9) + (noise2(x * 2.3, z * 2.3, 1) - 0.5) * 0.18;
        c.copy(GR[v < 0.38 ? 0 : v < 0.5 ? 1 : v < 0.62 ? 2 : 3]);
        if (y > 5.5) c.lerp(ROCK[0], clamp((y - 5.5) / 4, 0, 0.6));
      }
      pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
      for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b);
      // biplanar uv: ground from above, cliffs from the front
      if (ny > 0.6) uv.push(ax, az, bx, bz, cx, cz);
      else uv.push(ax + az * 0.5, -ay, bx + bz * 0.5, -by, cx + cz * 0.5, -cy);
    };
    const quad = (x0, z0, x1, z1, h00, h10, h01, h11, flip) => {
      if (flip) {
        tri(x0, h00, z0, x0, h01, z1, x1, h10, z0);
        tri(x1, h10, z0, x0, h01, z1, x1, h11, z1);
      } else {
        tri(x0, h00, z0, x1, h11, z1, x1, h10, z0);
        tri(x0, h00, z0, x0, h01, z1, x1, h11, z1);
      }
    };
    // Along the Woodsman's banks the ground steps down under the kerb, which is narrower than a grid cell:
    // those cells are cut finer, so the step stays under the kerb. Where a fine cell meets a coarse one, its
    // edge follows the coarse edge exactly, so no crack opens between them.
    const F = 5, fine = new Uint8Array(nx * nz), info = this.info;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const { tN, tF, dU, dD } = info(X0 + (i + 0.5) * step, Z0 + (j + 0.5) * step);
      if (Math.max(0, -dU, -dD) < 0.7 && Math.abs(Math.min(tN, tF) - BANK_CUT) < 0.42) fine[j * nx + i] = 1;
    }
    const isFine = (i, j) => i >= 0 && j >= 0 && i < nx && j < nz && fine[j * nx + i] === 1;
    const hs = new Float32Array((F + 1) * (F + 1));
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x0 = X0 + i * step, z0 = Z0 + j * step, x1 = x0 + step, z1 = z0 + step;
      const h00 = H[j * (nx + 1) + i], h10 = H[j * (nx + 1) + i + 1], h01 = H[(j + 1) * (nx + 1) + i], h11 = H[(j + 1) * (nx + 1) + i + 1];
      if (!fine[j * nx + i]) {
        if (Math.max(h00, h10, h01, h11) < -23.5) continue;          // deep in the abyss: skip
        quad(x0, z0, x1, z1, h00, h10, h01, h11, (i + j) % 2);
        continue;
      }
      const L = !isFine(i - 1, j), R = !isFine(i + 1, j), T = !isFine(i, j - 1), B = !isFine(i, j + 1);
      for (let b = 0; b <= F; b++) for (let a = 0; a <= F; a++) {
        const u = a / F, v = b / F;
        hs[b * (F + 1) + a] =
          a === 0 && L ? lerp(h00, h01, v) : a === F && R ? lerp(h10, h11, v) :
          b === 0 && T ? lerp(h00, h10, u) : b === F && B ? lerp(h01, h11, u) :
          height(x0 + u * step, z0 + v * step);
      }
      const d = step / F;
      for (let b = 0; b < F; b++) for (let a = 0; a < F; a++) {
        const k = b * (F + 1) + a;
        quad(x0 + a * d, z0 + b * d, x0 + (a + 1) * d, z0 + (b + 1) * d, hs[k], hs[k + 1], hs[k + F + 1], hs[k + F + 2], (i * F + a + j * F + b) % 2);
      }
    }
    if (!this.mat.terrain) {
      this.detail.repeat.set(1, 1);
      this.mat.terrain = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, map: this.detail });
    }
    const land = (name, castShadow) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, this.mat.terrain);
      mesh.receiveShadow = true;
      mesh.castShadow = castShadow;
      mesh.name = name;
      mesh.userData.tap = 'ground';
      this.root.add(mesh);
      pos.length = col.length = uv.length = 0;
    };
    land('terrain', true);

    // The outer land runs a little way in under the edge, sinking, so no gap shows where the two meet.
    const O = this.outer, q = O.hole, IN = 2;
    const sunk = (i, j) => {
      const h = O.H[j * (O.nx + 1) + i], d = Math.min(i - q.i0, q.i1 - i, j - q.j0);
      return d > 0 ? h - 0.3 * d : h;
    };
    for (let j = 0; j < O.nz; j++) for (let i = 0; i < O.nx; i++) {
      if (i >= q.i0 + IN && i < q.i1 - IN && j >= q.j0 + IN) continue;
      const h00 = sunk(i, j), h10 = sunk(i + 1, j), h01 = sunk(i, j + 1), h11 = sunk(i + 1, j + 1);
      if (Math.max(h00, h10, h01, h11) < -23.5) continue;
      quad(O.X0 + i * k, O.Z0 + j * k, O.X0 + (i + 1) * k, O.Z0 + (j + 1) * k, h00, h10, h01, h11, (i + j) % 2);
    }
    land('terrain-outer', false);

    // The abyss floor, far below, lost in mist.
    const abyss = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshBasicMaterial({ color: 0x2a3140 }));
    abyss.rotation.x = -Math.PI / 2;
    abyss.position.y = -26;
    this.root.add(abyss);
  }

  heightAt(x, z) {
    const { H, nx, nz, X0, Z0, step } = this.grid;
    if (x < X0 || z < Z0 || x > X0 + nx * step || z > Z0 + nz * step) return this.height(x, z);     // out on the outer land
    const fx = (x - X0) / step, fz = (z - Z0) / step;
    const i = clamp(Math.floor(fx), 0, nx - 1), j = clamp(Math.floor(fz), 0, nz - 1);
    const u = clamp(fx - i, 0, 1), v = clamp(fz - j, 0, 1);
    const a = H[j * (nx + 1) + i], b = H[j * (nx + 1) + i + 1], c = H[(j + 1) * (nx + 1) + i], d = H[(j + 1) * (nx + 1) + i + 1];
    return lerp(lerp(a, b, u), lerp(c, d, u), v);
  }

  buildWater(height, info) {
    // `under`: the river where the board stands over it, seen only while a board goes up or comes down (raise.js)
    const bodies = { low: { pos: [], depth: [] }, high: { pos: [], depth: [] }, under: { pos: [], depth: [] } };
    const lip = x => this.zEsc(x) - LIP;   // the lower river's surface ends here; the lower falls start at it
    // The upper river ends on the line of the upper cliff's edge, through the upper falls' lip.
    const top = this.upperLip(height), V = UP_OUT;
    const toLip = (x, z) => { const o = (x - top.x) * V.x + (z - top.z) * V.z; return o > 0 ? [x - V.x * o, z - V.z * o] : [x, z]; };
    for (const { H, nx, nz, X0, Z0, step, hole } of [this.grid, this.outer]) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      if (hole && i >= hole.i0 && i < hole.i1 && j >= hole.j0) continue;
      const x0 = X0 + i * step, z0 = Z0 + j * step, cx = x0 + step / 2, cz = z0 + step / 2;
      if (z0 > Math.min(lip(x0), lip(x0 + step)) - 0.02) continue;
      const { tN, tF, dU, dD } = info(cx, cz);
      const beyond = Math.max(0, -dU, -dD);
      const covered = beyond <= 0 && tN > 0 && tF > 0;   // the board stands over this
      const up = -dU - this.Lup > 0;
      const level = up ? UPPER_WATER_Y : WATER_Y;
      const hs = [H[j * (nx + 1) + i], H[j * (nx + 1) + i + 1], H[(j + 1) * (nx + 1) + i], H[(j + 1) * (nx + 1) + i + 1]];
      if (Math.min(...hs) > level - 0.02) continue;
      if (!up && Math.max(...hs) > 2.5) continue;      // don't let the low pool leak under the plateau
      // Where the escarpment drops away, only the river's own channel carries water to the lip;
      // elsewhere a sliver of water would hang off the cliff face.
      if (!up && Math.min(...hs) < -4.5) {
        const w = Math.min(beyond * 0.42, this.n * SQ3 / 4 - 1.25);
        if (Math.min(tN - w, tF - w) < -0.4) continue;
      }
      const b = up ? bodies.high : covered ? bodies.under : bodies.low;
      // wholly past the upper lip (its nearest corner is the one furthest upstream: least x and z)
      if (up && (x0 - top.x) * V.x + (z0 - top.z) * V.z > 0) continue;
      // at the brink, only the upper channel itself carries water: no slivers along the cliff top
      if (up && Math.min(...hs) < WATER_Y + 1.5 && Math.abs(tN - tF) / 2 > 1.3) continue;
      const corner = [[x0, z0, hs[0]], [x0 + step, z0, hs[1]], [x0, z0 + step, hs[2]], [x0 + step, z0 + step, hs[3]]];
      for (const idx of [0, 2, 1, 1, 2, 3]) {
        const [x, z, h] = corner[idx];
        // cells over a brink are pulled back to its lip line
        const [px, pz] = up ? toLip(x, z) : [x, Math.min(z, lip(x))];
        b.pos.push(px, level, pz);
        b.depth.push(level - h);
      }
    }
    this.waterMat = makeWaterMaterial();
    this.underWater = null;
    for (const [name, b] of Object.entries(bodies)) {
      if (!b.pos.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      g.setAttribute('depth', new THREE.Float32BufferAttribute(b.depth, 1));
      const m = new THREE.Mesh(g, this.waterMat);
      m.name = 'water-' + name;
      if (name === 'under') { m.visible = false; this.underWater = m; }
      else m.userData.tap = 'water';
      m.receiveShadow = false;
      m.layers.set(1);
      m.layers.enable(2);
      this.root.add(m);
    }
  }

  buildFalls(height, info) {
    const L = this.layout, n = this.n, half = L.half, k = SQ3 / 2;
    const v = { x: SQ3 / 2, z: 0.5 };                 // downstream direction
    const across = { x: 0.5, z: -SQ3 / 2 };           // near bank → far bank
    // centre line of the gorge, at "along" distance s from the board centre
    const centre = s => ({ x: v.x * s, z: v.z * s });
    this.fallMat = makeFallMaterial();
    this.falls = [];

    // Upper falls: where the upper channel meets the cliff, from bank to bank of that channel.
    const p = this.upperLip(height);
    const T = { x: UP_OUT.z, z: -UP_OUT.x };            // along the upper cliff's edge
    const wetUp = t => height(p.x + T.x * t - UP_OUT.x * 0.25, p.z + T.z * t - UP_OUT.z * 0.25) < UPPER_WATER_Y - 0.08;
    let ta = 0, tb = 0;
    while (ta > -3 && wetUp(ta - 0.05)) ta -= 0.05;
    while (tb < 3 && wetUp(tb + 0.05)) tb += 0.05;
    ta -= 0.12; tb += 0.12;
    const upperCols = [];
    for (let i = 0; i <= 12; i++) {
      const t = ta + (tb - ta) * i / 12;
      upperCols.push({ x: p.x + T.x * t, z: p.z + T.z * t, ox: UP_OUT.x, oz: UP_OUT.z });
    }
    const upperFall = { back: 0.35, start: 0.05, arc: 0.16, height };
    this.falls.push(this.makeFall(upperCols, UPPER_WATER_Y, WATER_Y, upperFall));
    // where it lands: the river churns white there, and clears as it runs on (see makeWaterMaterial)
    const land = upperFall.start + upperFall.arc * Math.sqrt(UPPER_WATER_Y - WATER_Y), tm = (ta + tb) / 2;
    this.waterMat.uniforms.foot.value.set(p.x + T.x * tm + UP_OUT.x * land, p.z + T.z * tm + UP_OUT.z * land, (tb - ta) / 2);
    this.waterMat.uniforms.away.value.set(UP_OUT.x, UP_OUT.z);

    // Lower falls: the river spills over the escarpment along the lip itself, from bank to bank.
    let s = n / 2;
    for (let i = 0; i < 600; i++) { const q = centre(s); if (q.z > this.zEsc(q.x) - 0.1) break; s += 0.05; }
    const q = centre(s);
    const wet = x => height(x, this.zEsc(x) - LIP - 0.15) < WATER_Y - 0.08;
    let xc = q.x;
    for (let d = 0; d < 4 && !wet(xc); d += 0.05) { if (wet(q.x + d)) { xc = q.x + d; break; } if (wet(q.x - d)) { xc = q.x - d; break; } }
    let xa = xc, xb = xc;
    while (xc - xa < 9 && wet(xa - 0.05)) xa -= 0.05;
    while (xb - xc < 9 && wet(xb + 0.05)) xb += 0.05;
    xa -= 0.15; xb += 0.15;                             // tuck the sides into the banks
    const lowerCols = [], nc = Math.max(8, Math.round((xb - xa) / 0.2));
    for (let i = 0; i <= nc; i++) {
      const x = xa + (xb - xa) * i / nc;
      lowerCols.push({ x, z: this.zEsc(x) - LIP, ox: 0, oz: 1 });
    }
    const lowerFall = { back: 0.25, start: LIP, arc: 0.55, height };
    this.falls.push(this.makeFall(lowerCols, WATER_Y, CLOUD_Y - 0.8, lowerFall));
    const xm = (xa + xb) / 2, lowerW = xb - xa;
    this.fallPoints = { upper: { ...p, y: WATER_Y }, lower: { x: xm, y: WATER_Y, z: this.zEsc(xm) - LIP } };
    // where the lower falls meet the cloud bank
    const reach = lowerFall.start + lowerFall.arc * Math.sqrt(WATER_Y - CLOUD_Y);
    const plunge = { x: xm, z: this.zEsc(xm) - LIP + reach };
    this.plunge = { ...plunge, w: lowerW };
    const plungeAt = t => { const x = xa + t * lowerW; return { x, z: this.zEsc(x) - LIP + reach }; };

    // Spray, mist and foam emitters.
    const fx = this.fx;
    // spray takes the light of the hour, as the falls do
    const lit = hex => _spray.setHex(hex).multiply(this.fallMat ? this.fallMat.uniforms.tint.value : _white);
    // how many to throw up this frame at `rate` per second (more while the mist is kicked up)
    const count = rate => { const r = rate * (1 + 3 * this.mist); let k = Math.floor(r); if (Math.random() < r - k) k++; return k; };
    this.emitters.push(dt => {
      for (let i = count(dt * 22); i > 0; i--) {
        const t = (Math.random() - 0.5) * 2.2;
        fx.emit(p.x + across.x * t + v.x * 0.45, WATER_Y + 0.05, p.z + across.z * t + v.z * 0.45, {
          vx: (Math.random() - 0.5) * 0.4 + v.x * 0.4, vy: 0.6 + Math.random() * 0.9, vz: (Math.random() - 0.5) * 0.4 + v.z * 0.4,
          color: lit(Math.random() < 0.5 ? 0xffffff : 0xd8f0f4), size: Math.random() < 0.3 ? 2 : 1, life: 0.9 + Math.random() * 0.8, gravity: 1.2, alpha: 0.9,
        });
      }
      for (let i = count(dt * 6); i > 0; i--) {
        const t = (Math.random() - 0.5) * 2.6;
        fx.emit(p.x + across.x * t + v.x * 0.9, WATER_Y + 0.3, p.z + across.z * t + v.z * 0.9, {
          vx: v.x * 0.3, vy: 0.25 + Math.random() * 0.2, vz: v.z * 0.3, color: lit(0xeaf6f8), size: 3 + Math.floor(Math.random() * 3), life: 2.5, alpha: 0.35, shrink: 1,
        });
      }
      // spray thrown up where the lower falls plunge into the cloud
      for (let i = count(dt * (4 + lowerW * 1.5)); i > 0; i--) {
        const at = plungeAt(0.04 + Math.random() * 0.92);
        fx.emit(at.x, CLOUD_Y + 0.1, at.z + Math.random() * 0.6, {
          vx: (Math.random() - 0.5) * 0.2, vy: 0.5 + Math.random() * 0.5, vz: 0.25, color: lit(Math.random() < 0.5 ? 0xf2f8f8 : 0xdcecee),
          size: 2 + Math.floor(Math.random() * 3), life: 1.8 + Math.random(), alpha: 0.55, shrink: 1, drag: 0.4,
        });
      }
    });
  }

  // The upper falls' lip: start in the pool below the cliff and walk upstream along the gorge's centre
  // line until the ground rises to the upper channel.
  upperLip(height) {
    const v = { x: SQ3 / 2, z: 0.5 }, s = -(this.n / 2 + this.Lup / (SQ3 / 2)) + 1.5;
    let p = { x: v.x * s, z: v.z * s };
    for (let i = 0; i < 80 && height(p.x, p.z) < 0.8; i++) p = { x: p.x - v.x * 0.1, z: p.z - v.z * 0.1 };
    return p;
  }

  // A falling sheet of water. cols: the lip, as points {x, z} with an outward direction {ox, oz}. The
  // sheet starts a little back on the river (back), curls over the brink, then falls from y0 to y1,
  // leaning out by start + arc·√drop. Each column knows the place on the lip it came over and how deep
  // the river is there (height gives its bed), so the river's colour and ripples carry on down it.
  makeFall(cols, y0, y1, { back, start, arc, height }) {
    const drop = y0 - y1;
    // rows: [outward offset, y, distance down the face]
    const rows = [[-back, y0 + 0.012, -back], [0, y0 + 0.012, 0], [start * 0.55, y0 - 0.07, 0.1], [start, y0 - 0.22, 0.25]];
    for (const d of [0.45, 0.75, 1.15, 1.65, 2.25, 3, 3.9, 4.9, 6, 7.2, 8.6, 10]) {
      if (d >= drop) break;
      rows.push([start + arc * Math.sqrt(d - 0.2), y0 - d, d]);
    }
    rows.push([start + arc * Math.sqrt(drop - 0.2), y1, drop]);
    let span = 0;
    for (let i = 1; i < cols.length; i++) span += Math.hypot(cols[i].x - cols[i - 1].x, cols[i].z - cols[i - 1].z);
    const pos = [], uv = [], extra = [], lip = [], run = [];
    // which way the lip runs at each column, per unit of width
    const runs = cols.map((_, i) => {
      const i0 = Math.max(0, i - 1), i1 = Math.min(cols.length - 1, i + 1), w = span * (i1 - i0) / (cols.length - 1);
      return [(cols[i1].x - cols[i0].x) / w, (cols[i1].z - cols[i0].z) / w];
    });
    const beds = cols.map(c => y0 - height(c.x - c.ox * 0.15, c.z - c.oz * 0.15));
    for (const [o, y, d] of rows) {
      for (let i = 0; i < cols.length; i++) {
        const c = cols[i], u = i / (cols.length - 1);
        // the deeper water mid-channel is thrown further out, so the sheet bows gently
        const oo = o <= start ? o : start + (o - start) * (0.8 + 0.45 * (1 - (2 * u - 1) ** 2));
        pos.push(c.x + c.ox * oo, y, c.z + c.oz * oo);
        uv.push(i / (cols.length - 1), d);
        extra.push(span, y - y1);
        const on = Math.min(o, 0);                       // on the river itself, just where it is
        lip.push(c.x + c.ox * on, c.z + c.oz * on, beds[i]);
        run.push(...runs[i]);
      }
    }
    const idx = [], w = cols.length;
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < w - 1; i++) {
      const a = j * w + i, b = a + 1, c = a + w, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('fall', new THREE.Float32BufferAttribute(extra, 2));   // (width, height above the foot)
    g.setAttribute('lip', new THREE.Float32BufferAttribute(lip, 3));      // (x, z, depth of the river there)
    g.setAttribute('run', new THREE.Float32BufferAttribute(run, 2));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, this.fallMat);
    m.layers.set(1);
    m.layers.enable(2);
    m.userData.width = span;
    m.userData.tap = 'falls';
    this.root.add(m);
    return m;
  }

  // A solid bank of cloud filling the gorge below the escarpment: the lower falls drop into it. It is
  // opaque, drawn in a few flat tones, and drifts slowly downstream.
  buildClouds(X0, X1, Z1) {
    this.cloudMat = makeCloudMaterial();
    const z0 = this.layout.half - 14, z1 = Z1 + 40;   // starts under the plateau, so it meets the cliff wherever it recedes
    const x0 = X0 - OUTER.left - 10, x1 = X1 + OUTER.right + 10;
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, 1, 1);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, this.cloudMat);
    m.position.set((x0 + x1) / 2, CLOUD_Y, (z0 + z1) / 2);
    m.name = 'cloud';
    m.layers.set(1);
    m.layers.enable(3);
    this.root.add(m);
    if (this.plunge) this.cloudMat.uniforms.plunge.value.set(this.plunge.x, this.plunge.z, this.plunge.w);
    // loose wisps a little higher, drifting faster: they give the bank some depth against the cliffs
    this.wispMat = this.cloudMat.clone();
    this.wispMat.uniforms.wisp.value = 1;
    const w = new THREE.Mesh(g.clone(), this.wispMat);
    w.position.set(m.position.x, CLOUD_Y + 1.5, m.position.z);
    w.name = 'cloud-wisps';
    w.layers.set(1);
    w.layers.enable(3);
    this.root.add(w);
  }

  // Is a world point clear of the board on screen, from either camera turn? (so trees never hide a cell)
  clearOfBoard(x, y, z, top, radius, grow = 1.35) {
    for (const yaw of [0, PORTRAIT_YAW]) if (!this.clearOfBoardFrom(yaw, x, y, z, top, radius, grow)) return false;
    return true;
  }

  // Would something this tall stand between the camera and the keeper's window, from either turn?
  hidesWindow(x, y, z, top, radius) {
    const c = this.spots.cabin, sin = Math.sin(CAMERA_ELEVATION), cos = Math.cos(CAMERA_ELEVATION);
    for (const [yaw, wx, wz] of [[0, (N.FRONT.from + N.FRONT.to) / 2, 1], [PORTRAIT_YAW, 1.25, (N.END.from + N.END.to) / 2]]) {
      const nx = c.x + wx * Math.cos(CABIN_TURN) + wz * Math.sin(CABIN_TURN), nz = c.z - wx * Math.sin(CABIN_TURN) + wz * Math.cos(CABIN_TURN), ny = this.heightAt(c.x, c.z);
      const cy = Math.cos(yaw), sy = Math.sin(yaw), right = (px, pz) => px * cy - pz * sy, near = (px, pz) => px * sy + pz * cy;
      const d = near(x, z) - near(nx, nz), up = (py, dd) => py * cos - dd * sin;
      if (d > 0 && Math.abs(right(x, z) - right(nx, nz)) < 0.5 + radius && up(y + top, d) > up(ny + 0.7, 0)) return true;
    }
    return false;
  }

  clearOfBoardFrom(yaw, x, y, z, top, radius, grow = 1.35) {
    const sin = Math.sin(CAMERA_ELEVATION), cos = Math.cos(CAMERA_ELEVATION);
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    // screen axes: right = (cos yaw, 0, -sin yaw); depth axis (towards the camera) = (sin yaw, 0, cos yaw)
    const toScreen = (px, py, pz) => { const r = px * cy - pz * sy, d = px * sy + pz * cy; return [r, py * cos - d * sin]; };
    const L = this.layout, n = this.n;
    const corners = [L.pos(0, 0), L.pos(0, n - 1), L.pos(n - 1, n - 1), L.pos(n - 1, 0)].map(p => toScreen(p.x, 0, p.z));
    const poly = corners.map(([a, b]) => [a + Math.sign(Math.round(a * 100)) * grow, b + Math.sign(Math.round(b * 100)) * grow * 0.7]);
    const [sx, syBase] = toScreen(x, y, z);
    const syTop = syBase + top * cos;
    for (let t = 0; t <= 1.001; t += 0.25) {
      const sy = lerp(syBase, syTop, t);
      for (const dx of [-radius, 0, radius]) if (inPoly(poly, sx + dx, sy)) return false;
    }
    return true;
  }

  buildVegetation(height, info) {
    const { X0, X1, Z0, Z1 } = this.extent;
    const r = rng(1234 + this.n);
    const pines = [], rounds = [], bushes = [], rocks = [[], [], []];
    const avoid = this.avoid = [];
    const L = this.layout, half = L.half;
    // reserved spots for props (filled in buildProps, but known now)
    this.spots = this.computeSpots();
    for (const s of Object.values(this.spots)) avoid.push([s.x, s.z, s.r || 1.6]);
    const free = (x, z, rad) => avoid.every(([ax, az, ar]) => Math.hypot(x - ax, z - az) > ar + rad);
    const slope = (x, z) => Math.hypot(height(x + 0.3, z) - height(x - 0.3, z), height(x, z + 0.3) - height(x, z - 0.3)) / 0.6;

    for (let z = Z0 + 1; z < Z1; z += 0.95) for (let x = X0 + 1; x < X1; x += 0.95) {
      const px = x + (r() - 0.5) * 0.8, pz = z + (r() - 0.5) * 0.8;
      const y = height(px, pz);
      if (y < -0.6 || pz > this.zEsc(px) - 0.9) continue;
      const { tN, tF, dU, dD } = info(px, pz);
      const beyond = Math.max(0, -dU, -dD), outside = Math.max(-tN, -tF);
      if (beyond <= 0 && outside < 0.6) continue;              // board and its rim
      if (slope(px, pz) > 0.55) continue;
      const dens = fbm(px * 0.11, pz * 0.11, 21);
      const nearBoard = Math.max(outside, beyond);
      const want = dens > 0.47 ? 0.75 : dens > 0.38 ? 0.28 : 0.06;
      if (r() > want * smooth(0.5, 3.0, nearBoard)) {
        if (r() < 0.05 && free(px, pz, 0.3) && this.clearOfBoard(px, y, pz, 0.4, 0.3)) bushes.push([px, y, pz, 0.8 + r() * 0.6, r() * 6]);
        continue;
      }
      const big = 0.85 + r() * 0.75;
      const isPine = r() < 0.82;
      const tall = (isPine ? 2.1 : 1.4) * big;
      if (!free(px, pz, 0.45 * big)) continue;
      if (!this.clearOfBoard(px, y, pz, tall, 0.5 * big)) continue;
      const turn = r() * 6.28;
      if (!this.hidesWindow(px, y, pz, tall, 0.5 * big)) (isPine ? pines : rounds).push([px, y - 0.05, pz, big, turn]);
      avoid.push([px, pz, 0.35 * big]);
    }
    // a few low bushes along both banks, just past the Woodsman's kerb: too low to hide a cell, and cover
    // for the squirrels that run the gangplanks
    const rb = rng(4321 + this.n);        // their own dice, so the rocks fall where they always have
    for (const [col, ox, oz] of [[0, -0.5, SQ3 / 2], [this.n - 1, 0.5, -SQ3 / 2]]) {
      for (let row = 1 + rb() * 1.5; row < this.n - 1.5; row += 1.6 + rb() * 1.6) {
        if (rb() < 0.25) continue;
        const p = L.pos(row, col), d = 1.25 + rb() * 0.7;
        const px = p.x + ox * d + (rb() - 0.5) * 0.3, pz = p.z + oz * d + (rb() - 0.5) * 0.3, y = height(px, pz);
        const s = 0.62 + rb() * 0.32;
        if (y < -0.3 || slope(px, pz) > 0.5 || !free(px, pz, 0.25 * s) || !this.clearOfBoard(px, y, pz, 0.36 * s, 0.22 * s, 0.62)) continue;
        bushes.push([px, y, pz, s, rb() * 6]);
        avoid.push([px, pz, 0.25 * s]);
      }
    }
    // rocks: along the gorge rims, in the river, scattered on banks
    for (let i = 0; i < 160; i++) {
      const px = X0 + r() * (X1 - X0), pz = Z0 + r() * (Z1 - Z0);
      if (pz > this.zEsc(px) - 0.4) continue;
      const y = height(px, pz);
      const { tN, tF, dU, dD } = info(px, pz);
      if (Math.max(0, -dU, -dD) <= 0 && Math.max(-tN, -tF) < 0.8) continue;
      const wet = y < WATER_Y + 0.3 && y > WATER_Y - 1.2;
      const ok = wet ? r() < 0.5 : (y > -1 && r() < 0.35);
      if (!ok || !free(px, pz, 0.4)) continue;
      const s = wet ? 0.5 + r() * 0.5 : 0.35 + r() * 0.6;
      if (!this.clearOfBoard(px, y, pz, s * 0.6, s * 0.4)) continue;
      rocks[i % 3].push([px, wet ? Math.max(y, WATER_Y - 0.25) : y, pz, s, r() * 6.28]);
      avoid.push([px, pz, s * 0.4]);
    }
    // the woods go on over the outer land (their own dice again)
    const ro = rng(8642 + this.n), O = this.outer, OX1 = O.X0 + O.nx * O.step;
    for (let z = O.Z0 + 1; z < Z1; z += 1.05) for (let x = O.X0 + 1; x < OX1 - 1; x += 1.05) {
      if (x > X0 && x < X1 && z > Z0) continue;
      const px = x + (ro() - 0.5) * 0.9, pz = z + (ro() - 0.5) * 0.9, dens = fbm(px * 0.11, pz * 0.11, 21), roll = ro(), big = 0.85 + ro() * 0.75, turn = ro() * 6.28, pine = ro() < 0.82;
      if (roll > (dens > 0.47 ? 0.75 : dens > 0.38 ? 0.28 : 0.06) || pz > this.zEsc(px) - 0.9) continue;
      const y = height(px, pz);
      if (y < -0.6 || slope(px, pz) > 0.55) continue;
      const { tN, tF, dU } = info(px, pz);
      if (-dU - this.Lup > 0 && Math.abs(tN - tF) / 2 < 2.4) continue;          // not in the river
      (pine ? pines : rounds).push([px, y - 0.05, pz, big, turn]);
    }
    const inst = (geo, list, color) => {
      if (!list.length) return;
      const m = new THREE.InstancedMesh(geo, this.mat.prop, list.length);
      const o = new THREE.Object3D(), c = new THREE.Color();
      list.forEach(([x, y, z, s, a], i) => {
        o.position.set(x, y, z); o.rotation.set(0, a, 0); o.scale.setScalar(s); o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
        const tint = color ? color(i) : 1;
        m.setColorAt(i, c.setScalar(1).multiplyScalar(tint));
      });
      m.castShadow = true; m.receiveShadow = true;
      m.userData.shared = true;
      this.root.add(m);
      return m;
    };
    this.trees = inst(this.geo.pine, pines, i => 0.85 + ((i * 37) % 10) / 30);
    this.roundTrees = inst(this.geo.round, rounds, i => 0.9 + ((i * 13) % 10) / 40);
    this.bushes = inst(this.geo.bush, bushes);
    // where they all stand, for the creatures that hide under them and the taps that shake them:
    // [x, y, z, size, turn] each (a pine's y is its foot, a little below the ground)
    this.flora = { pines, rounds, bushes };
    if (this.trees) this.trees.userData.tap = 'pine';
    if (this.roundTrees) this.roundTrees.userData.tap = 'round';
    if (this.bushes) this.bushes.userData.tap = 'bush';
    rocks.forEach((list, i) => inst(this.geo.rocks[i], list, j => 0.9 + ((j * 7) % 5) / 25));
  }

  // Where the camps and the cabin go, in board-relative terms.
  computeSpots() {
    const L = this.layout, n = this.n;
    const at = (r, c, extra = {}) => { const p = L.pos(r, c); return { x: p.x, z: p.z, ...extra }; };
    return {
      camp: at(n * 0.72, -2.6, { r: 3.1 }),          // Woodsman's camp, near bank
      cabin: at(n * 0.22, n + 2.4, { r: 2.4 }),      // far bank
      quarry: at(n + 1.6, n + 0.9, { r: 1.9 }),      // Mason's quarry, far bank by the lower falls
    };
  }

  buildProps(height) {
    const S = this.spots, mat = this.mat.prop;
    this.covers = [];          // log piles a small creature can slip into (with the bushes and trees, see flora)
    const add = (geo, x, z, rot = 0, s = 1, dy = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, height(x, z) + dy, z);
      m.rotation.y = rot; m.scale.setScalar(s);
      m.castShadow = true; m.receiveShadow = true;
      this.root.add(m);
      return m;
    };
    const near = (spot, dx, dz) => [spot.x + dx, spot.z + dz];

    // Cabin on the far bank, facing the board.
    {
      const [x, z] = [S.cabin.x, S.cabin.z];
      const y = height(x, z);
      const cabin = add(P.cabinGeometry(), x, z, CABIN_TURN);
      cabin.userData.tap = 'cabin';
      this.cabin = cabin;
      const win = new THREE.Mesh(P.cabinWindowGeometry(), this.mat.window);
      cabin.add(win);
      this.cabinWindow = win;
      // the door hangs on its own hinge so the keeper can open it (keeper.js); behind it, the doorway,
      // dark by day and warm with lamplight after dusk
      const dw = new THREE.Mesh(P.cabinDoorwayGeometry(), this.mat.doorway);
      dw.userData.tap = 'cabin';
      cabin.add(dw);
      const hinge = new THREE.Group();
      hinge.position.set(...P.CABIN_DOOR.hinge);
      const door = new THREE.Mesh(P.cabinDoorGeometry(), this.mat.prop);
      door.castShadow = true; door.receiveShadow = true;
      door.userData.tap = 'cabin';
      hinge.add(door);
      cabin.add(hinge);
      this.cabinDoor = hinge;
      this.furnish(cabin);
      const chim = new THREE.Vector3(P.CHIMNEY.x, 2.75, P.CHIMNEY.z).applyAxisAngle(new THREE.Vector3(0, 1, 0), -0.5);
      const cx = x + chim.x, cz = z + chim.z, cy = y + chim.y;
      this.emitters.push(dt => {
        if (Math.random() < dt * 5) this.fx.emit(cx + (Math.random() - 0.5) * 0.1, cy, cz, {
          vx: 0.25 + Math.random() * 0.15, vy: 0.45 + Math.random() * 0.2, vz: -0.05, color: Math.random() < 0.5 ? 0xd6d2cc : 0xbab5ae,
          size: 2 + Math.floor(Math.random() * 3), life: 3.2, alpha: 0.75, shrink: -2,
        });
      });
      const lamp = new THREE.PointLight(0xffa84a, 0, 5, 2);
      cabin.updateMatrixWorld(true);
      lamp.position.copy(cabin.localToWorld(new THREE.Vector3(0.66, 1.75, 0.42)));
      this.addLamp(lamp, 3.2, 0.08, 'window');
      // firewood stacked beside the cabin's end wall, its cut ends to the board and well clear of the kerb
      const [px, pz] = near(S.cabin, -2.2, -0.82);
      add(P.logPileGeometry(5), px, pz, Math.PI / 3 + 0.04, 0.8);
      this.covers.push({ kind: 'pile', x: px, z: pz, s: 0.8 });
      this.firewood = { x: px, z: pz };       // where the keeper goes to look it over (keeper.js)
      add(P.fenceGeometry(2.2, 3), ...near(S.cabin, 1.6, 1.6), -0.5);
      add(P.stumpGeometry(), ...near(S.cabin, 1.9, 0.2), 1.2, 0.9);
    }

    // Woodsman's camp on the near bank.
    {
      const s = S.camp;
      this.campfire = this.addFire(s.x + 0.4, s.z + 0.35, height, 1.0);
      // the tent and the wood stand back from the kerb, off the way the Woodsman walks along it
      const spot = (along, out) => [s.x + along * SQ3 / 2 - out / 2, s.z + along / 2 + out * SQ3 / 2];
      const [px, pz] = spot(-1.12, 0.3);
      add(P.logPileGeometry(3), px, pz, Math.PI / 3 + 0.08);
      this.covers.push({ kind: 'pile', x: px, z: pz, s: 1 });
      add(P.sawhorseGeometry(), s.x - 0.32, s.z + 0.15, Math.PI / 3 - 0.06);
      add(P.stumpGeometry(), s.x + 1.2, s.z - 0.6, 0.6);
      add(P.tentGeometry(), ...spot(-2.42, 0.55), 0.25, 1.1);
      this.campSpot = { x: s.x + 0.95, z: s.z + 0.55 };
    }

    // Mason's quarry beside the lower falls.
    {
      const s = S.quarry;
      add(P.stoneBlocksGeometry(4), s.x - 0.2, s.z - 0.5, 0.3);
      add(P.derrickGeometry(), s.x + 0.9, s.z - 0.9, 2.4, 0.9);
      const b = add(P.brazierGeometry(), s.x + 0.5, s.z + 0.5, 0);
      this.brazier = this.addFire(s.x + 0.5, s.z + 0.5, height, 0.7, 0.66);
      b.userData.tap = 'fire'; b.userData.fire = this.brazier;
      this.quarrySpot = { x: s.x - 0.35, z: s.z + 0.6 };
    }
  }

  // A fire: flame mesh, flickering light, embers and smoke.
  addFire(x, z, height, scale = 1, lift = 0.05) {
    const y = height(x, z) + lift;
    let ring = null;
    if (lift < 0.1) {
      ring = new THREE.Mesh(P.campfireGeometry(), this.mat.prop);
      ring.position.set(x, height(x, z), z); ring.scale.setScalar(scale);
      ring.receiveShadow = true;
      this.root.add(ring);
    }
    const flame = new THREE.Mesh(this.geo.flame, this.mat.flame);
    flame.position.set(x, y, z); flame.scale.setScalar(scale);
    flame.userData.base = scale;
    flame.layers.set(1);
    this.root.add(flame);
    this.flames.push(flame);
    const light = new THREE.PointLight(0xff8a3a, 0, 7, 2);
    light.position.set(x, y + 0.5 * scale, z);
    this.addLamp(light, 5.5 * scale, 0.35, 'fire');
    // `boost` grows the fire (flame, light, embers) as its side's chain reaches across the gorge
    const fire = { x, y, z, light, scale, flame, lamp: this.lamps[this.lamps.length - 1], boost: 1, target: 1 };
    this.fires.push(fire);
    for (const m of [ring, flame]) if (m) { m.userData.tap = 'fire'; m.userData.fire = fire; }
    this.emitters.push(dt => {
      const k = scale * fire.boost;
      if (Math.random() < dt * 9 * k * fire.boost) this.fx.emit(x + (Math.random() - 0.5) * 0.2 * k, y + 0.25 * k, z + (Math.random() - 0.5) * 0.2 * k, {
        vx: (Math.random() - 0.5) * 0.3, vy: 0.9 + Math.random() * 0.8 * fire.boost, vz: (Math.random() - 0.5) * 0.3,
        color: Math.random() < 0.5 ? 0xffb347 : 0xff7a2a, size: 1, life: 0.8 + Math.random() * 0.9, gravity: -0.2, drag: 0.6, flicker: 0.4,
      });
      if (Math.random() < dt * 3 * k) this.fx.emit(x, y + 0.5 * k, z, {
        vx: 0.12, vy: 0.4, vz: -0.03, color: 0x8f8a85, size: 2 + Math.floor(Math.random() * 2), life: 2.2, alpha: 0.55, shrink: -2,
      });
    });
    return fire;
  }

  // Grow or settle a fire (1 = as built); it eases there over a few seconds.
  setFireBoost(fire, v, instant = false) {
    if (!fire) return;
    fire.target = v;
    if (instant) this.applyFire(fire, v);
  }
  applyFire(fire, v) {
    fire.boost = v;
    fire.flame.userData.base = fire.scale * v;
    fire.lamp.base = 5.5 * fire.scale * (0.6 + 0.4 * v);
    fire.light.position.y = fire.y + 0.5 * fire.scale * v;
  }

  // The keeper's windows, and the corner of the cabin behind them (window-seat.js). A tap there is a tap on
  // his notebook. What gets moved about in there (stool, mug, book) is the keeper's to move (keeper.js).
  furnish(cabin) {
    const put = (geo, mat, cast = true) => {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = cast; m.receiveShadow = true;
      m.userData.tap = 'window';
      cabin.add(m);
      return m;
    };
    put(N.windowFrameGeometry(), this.mat.prop).userData.tap = 'cabin';
    put(N.roomGeometry(), this.mat.prop, false);
    put(N.lampGlassGeometry(), this.mat.lampglass, false);
    this.room = { stool: put(N.stoolGeometry(), this.mat.prop, false), mug: put(N.mugGeometry(), this.mat.prop, false), book: put(N.shutBookGeometry(), this.mat.prop, false), open: put(N.openBookGeometry(), this.mat.prop, false) };
  }

  addLamp(light, base, flicker, kind) {
    light.castShadow = false;
    this.scene.add(light);
    this.lamps.push({ light, base, flicker, kind, phase: Math.random() * 100 });
    return light;
  }

  fitShadow() {
    const L = this.layout, n = this.n;
    const s = this.sun.shadow.camera;
    const ext = (n - 1) * SQ3 / 2 + 7;
    s.left = -ext; s.right = ext; s.top = ext; s.bottom = -ext;
    s.near = 0.5; s.far = 80;
    s.updateProjectionMatrix();
  }

  // Fog starts a little behind the board (which sits at the camera's focus distance).
  setCameraDistance(d) {
    this.scene.fog.near = d + 7;
    this.scene.fog.far = d + 42;
  }

  // ---- Time of day ------------------------------------------------------------------------------

  setTime(name, instant = false) {
    this.setTimePreset(TIMES[name] || TIMES.day, instant);
    this.todName = name;
  }

  // Blend towards any preset (e.g. one from timeAt()).
  setTimePreset(preset, instant = false) {
    this.todTarget = preset;
    if (instant) { this.tod = { ...preset }; for (const key of TRIPLES) this.tod[key] = [...preset[key]]; }
  }

  get nightness() { return clamp((this.tod.lamp - 0.4) / 1.6, 0, 1); }

  applyTime(dt) {
    const T = this.todTarget, cur = this.tod;
    const k = Math.min(1, dt * 1.6);
    const mixC = (a, b) => _c1.setHex(a).lerp(_c2.setHex(b), k).getHex();
    for (const key of ['sunColor', 'sky', 'ground', 'fog', 'water']) cur[key] = mixC(cur[key], T[key]);
    for (const key of LEVELS) cur[key] = lerp(cur[key], T[key], k);
    for (const key of TRIPLES) cur[key] = cur[key].map((v, i) => lerp(v, T[key][i], k));
    this.boardFill.value.setRGB(...cur.fill).multiplyScalar(this.clarity);

    this.sun.color.setHex(cur.sunColor);
    this.sun.intensity = cur.sunI;
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    this.sun.position.set(cur.sun[0] * cy + cur.sun[2] * sy, cur.sun[1], -cur.sun[0] * sy + cur.sun[2] * cy);
    this.sun.target.position.set(0, 0, 0);
    this.hemi.color.setHex(cur.sky);
    this.hemi.groundColor.setHex(cur.ground);
    this.hemi.intensity = cur.hemiI;
    this.scene.fog.color.setHex(cur.fog);
    this.scene.background.setHex(cur.fog);
    if (this.waterMat) this.waterMat.uniforms.tint.value.setHex(cur.water);
    if (this.fallMat) this.fallMat.uniforms.tint.value.setHex(cur.water);
    for (const m of [this.cloudMat, this.wispMat]) if (m) m.uniforms.color.value.setHex(cur.fog);
    const w = clamp(cur.window, 0, 2);
    this.mat.window.color.setRGB(1.0 * Math.min(1, 0.45 + w * 0.5), 0.7 * Math.min(1, 0.4 + w * 0.5), 0.3 * Math.min(1, 0.3 + w * 0.5));
    // the room inside, seen through an open door: dark by day, warm with lamplight after dusk
    this.mat.lampglass.color.copy(LAMP_OUT).lerp(LAMP_LIT, clamp(w, 0, 1));
    this.mat.doorway.color.copy(DOORWAY_DARK).lerp(DOORWAY_LIT, clamp((w - 0.5) / 1.1, 0, 1));
  }

  // The picture's contrast, less what the evening lets go.
  get contrast() { return this.tod.grade[1] - this.tod.soft * this.clarity; }

  // Give a material the board's soft evening light: even, but a little stronger from above, so shapes
  // keep their form.
  lit(material) {
    const before = material.onBeforeCompile, key = material.customProgramCacheKey();
    material.onBeforeCompile = (sh, r) => {
      before.call(material, sh, r);
      sh.uniforms.boardFill = this.boardFill;
      sh.fragmentShader = 'uniform vec3 boardFill;\n' + sh.fragmentShader.replace('#include <opaque_fragment>',
        `outgoingLight += diffuseColor.rgb * boardFill * (0.6 + 0.4 * max(0.0, dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)));
        #include <opaque_fragment>`);
    };
    material.customProgramCacheKey = () => 'lit-' + key;
    return material;
  }

  // ---- Animation --------------------------------------------------------------------------------

  // The falls throw up a burst of spray (a victory's last flourish); it settles over a few seconds.
  mistBurst() { this.mist = 1; }

  // `still` (reduced motion): the water, the fires and the flags go on, and nothing else is stirred up.
  update(dt, { still = false } = {}) {
    this.time += dt;
    if (this.mist > 0) this.mist = Math.max(0, this.mist - dt * 0.35);
    const t = this.time;
    this.applyTime(dt);
    for (const m of [this.waterMat, this.fallMat]) if (m) { m.uniforms.time.value = t; m.uniforms.grain.value = this.fine ? WATER_GRAIN.fine : WATER_GRAIN.usual; }
    for (const m of [this.cloudMat, this.wispMat]) if (m) m.uniforms.time.value = t;
    for (const fire of this.fires) if (fire.boost !== fire.target) {
      const d = fire.target - fire.boost, step = dt * 0.5;
      this.applyFire(fire, Math.abs(d) <= step ? fire.target : fire.boost + Math.sign(d) * step);
    }
    for (const f of this.flames) {
      const b = f.userData.base;
      f.scale.set(b * (0.9 + 0.15 * Math.sin(t * 13 + f.id)), b * (0.85 + 0.3 * Math.abs(Math.sin(t * 9.3 + f.id * 2))), b * (0.9 + 0.12 * Math.sin(t * 11 + 1)));
      f.rotation.y = Math.sin(t * 3 + f.id) * 0.3;
    }
    for (const l of this.lamps) {
      const flick = 1 - l.flicker * (0.5 + 0.5 * Math.sin(t * 17 + l.phase) * Math.sin(t * 7.3 + l.phase * 2));
      const scale = l.kind === 'fire' ? Math.max(0.6, this.tod.lamp) : l.kind === 'window' ? this.tod.window : this.tod.lamp;
      if (l.flare) l.flare = Math.max(0, l.flare - dt * 0.9);   // a fire stirred up by a tap flares, and settles (taps.js)
      l.light.intensity = l.base * flick * scale * (1 + (l.flare || 0));
    }
    for (const e of this.emitters) e(dt);
    // banners stir in the breeze off the falls
    for (const c of this.cloths) {
      const a = c.mesh.geometry.attributes.position, b = c.base;
      for (let i = 0; i < a.count; i++) {
        const x = b[i * 3], y = b[i * 3 + 1];
        const free = clamp(-y / 0.62, 0, 1) * 0.6 + clamp((x + 0.19) / 0.38, 0, 1) * 0.4;
        a.setZ(i, b[i * 3 + 2] + Math.sin(t * 3.1 + x * 9 + y * 4 + c.phase) * 0.045 * free);
      }
      a.needsUpdate = true;
      c.mesh.geometry.computeVertexNormals();
    }
    // fireflies at dusk and night
    if (!still && this.tod.flies > 0.05 && Math.random() < dt * 4 * this.tod.flies) {
      const s = this.spots[Math.random() < 0.5 ? 'camp' : 'cabin'];
      this.fx.emit(s.x + (Math.random() - 0.5) * 6, this.heightAt(s.x, s.z) + 0.3 + Math.random() * 0.8, s.z + (Math.random() - 0.5) * 5, {
        vx: (Math.random() - 0.5) * 0.3, vy: (Math.random() - 0.5) * 0.15, vz: (Math.random() - 0.5) * 0.3,
        color: 0xe8ff8a, size: 1, life: 2.5 + Math.random() * 2, alpha: 1, flicker: 0.5, drag: 0.1,
      });
    }
  }
}

function inPoly(poly, x, y) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const _c1 = new THREE.Color(), _c2 = new THREE.Color();
const LAMP_OUT = new THREE.Color(0xa79468), LAMP_LIT = new THREE.Color(0xffd98a);      // the lamps on the keeper's tables
const DOORWAY_DARK = new THREE.Color(0x1a110a);
const DOORWAY_LIT = new THREE.Color(0xa0581e);
const _spray = new THREE.Color(), _white = new THREE.Color(1, 1, 1);

// ---- Shaders ------------------------------------------------------------------------------------

const NOISE_GLSL = /* glsl */`
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
`;

// The river's look, shared with the falls so that one runs into the other: water in blocks a tenth of a
// unit wide (in the Sharp picture as fine as the grain of the stones, the same ripples with crisper edges), deep blue in the middle and paler over the shallows, with soft-toned ripples drawn out
// along the current. `ripple` is their height, 0 to 1; the taller it is, the paler the water.
const WATER_GRAIN = { usual: 10, fine: 54 };
const RIVER_COLORS = () => ({ deep: { value: new THREE.Color(0x1c4f66) }, shallow: { value: new THREE.Color(0x3a8fa0) }, foam: { value: new THREE.Color(0xeaf7f4) } });
const RIVER_GLSL = /* glsl */`
  ${NOISE_GLSL}
  uniform float grain;                       // blocks to a unit
  const vec2 FLOW = vec2(0.866, 0.5);
  vec2 along(vec2 p) { return vec2(dot(p, FLOW), dot(p, vec2(-FLOW.y, FLOW.x))); }
  // In finer blocks the same shapes show their edges: this frays them a little, as water's are.
  float fray(vec2 p) { return grain > 11.0 ? (vnoise(p) - 0.5) * 0.11 + (vnoise(p * 2.3 + 4.0) - 0.5) * 0.06 : 0.0; }
  float ripple(vec2 q, float time) {
    return vnoise(vec2(q.x * 1.3 - time * 0.9, q.y * 4.0)) * 0.6 + vnoise(vec2(q.x * 3.1 - time * 1.7, q.y * 7.0 + 3.0)) * 0.4 + fray(vec2(q.x * 5.0 - time * 2.2, q.y * 17.0));
  }
  vec3 riverBed(float depth) { return mix(shallow, deep, clamp(depth / 1.1, 0.0, 1.0)); }
  float ripples(float n) { return step(0.68, n) * 0.09 + step(0.8, n) * 0.08; }
  float shoreFoam(float depth, vec2 q, float time) { return step(depth, 0.12 + 0.07 * sin(time * 2.0 + q.x * 5.0 + q.y * 3.0)); }
`;

function makeWaterMaterial() {
  return new THREE.ShaderMaterial({
    fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      time: { value: 0 }, grain: { value: 10 }, tint: { value: new THREE.Color(0xc8ecf0) }, ...RIVER_COLORS(),
      foot: { value: new THREE.Vector3(0, 0, 0) }, away: { value: new THREE.Vector2(1, 0) },   // where the upper falls land (x, z, half their width), and the way they face
    }]),
    vertexShader: /* glsl */`
      attribute float depth;
      varying float vDepth;
      varying vec3 vWorld;
      #include <fog_pars_vertex>
      void main() {
        vDepth = depth;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        vec4 mvPosition = viewMatrix * w;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */`
      uniform float time;
      uniform vec3 tint, deep, shallow, foam, foot;
      uniform vec2 away;
      varying float vDepth;
      varying vec3 vWorld;
      ${RIVER_GLSL}
      #include <fog_pars_fragment>
      void main() {
        vec2 p = floor(vWorld.xz * grain) / grain;
        vec2 q = along(p);
        float n = ripple(q, time);
        vec3 col = riverBed(vDepth);
        // below the falls the water churns: the same ripples, stirred up until they break white
        vec2 f = p - foot.xy;
        float out_ = dot(f, away), side = max(0.0, abs(dot(f, vec2(-away.y, away.x))) - foot.z);
        float churn = foot.z > 0.0 && vWorld.y < 0.0 && out_ > -0.6 ? 1.0 - smoothstep(0.0, 2.6, length(vec2(max(out_, 0.0), side * 1.6))) : 0.0;
        float white = ripples(n), froth = 0.0;
        if (churn > 0.02) {
          float boil = vnoise(vec2(q.x * 2.6 - time * 1.2, q.y * 3.4)) * 0.6 + vnoise(q * 6.0 - vec2(time * 2.0, 0.0)) * 0.4;
          float c = boil * 0.8 + churn * churn * 0.42 + fray(q * vec2(9.0, 13.0) - vec2(time * 2.6, 0.0));
          white = max(white, step(0.58, c) * 0.09 + step(0.68, c) * 0.09);
          froth = step(0.77, c) * 0.4 + step(0.87, c) * 0.45;
        }
        col = mix(col + white, foam, froth);
        col = mix(col, foam, shoreFoam(vDepth, q, time) * 0.9);
        float sp = step(0.992, hash(floor(vWorld.xz * 6.0) + floor(time * 4.0)));
        if (grain > 11.0) { vec2 g = abs(fract((floor(vWorld.xz * grain) + 0.5) / grain * 6.0) - 0.5); sp *= step(g.x + g.y + 2.4 * min(g.x, g.y), 0.5); }   // a four-pointed glint
        col += sp * 0.5;
        col *= tint;
        gl_FragColor = vec4(col, 1.0);
        #include <fog_fragment>
      }
    `,
  });
}

// Falling water: the river itself, tipped over the edge. It leaves the lip in the river's colours, blocks
// and ripples and at the river's pace, then gathers speed, which draws the ripples out into long soft
// strands. It pales as it thins, frays to white down its sides, and breaks up in foam at the foot.
function makeFallMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { time: { value: 0 }, grain: { value: 10 }, tint: { value: new THREE.Color(0xc8ecf0) }, ...RIVER_COLORS() },
    vertexShader: /* glsl */`
      attribute vec2 fall;
      attribute vec3 lip;
      attribute vec2 run;
      varying vec2 vUv, vFall, vRun;
      varying vec3 vLip;
      void main() { vUv = uv; vFall = fall; vLip = lip; vRun = run; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */`
      uniform float time;
      uniform vec3 tint, deep, shallow, foam;
      varying vec2 vUv, vFall, vRun;
      varying vec3 vLip;
      ${RIVER_GLSL}
      const float PACE = 0.7, PULL = 1.1;                            // the river's pace, and how fast it quickens
      void main() {
        float span = vFall.x, above = floor(vFall.y * grain) / grain;
        float x = (floor(vUv.x * span * grain) + 0.5) / grain, d = floor(vUv.y * grain) / grain, drop = max(d, 0.0);
        float edge = min(x, span - x), k = clamp(span / 4.0, 0.45, 1.0);   // narrow falls, narrower foam
        // how long this water has been falling: patterns laid out in that time stretch as it speeds up
        float since = (sqrt(PACE * PACE + 2.0 * PULL * drop) - PACE) / PULL;
        // the river's own ripples, carried over the lip (in the river's blocks on the flat, then in the
        // sheet's own)...
        vec2 q = along(vUv.y < 0.0 ? floor(vLip.xy * grain) / grain : vLip.xy + vRun * (x - vUv.x * span));
        float n = ripple(vec2(q.x + since * PACE, q.y), time);
        // ...draw together into strands: broad ones, and finer ones between them
        float s = vnoise(vec2(x * 2.4 + 5.0, (since - time) * 1.25)) * 0.58 + vnoise(vec2(x * 5.2, (since - time) * 2.3 + 9.0)) * 0.42;
        // (and in fine blocks, threads within the strands, or their outlines would look like islands)
        if (grain > 11.0) s += (vnoise(vec2(x * 13.0, (since - time) * 1.25 + 3.0)) - 0.5) * 0.3 + (vnoise(vec2(x * 29.0, (since - time) * 2.3)) - 0.5) * 0.16;
        n = mix(n, s, smoothstep(0.0, 0.5, drop));
        // the more it has broken up, the paler: lower down, along the sides and at the foot
        float air = 0.07 * smoothstep(0.3, 5.0, drop)
          + 0.34 * (1.0 - smoothstep(0.0, 0.42 * k, edge)) * smoothstep(-0.05, 0.4, drop)
          + 0.46 * (1.0 - smoothstep(0.0, 1.3 * k, above));
        vec3 col = mix(riverBed(vLip.z), shallow, 0.42 * smoothstep(0.0, 1.0, drop));
        // broad, slow folds in the sheet
        float fold = vnoise(vec2(x * 1.1 + 11.0, since * 0.5 - time * 0.12));
        col *= 1.0 - 0.13 * step(0.54, fold) * smoothstep(0.2, 0.8, drop);
        col *= 1.0 - 0.2 * step(0.15, d) * (1.0 - smoothstep(0.2, 1.1, d));   // in shade just under the brink
        float m = n + air;
        col += step(0.55, m) * 0.07 + step(0.65, m) * 0.1;
        col = mix(col, foam, step(0.77, m) * 0.5 + step(0.9, m) * 0.35);
        // the brink: a thin gleam where the water turns over, brighter where a ripple goes through it
        col += step(0.0, d) * step(d, 0.05) * (0.1 + step(0.5, n) * 0.1);
        col = mix(col, foam, step(d, -0.01) * shoreFoam(vLip.z, q, time) * 0.9);
        gl_FragColor = vec4(col * tint, 1.0);
      }
    `,
  });
}

function makeCloudMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      time: { value: 0 }, color: { value: new THREE.Color(0xc6d9de) }, plunge: { value: new THREE.Vector3(0, 0, 0) },
      wisp: { value: 0 },   // 0: the solid bank; 1: the loose wisps drifting above it
    },
    vertexShader: /* glsl */`
      varying vec3 vWorld;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }
    `,
    fragmentShader: /* glsl */`
      uniform float time, wisp;
      uniform vec3 color, plunge;
      varying vec3 vWorld;
      ${NOISE_GLSL}
      float billow(vec2 p) { return vnoise(p) * 0.66 + vnoise(p * 2.2 + 7.3) * 0.34; }
      void main() {
        vec2 drift = vec2(0.866, 0.5) * time * (0.04 + wisp * 0.05);
        vec2 p = vWorld.xz * (0.17 + wisp * 0.1) - drift + wisp * 11.0;
        float n = billow(p);
        // Light from the upper left: the side of a billow facing it is lit, the far side shaded.
        float g = n - billow(p + vec2(-0.12, -0.12));
        vec3 deep = color * vec3(0.6, 0.64, 0.74), shade = color * vec3(0.74, 0.77, 0.84), body = color * 0.88, lit = color * 1.1;
        vec3 col;
        if (wisp > 0.5) {
          if (n < 0.62) discard;                      // a hard-edged wisp, not a see-through haze
          col = mix(body, lit, step(-0.01, g));
        } else {
          col = mix(shade, body, step(0.42, n));
          col = mix(col, lit, step(0.55, n) * step(0.0, g));
          col = mix(col, deep, step(n, 0.3));
          // churning white where the falls plunge in
          float r = length(vWorld.xz - plunge.xy) / max(1.0, plunge.z * 0.7 + 0.5);
          float boil = vnoise(vWorld.xz * 0.9 + vec2(time * 0.5, -time * 0.3));
          float foam = step(r, 0.35 + 0.45 * boil) * step(0.001, plunge.z);
          col = mix(col, color * 1.22, foam);
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}
