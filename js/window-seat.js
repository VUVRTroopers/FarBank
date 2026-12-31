// The old man's window. There is a room behind it, the corner of the cabin he spends his days in, with a table,
// a stool and a lamp; keeper.js has him potter about in there, and now and then sit down to his notebook
// (book.js).
//
// The camera looks down on the cabin from high up, along its front or, on a tall screen, along its end wall.
// Whatever stands more than a hand's breadth inside a window is out of sight from there. So there are two
// windows, one for each turn of the camera, each with its own end of the room behind it, and the table right
// under the sill. The one at the front would be hidden by the eaves: it stands up through them, under a small
// gable of its own.
//
// Everything is in the cabin's own frame: its front wall is at z = 0.9, its end wall at x = 1.15.

import THREE from './three.js';
import { part, merge, box, cyl } from './geo.js';
import { C } from './props.js';

export const FLOOR = 0.24;
const TOP = 0.66;                      // of the tables

// Each window: the opening in the logs (`from` and `to` along the wall, sill and lintel), where he sits and
// which way (0 is out over the front step), where he stands to look out, where the way in from the rest of the
// cabin is, and where the table is, with the notebook, the lamp and his mug on it.
export const FRONT = {
  wall: 'z', from: 0.18, to: 0.96, sill: 0.6, top: 1.46,
  seat: { x: 0.31, z: 0.7 }, facing: Math.PI / 2, stand: { x: 0.36, z: 0.74 }, out: 0.35, way: [{ x: 0.1, z: -0.2 }, { x: 0.3, z: 0.3 }],
  table: { x: 0.66, z: 0.66, dx: 0.34, dz: 0.4 }, book: { x: 0.6, z: 0.7 }, lamp: { x: 0.77, z: 0.52 }, mug: { x: 0.77, z: 0.76 },
};
export const END = {
  wall: 'x', from: 0.12, to: 0.82, sill: 0.69, top: 1.54,
  seat: { x: 0.94, z: 0.7 }, facing: Math.PI, stand: { x: 0.98, z: 0.64 }, out: Math.PI / 2 + 0.35, way: [{ x: 0.1, z: -0.2 }, { x: 0.52, z: 0.5 }],
  table: { x: 0.92, z: 0.34, dx: 0.4, dz: 0.34 }, book: { x: 0.95, z: 0.41 }, lamp: { x: 0.79, z: 0.24 }, mug: { x: 1.02, z: 0.23 },
};
export const WINDOWS = [FRONT, END];
export const BOOK_Y = TOP + 0.02;

const FRAME = 0x8d6038, FRAME_DARK = 0x5e3a1f;

// The logs of a wall, less the part of each that is in the way of a window: [from, to] spans along it.
export function around(w, len, y, r) {
  if (y + r <= w.sill + 0.02 || y - r >= w.top - 0.02) return [[-len / 2, len / 2]];
  return [[-len / 2, w.from], [w.to, len / 2]].filter(([a, b]) => b - a > 0.03);
}

// Frames, sills, shutters, and the gable over the one at the front.
export function windowFrameGeometry() {
  const P = [];
  // `u` runs along the wall, `d` out from the face of the logs
  const at = (w, u, y, d) => (w.wall === 'z' ? [u, y, 0.995 + d] : [1.245 + d, y, u]);
  const slab = (w, len, h, t) => (w.wall === 'z' ? box(len, h, t) : box(t, h, len));
  for (const w of WINDOWS) {
    const mid = (w.from + w.to) / 2, wide = w.to - w.from, tall = w.top - w.sill, my = (w.top + w.sill) / 2;
    for (const u of [w.from, w.to]) P.push(part(slab(w, 0.055, tall + 0.05, 0.22), { color: FRAME_DARK, at: at(w, u, my, -0.09) }));
    P.push(part(slab(w, wide + 0.1, 0.055, 0.2), { color: FRAME_DARK, at: at(w, mid, w.top + 0.02, -0.09) }));
    P.push(part(slab(w, wide + 0.16, 0.045, 0.11), { color: FRAME, at: at(w, mid, w.sill, 0.02) }));
    // one upright between the panes, on the gap between him and the table
    const bar = w.wall === 'z' ? 0.615 : 0.385;
    P.push(part(slab(w, 0.024, tall, 0.024), { color: FRAME_DARK, at: at(w, bar, my, 0) }));
    for (const [u, k] of [[w.from - 0.1, 0], [w.to + 0.1, 1]]) {
      if (w === END && k) continue;                                              // the corner's log ends are there
      P.push(part(slab(w, 0.13, tall - 0.02, 0.035), { color: C.redDark, at: at(w, u, my, 0.03) }));
      for (const y of [0.27, -0.27]) P.push(part(slab(w, 0.11, 0.03, 0.02), { color: 0x942a24, at: at(w, u, my + y, 0.05) }));
    }
  }
  // the gable: a boarded face over the lintel, and a small roof running back into the big one
  const { from, to, top } = FRONT, mid = (from + to) / 2, half = (to - from) / 2 + 0.07, peak = top + 0.4;
  for (let i = 0; i < 4; i++) {
    const y = top + 0.075 + i * 0.075, w = 2 * half * (1 - (y - top) / (peak - top)) - 0.03;
    P.push(part(box(w, 0.068, 0.05), { color: i % 2 ? C.plank : 0x7c4f2d, at: [mid, y, 0.96] }));
  }
  const pitch = Math.atan2(peak - top - 0.02, half + 0.06), run = Math.hypot(peak - top - 0.02, half + 0.06) + 0.03;
  for (const s of [-1, 1]) {
    P.push(part(box(run, 0.07, 0.5), { color: C.roof, at: [mid + s * (half + 0.06) / 2, (peak + top) / 2 + 0.035, 0.84], rot: [0, 0, -s * pitch] }));
    P.push(part(box(run, 0.075, 0.035), { color: FRAME_DARK, at: [mid + s * (half + 0.06) / 2, (peak + top) / 2 + 0.03, 1.105], rot: [0, 0, -s * pitch] }));
  }
  P.push(part(box(0.06, 0.06, 0.54), { color: C.roofDark, at: [mid, peak + 0.045, 0.86] }));
  return merge(P);
}

// The room: its floor and rug, a table under each window with a few things of his on it, and a shelf.
export function roomGeometry() {
  const P = [];
  for (let i = 0; i < 9; i++) P.push(part(box(2.1, 0.02, 0.18), { color: i % 2 ? 0x7d5633 : 0x89603a, at: [0, FLOOR - 0.01, -0.72 + i * 0.19] }));
  for (const w of WINDOWS) {
    const t = w.table, turned = w.wall === 'x';
    P.push(part(cyl(0.2, 0.2, 0.012, 8), { color: 0x7a2c26, at: [w.seat.x - 0.02, FLOOR + 0.006, w.seat.z - 0.08] }));
    P.push(part(box(t.dx, 0.04, t.dz), { color: 0x9c6c40, at: [t.x, TOP - 0.02, t.z] }));
    P.push(part(box(t.dx - 0.05, 0.08, t.dz - 0.05), { color: C.plankDark, at: [t.x, TOP - 0.08, t.z] }));
    for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) P.push(part(box(0.045, TOP - FLOOR, 0.045), { color: C.plankDark, at: [t.x + a * (t.dx / 2 - 0.05), (TOP + FLOOR) / 2, t.z + b * (t.dz / 2 - 0.05)] }));
    P.push(part(cyl(0.022, 0.027, 0.04, 5), { color: 0x23262e, at: turned ? [w.book.x - 0.17, TOP + 0.02, w.book.z - 0.02] : [w.book.x + 0.02, TOP + 0.02, w.book.z - 0.17] }));      // the inkpot
    P.push(part(cyl(0.045, 0.055, 0.04, 6), { color: 0xa07a38, at: [w.lamp.x, TOP + 0.02, w.lamp.z] }));
    P.push(part(cyl(0.018, 0.03, 0.045, 5), { color: 0xa07a38, at: [w.lamp.x, TOP + 0.215, w.lamp.z] }));
  }
  return merge(P);
}

export const lampGlassGeometry = () => merge(WINDOWS.map(w => part(cyl(0.036, 0.044, 0.155, 6), { color: 0xffffff, at: [w.lamp.x, TOP + 0.115, w.lamp.z] })));

// His stool, pushed in under the table while he isn't on it.
export function stoolGeometry() {
  const P = [part(cyl(0.115, 0.115, 0.035, 7), { color: 0x7a4c2a, at: [0, 0.18, 0] })];
  for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3 + 0.5; P.push(part(box(0.03, 0.17, 0.03), { color: 0x5a3820, at: [Math.cos(a) * 0.075, 0.085, Math.sin(a) * 0.075] })); }
  return merge(P);
}

export const mugGeometry = () => merge([
  part(cyl(0.034, 0.034, 0.07, 6), { color: 0xcfc8b8, at: [0, 0.035, 0] }),
  part(cyl(0.026, 0.026, 0.006, 6), { color: 0x4a2f1c, at: [0, 0.069, 0] }),
]);

// The notebook, its spine along z: shut, with its ribbon; and open, with lines of writing on both pages.
export function shutBookGeometry() {
  return merge([
    part(box(0.2, 0.035, 0.15), { color: 0xe6d9b6, at: [0.003, 0.004, 0] }),
    part(box(0.215, 0.012, 0.165), { color: 0x6a3a1e, at: [0, 0.026, 0] }),
    part(box(0.215, 0.012, 0.165), { color: 0x5a3018, at: [0, -0.016, 0] }),
    part(box(0.216, 0.05, 0.014), { color: 0x5a3018, at: [0, 0.005, -0.08] }),
    part(box(0.05, 0.004, 0.02), { color: C.red, at: [0.12, 0.0, 0.03] }),
  ]);
}
export function openBookGeometry() {
  const P = [part(box(0.215, 0.014, 0.33), { color: 0x6a3a1e, at: [0, -0.012, 0] })];
  for (const s of [-1, 1]) {
    P.push(part(box(0.19, 0.022, 0.148), { color: 0xe9dcb8, at: [0, 0.004, s * 0.077], rot: [s * 0.07, 0, 0] }));
    for (let i = 0; i < 4; i++) P.push(part(box(0.016, 0.004, 0.1 - (i % 2) * 0.03), { color: 0xa88a62, at: [0.066 - i * 0.04, 0.0165, s * 0.08], rot: [s * 0.07, 0, 0] }));
  }
  P.push(part(box(0.24, 0.006, 0.018), { color: C.red, at: [-0.02, 0.017, 0] }));
  return merge(P);
}
