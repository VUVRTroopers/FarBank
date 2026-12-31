// Props for the diorama, each built as one merged, vertex-coloured geometry.

import THREE from './three.js';
import { part, merge, box, cyl, cone, ico, dodeca } from './geo.js';
import { FRONT, END, around } from './window-seat.js';
import { rng } from './textures.js';

export const C = {
  bark: 0x4a2f1c, barkDark: 0x36210f, logEnd: 0xc8955a, logEndDark: 0x9c6b3a,
  plank: 0x8a5a33, plankDark: 0x5e3a1f, roof: 0x5a3324, roofDark: 0x40231a,
  stone: 0x8d8a82, stoneDark: 0x66635c, slate: 0x5f6f86, slateLight: 0x8394ad,
  iron: 0x2e2b2a, rope: 0xb59a6a, canvas: 0xd8c9a3,
  red: 0xb8322a, redDark: 0x7e1f1b, blue: 0x2f62a8, blueDark: 0x1d3f73, cream: 0xf0e2c0,
  pine1: 0x1f4a33, pine2: 0x2b6340, pine3: 0x3c7f4a, pine4: 0x5a9c55, trunk: 0x5b3a22,
  leaf1: 0x3e7d3a, leaf2: 0x5d9c43, leaf3: 0x8ab84f, rock1: 0x7d776c, rock2: 0x948d80, rock3: 0x5f5a52,
};

// A log lying along x, with lighter cut ends.
export function log(len, r, { at = [0, 0, 0], rot = [0, 0, 0], bark = C.bark, end = C.logEnd, seg = 6 } = {}) {
  const g = part(cyl(r, r, len, seg), { color: bark, at, rot: [rot[0], rot[1], rot[2] + Math.PI / 2] });
  // paint the end caps: their normals point along the log's axis
  const axis = new THREE.Vector3(1, 0, 0).applyEuler(new THREE.Euler(rot[0], rot[1], rot[2]));
  const n = g.attributes.normal, col = g.attributes.color, c = new THREE.Color(end);
  for (let i = 0; i < n.count; i++) {
    if (Math.abs(n.getX(i) * axis.x + n.getY(i) * axis.y + n.getZ(i) * axis.z) > 0.9) col.setXYZ(i, c.r, c.g, c.b);
  }
  return g;
}

export function pineGeometry() {
  const parts = [part(cyl(0.07, 0.1, 0.5, 5), { color: C.trunk, at: [0, 0.25, 0] })];
  const tiers = [[0.62, 0.75, 0.55, C.pine1], [0.5, 0.68, 0.95, C.pine2], [0.37, 0.6, 1.32, C.pine3], [0.22, 0.45, 1.64, C.pine4]];
  for (const [r, h, y, col] of tiers) parts.push(part(cone(r, h, 7), { color: col, at: [0, y, 0], rot: [0, y * 2.1, 0] }));
  return merge(parts);
}

export function roundTreeGeometry() {
  const parts = [part(cyl(0.06, 0.09, 0.6, 5), { color: C.trunk, at: [0, 0.3, 0] })];
  parts.push(part(ico(0.42, 0), { color: C.leaf1, at: [0, 0.82, 0], jitter: 0.1, seed: 2 }));
  parts.push(part(ico(0.3, 0), { color: C.leaf2, at: [0.18, 1.02, 0.1], jitter: 0.08, seed: 3 }));
  parts.push(part(ico(0.24, 0), { color: C.leaf3, at: [-0.12, 1.12, -0.05], jitter: 0.06, seed: 4 }));
  return merge(parts);
}

export function bushGeometry() {
  return merge([
    part(ico(0.22, 0), { color: C.leaf1, at: [0, 0.12, 0], jitter: 0.06, seed: 5 }),
    part(ico(0.16, 0), { color: C.leaf2, at: [0.15, 0.16, 0.05], jitter: 0.05, seed: 6 }),
  ]);
}

export function rockGeometry(seed = 1) {
  const r = rng(seed);
  return merge([
    part(dodeca(0.5), { color: C.rock1, scale: [1, 0.7, 0.9], jitter: 0.18, seed: seed * 7 }),
    part(dodeca(0.28), { color: C.rock2, at: [0.3 * r(), 0.25, 0.2 * r()], jitter: 0.1, seed: seed * 13 }),
  ]);
}

export const CHIMNEY = { x: 1.4, y: 2.72, z: -0.45 };
export function cabinGeometry() {
  const P = [];
  const W = 2.3, D = 1.8, H = 1.15, r = 0.1;
  P.push(part(box(W + 0.5, 0.22, D + 0.5), { color: C.stoneDark, at: [0, 0.11, 0] }));     // stone footing
  // log walls, ends crossing at the corners
  for (let i = 0; i < 6; i++) {
    const y = 0.3 + i * 0.19;
    const shade = i % 2 ? C.bark : C.barkDark;
    for (const [a, b] of around(FRONT, W + 0.36, y, r)) P.push(log(b - a, r, { at: [(a + b) / 2, y, D / 2], bark: shade }));
    P.push(log(W + 0.36, r, { at: [0, y, -D / 2], bark: shade }));
    for (const [a, b] of around(END, D + 0.36, y + 0.095, r)) P.push(log(b - a, r, { at: [W / 2, y + 0.095, (a + b) / 2], rot: [0, Math.PI / 2, 0], bark: shade }));
    P.push(log(D + 0.36, r, { at: [-W / 2, y + 0.095, 0], rot: [0, Math.PI / 2, 0], bark: shade }));
  }
  // gables: stacked shorter logs on the side walls
  for (let i = 0; i < 4; i++) {
    const y = 0.3 + H + i * 0.19, len = D * (1 - (i + 0.6) / 4.2);
    for (const [a, b] of around(END, len, y, r * 0.95)) P.push(log(b - a, r * 0.95, { at: [W / 2, y, (a + b) / 2], rot: [0, Math.PI / 2, 0] }));
    P.push(log(len, r * 0.95, { at: [-W / 2, y, 0], rot: [0, Math.PI / 2, 0] }));
  }
  // roof: two slabs + ridge
  const pitch = 0.62, slab = (D / 2 + 0.35) / Math.cos(pitch);
  const ridgeY = 0.3 + H + 0.95;
  // (x from a to b, and d from the ridge down: the front one is in three parts, cut short over the window there)
  const slope = (s, a, b, d0, d1, over = 0) => {
    const d = (d0 + d1) / 2;
    P.push(part(box(b - a, 0.12, d1 - d0), { color: C.roof, at: [(a + b) / 2, ridgeY - Math.sin(pitch) * d, s * Math.cos(pitch) * d], rot: [s * pitch, 0, 0] }));
    for (let k = 0; k < 4; k++) {   // shingle rows
      const row = (k + 0.5) / 4 * slab;
      if (row > d0 && row < d1) P.push(part(box(b - a + over, 0.04, 0.05), { color: C.roofDark, at: [(a + b) / 2, ridgeY - Math.sin(pitch) * row + 0.07, s * Math.cos(pitch) * row], rot: [s * pitch, 0, 0] }));
    }
  };
  // in front the eaves come out only as far as that window's own gable does
  const E = W / 2 + 0.35, gap = [FRONT.from - 0.07, FRONT.to + 0.07], cut = 0.8 / Math.cos(pitch), eave = 1.1 / Math.cos(pitch);
  slope(-1, -E, E, 0, slab, 0.02);
  slope(1, -E, E, 0, cut, 0.02);
  slope(1, -E, gap[0], cut, eave); slope(1, gap[1], E, cut, eave);
  P.push(log(W + 0.8, 0.08, { at: [0, ridgeY + 0.04, 0], bark: C.roofDark, end: C.logEndDark }));
  // chimney
  P.push(part(box(0.42, 2.6, 0.42), { color: C.stone, at: [CHIMNEY.x, 1.3, CHIMNEY.z] }));
  P.push(part(box(0.5, 0.12, 0.5), { color: C.stoneDark, at: [CHIMNEY.x, 2.62, CHIMNEY.z] }));
  // door frame and step (the door itself hangs on its own hinge: cabinDoorGeometry)
  P.push(part(box(0.06, 0.86, 0.07), { color: C.barkDark, at: [-0.61, 0.69, D / 2 + 0.1] }));
  P.push(part(box(0.06, 0.86, 0.07), { color: C.barkDark, at: [-0.09, 0.69, D / 2 + 0.1] }));
  P.push(part(box(0.58, 0.07, 0.08), { color: C.barkDark, at: [-0.35, 1.115, D / 2 + 0.1] }));
  P.push(part(box(0.7, 0.1, 0.35), { color: C.plank, at: [-0.35, 0.24, D / 2 + 0.38] }));
  return merge(P);
}
// The cabin door, in the cabin's own frame: it hangs from a hinge on its left edge; open, it swings out.
export const CABIN_DOOR = { hinge: [-0.58, 0.3, 1.0 + 0.055], width: 0.46, height: 0.8, open: -1.75 };
export function cabinDoorGeometry() {
  const { width: w, height: h } = CABIN_DOOR, P = [];
  const shades = [C.plankDark, 0x6a4325, 0x583619];
  for (let i = 0; i < 3; i++) P.push(part(box(w / 3 - 0.006, h, 0.045), { color: shades[i], at: [w / 6 + (i * w) / 3, h / 2, 0] }));
  for (const y of [0.16, 0.62]) P.push(part(box(w - 0.04, 0.06, 0.03), { color: C.plank, at: [w / 2, y, 0.035] }));
  P.push(part(box(0.05, 0.4, 0.03), { color: C.plank, at: [w / 2, 0.39, 0.035], rot: [0, 0, -0.95] }));
  P.push(part(box(0.03, 0.06, 0.03), { color: 0x2b2622, at: [w - 0.07, 0.42, 0.045] }));      // the latch
  return merge(P);
}
// The doorway behind it: dark by day, lamplit after dusk (see the doorway material in world.js).
export function cabinDoorwayGeometry() {
  // shaded top to bottom: the room's ceiling in shadow, its floor catching the stove's glow
  const g = part(box(CABIN_DOOR.width - 0.02, CABIN_DOOR.height - 0.01, 0.02), { color: 0xffffff, at: [-0.35, 0.29 + 0.395, 1.0 + 0.012] });
  const pos = g.attributes.position, col = g.attributes.color, y0 = 0.29, h = CABIN_DOOR.height;
  for (let i = 0; i < pos.count; i++) {
    const k = 1 - 0.7 * Math.min(1, Math.max(0, (pos.getY(i) - y0) / h));
    col.setXYZ(i, col.getX(i) * k, col.getY(i) * k, col.getZ(i) * k);
  }
  return g;
}
// The pane of the small window at the far end (drawn with an unlit, glowing material). The two that can be
// looked in at are in window-seat.js.
export const cabinWindowGeometry = () => part(box(0.04, 0.32, 0.4), { color: 0xffffff, at: [-1.16, 0.82, -0.3] });

export function campfireGeometry() {
  const P = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    P.push(part(dodeca(0.09), { color: i % 2 ? C.rock1 : C.rock3, at: [Math.cos(a) * 0.3, 0.05, Math.sin(a) * 0.3], jitter: 0.03, seed: i + 3 }));
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    P.push(log(0.42, 0.045, { at: [Math.cos(a) * 0.08, 0.1, Math.sin(a) * 0.08], rot: [0, -a, 0.45], bark: C.barkDark, end: 0x3a2412 }));
  }
  P.push(part(cyl(0.16, 0.2, 0.04, 7), { color: 0x2a1c14, at: [0, 0.02, 0] }));
  return merge(P);
}

// Flame: three nested cones; animated by scaling.
export function flameGeometry() {
  return merge([
    part(cone(0.16, 0.42, 5), { color: 0xff6a1a, at: [0, 0.21, 0] }),
    part(cone(0.11, 0.34, 5), { color: 0xffa62b, at: [0.02, 0.19, 0.01], rot: [0, 0.6, 0] }),
    part(cone(0.06, 0.22, 4), { color: 0xffe27a, at: [0, 0.13, 0] }),
  ]);
}

export function logPileGeometry(seed = 2) {
  const P = [], r = rng(seed);
  const rows = [[0, 4], [1, 3], [2, 2], [3, 1]];
  for (const [row, count] of rows) {
    for (let i = 0; i < count; i++) {
      const z = (i - (count - 1) / 2) * 0.2;
      P.push(log(1.1 + r() * 0.1, 0.095, { at: [r() * 0.06, 0.095 + row * 0.165, z], rot: [0, (r() - 0.5) * 0.08, 0], bark: r() < 0.5 ? C.bark : C.barkDark }));
    }
  }
  P.push(part(box(0.06, 0.5, 0.06), { color: C.plankDark, at: [0.4, 0.25, 0.48] }));
  P.push(part(box(0.06, 0.5, 0.06), { color: C.plankDark, at: [0.4, 0.25, -0.48] }));
  return merge(P);
}

export function sawhorseGeometry() {
  const P = [];
  for (const x of [-0.32, 0.32]) {
    P.push(part(box(0.05, 0.5, 0.05), { color: C.plank, at: [x, 0.22, 0.1], rot: [0.35, 0, 0] }));
    P.push(part(box(0.05, 0.5, 0.05), { color: C.plank, at: [x, 0.22, -0.1], rot: [-0.35, 0, 0] }));
  }
  P.push(part(box(0.8, 0.07, 0.07), { color: C.plankDark, at: [0, 0.44, 0] }));
  P.push(log(1.2, 0.1, { at: [0.05, 0.57, 0], rot: [0, 0.12, 0] }));
  return merge(P);
}

export function stumpGeometry() {
  return merge([
    part(cyl(0.22, 0.27, 0.32, 7), { color: C.bark, at: [0, 0.16, 0] }),
    part(cyl(0.21, 0.21, 0.02, 7), { color: C.logEnd, at: [0, 0.325, 0] }),
    part(box(0.04, 0.5, 0.04), { color: 0x8a6440, at: [0.04, 0.5, 0.02], rot: [0, 0, -0.35] }),
    part(box(0.18, 0.1, 0.03), { color: 0x9aa3ab, at: [-0.04, 0.36, 0.02], rot: [0, 0, -0.35] }),
  ]);
}

export function stoneBlocksGeometry(seed = 4) {
  const P = [], r = rng(seed);
  const spots = [[0, 0, 0], [0.48, 0, 0.05], [-0.46, 0, -0.04], [0.02, 0.3, 0.02], [0.45, 0.3, 0.02], [0.2, 0.6, 0.0], [0.9, 0, -0.5], [-0.8, 0, 0.45]];
  for (const [x, y, z] of spots) {
    P.push(part(box(0.44, 0.28, 0.3), { color: r() < 0.5 ? C.slate : C.slateLight, at: [x, y + 0.14, z], rot: [0, (r() - 0.5) * 0.3, 0] }));
  }
  // mallet and chisels on the pile
  P.push(part(box(0.05, 0.05, 0.4), { color: 0x8a6440, at: [0.1, 0.77, 0.05], rot: [0, 0.5, 0] }));
  P.push(part(box(0.14, 0.12, 0.12), { color: C.plankDark, at: [0.0, 0.8, 0.2] }));
  return merge(P);
}

export function derrickGeometry() {
  const P = [];
  const H = 2.2;
  P.push(part(box(0.09, H, 0.09), { color: C.plank, at: [0, H / 2, 0] }));
  P.push(part(box(0.07, 1.6, 0.07), { color: C.plankDark, at: [0.45, 0.75, 0.3], rot: [-0.25, 0, 0.35] }));
  P.push(part(box(0.07, 1.6, 0.07), { color: C.plankDark, at: [-0.4, 0.75, 0.35], rot: [-0.25, 0, -0.3] }));
  P.push(part(box(0.07, 1.8, 0.07), { color: C.plankDark, at: [0, 0.8, -0.5], rot: [0.32, 0, 0] }));
  P.push(part(box(1.7, 0.08, 0.08), { color: C.plank, at: [0.65, H - 0.25, 0], rot: [0, 0, 0.18] }));
  P.push(part(box(0.02, 0.8, 0.02), { color: C.rope, at: [1.42, H - 0.5, 0] }));
  P.push(part(box(0.3, 0.22, 0.24), { color: C.slateLight, at: [1.42, H - 1.0, 0] }));
  P.push(part(box(0.28, 0.2, 0.28), { color: C.plankDark, at: [0, 0.22, 0] }));   // winch box
  return merge(P);
}

export function brazierGeometry() {
  const P = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    P.push(part(box(0.04, 0.55, 0.04), { color: C.iron, at: [Math.cos(a) * 0.14, 0.26, Math.sin(a) * 0.14], rot: [Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25] }));
  }
  P.push(part(cyl(0.24, 0.14, 0.16, 7), { color: C.iron, at: [0, 0.58, 0] }));
  P.push(part(cyl(0.2, 0.2, 0.02, 7), { color: 0x3a2418, at: [0, 0.66, 0] }));
  return merge(P);
}

export function lanternPostGeometry() {
  return merge([
    part(box(0.1, 1.15, 0.1), { color: C.plankDark, at: [0, 0.575, 0] }),
    part(box(0.38, 0.07, 0.07), { color: C.plankDark, at: [0.15, 1.12, 0] }),
    part(box(0.02, 0.1, 0.02), { color: C.iron, at: [0.29, 1.05, 0] }),
    part(box(0.16, 0.04, 0.16), { color: C.iron, at: [0.29, 0.98, 0] }),
    part(box(0.16, 0.04, 0.16), { color: C.iron, at: [0.29, 0.76, 0] }),
    part(box(0.03, 0.2, 0.03), { color: C.iron, at: [0.22, 0.87, 0.07] }),
    part(box(0.03, 0.2, 0.03), { color: C.iron, at: [0.36, 0.87, -0.07] }),
  ]);
}
export function lanternGlassGeometry() {
  return part(box(0.12, 0.18, 0.12), { color: 0xffffff, at: [0.29, 0.87, 0] });
}

// A banner: pole plus a cloth that the world animates (cloth returned separately).
export function bannerPoleGeometry(h = 1.5) {
  return merge([
    part(cyl(0.035, 0.045, h, 5), { color: C.plankDark, at: [0, h / 2, 0] }),
    part(box(0.05, 0.05, 0.42), { color: C.plankDark, at: [0, h - 0.04, 0.19] }),
    part(dodeca(0.05), { color: 0xd8b45a, at: [0, h + 0.03, 0] }),
  ]);
}
export function bannerClothGeometry(w = 0.38, h = 0.62) {
  const g = new THREE.PlaneGeometry(w, h, 4, 3);
  g.translate(0, -h / 2, 0);
  return g;
}

export function fenceGeometry(len = 2, posts = 3) {
  const P = [];
  for (let i = 0; i < posts; i++) P.push(part(box(0.08, 0.5, 0.08), { color: C.plankDark, at: [-len / 2 + (i * len) / (posts - 1), 0.25, 0] }));
  P.push(part(box(len, 0.05, 0.04), { color: C.plank, at: [0, 0.38, 0] }));
  P.push(part(box(len, 0.05, 0.04), { color: C.plank, at: [0, 0.2, 0] }));
  return merge(P);
}

export function tentGeometry() {
  const P = [];
  const L = 1.0, H = 0.62, W = 0.5;
  for (const s of [1, -1]) P.push(part(box(L, 0.03, Math.hypot(W, H)), { color: s > 0 ? C.canvas : 0xc4b58f, at: [0, H / 2, s * W / 2], rot: [s * (Math.PI / 2 - Math.atan2(H, W)), 0, 0] }));
  P.push(part(box(0.04, H + 0.1, 0.04), { color: C.plankDark, at: [L / 2, H / 2, 0] }));
  P.push(part(box(0.04, H + 0.1, 0.04), { color: C.plankDark, at: [-L / 2, H / 2, 0] }));
  return merge(P);
}
