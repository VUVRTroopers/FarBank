// The keeper's writing nook: a small glazed lean-to on the end of the cabin, where the old man sits at his desk
// over his notebook (keeper.js has him at it, book.js is the notebook itself). It stands on the corner that
// both of the camera's turns look down on, and under glass, so that the lamp, the open book and the man can
// be seen from anywhere the game is played.
//
// Everything is in the cabin's own frame: its end wall is at x = 1.15, and z runs towards the front.

import THREE from './three.js';
import { part, merge, box, cyl } from './geo.js';
import { C } from './props.js';

const X0 = 1.2, X1 = 2.36, Z0 = 0.0, Z1 = 1.04;      // the wall it leans on, its outer side, its back and its front
const FLOOR = 0.3, SILL = 0.6, HIGH = 1.52, LOW = 1.16;   // its floor, the top of its plank wall, the roof at the cabin and at the outer side
const MX = (X0 + X1) / 2, MZ = (Z0 + Z1) / 2;
const roofY = x => HIGH + (LOW - HIGH) * (x - X0) / (X1 - X0);
const SLOPE = Math.atan2(HIGH - LOW, X1 - X0), RAFTER = Math.hypot(HIGH - LOW, X1 - X0);

export const DESK = { x: 2.02, z: 0.52, y: 0.66 };       // the middle of the desk's top
export const SEAT = { x: 1.6, z: 0.52, y: FLOOR + 0.2 };  // where he sits, facing the desk (+x)
export const WAY_IN = { x: 1.02, z: 0.52, y: FLOOR };      // just inside the cabin's end wall
export const BOOK = { x: 1.94, z: 0.52, y: DESK.y + 0.022 };
export const LAMP = { x: 2.1, z: 0.18, y: DESK.y + 0.17 };

export const MID = { x: MX, z: MZ };

const FRAME = 0x9a6a3e, FRAME_DARK = 0x74492a;

// The outside: footing, plank wall, posts and the bars that hold the glass.
export function nookGeometry() {
  const P = [], dx = X1 - X0, dz = Z1 - Z0;
  P.push(part(box(dx + 0.16, 0.7, dz + 0.16), { color: C.stoneDark, at: [MX, -0.13, MZ] }));
  P.push(part(box(dx + 0.06, 0.08, dz + 0.06), { color: C.stone, at: [MX, 0.24, MZ] }));
  const h = SILL - 0.28, y = 0.28 + h / 2;
  const shade = i => (i % 2 ? C.plank : 0x7c4f2d);
  for (let i = 0; i < 6; i++) {
    const x = X0 + (i + 0.5) * dx / 6;
    P.push(part(box(dx / 6 - 0.012, h, 0.05), { color: shade(i), at: [x, y, Z1] }));
    P.push(part(box(dx / 6 - 0.012, h, 0.05), { color: shade(i + 1), at: [x, y, Z0] }));
  }
  for (let i = 0; i < 5; i++) P.push(part(box(0.05, h, dz / 5 - 0.012), { color: shade(i), at: [X1, y, Z0 + (i + 0.5) * dz / 5] }));
  // the sill, all round
  P.push(part(box(dx + 0.1, 0.045, 0.1), { color: FRAME, at: [MX, SILL, Z1 + 0.01] }));
  P.push(part(box(dx + 0.1, 0.045, 0.1), { color: FRAME, at: [MX, SILL, Z0 - 0.01] }));
  P.push(part(box(0.1, 0.045, dz + 0.1), { color: FRAME, at: [X1 + 0.01, SILL, MZ] }));
  // posts: stout at the corners, thin between
  for (const z of [Z0, Z1]) {
    P.push(part(box(0.075, LOW - SILL, 0.075), { color: FRAME_DARK, at: [X1, (LOW + SILL) / 2, z] }));
    P.push(part(box(0.07, HIGH - SILL, 0.07), { color: FRAME_DARK, at: [X0 + 0.06, (HIGH + SILL) / 2, z] }));
    const top = roofY(MX);
    P.push(part(box(0.034, top - SILL, 0.034), { color: FRAME, at: [MX, (top + SILL) / 2, z] }));
  }
  P.push(part(box(0.034, LOW - SILL, 0.034), { color: FRAME, at: [X1, (LOW + SILL) / 2, MZ] }));
  // the roof: a beam at each end, and three rafters
  P.push(part(box(0.08, 0.07, dz + 0.16), { color: FRAME, at: [X1 + 0.015, LOW + 0.01, MZ] }));
  P.push(part(box(0.08, 0.07, dz + 0.12), { color: FRAME_DARK, at: [X0 + 0.05, HIGH, MZ] }));
  for (const z of [Z0, 0.28, Z1]) {                      // the middle one clear of the man, from either side
    const w = z === 0.28 ? 0.03 : 0.052;
    P.push(part(box(RAFTER, w, w), { color: z === 0.28 ? FRAME : FRAME_DARK, at: [MX, (HIGH + LOW) / 2 + 0.01, z], rot: [0, 0, -SLOPE] }));
  }
  return merge(P);
}

// The inside: floor and rug, his desk and what stands on it, his chair, and the shelf on the cabin's wall.
export function nookRoomGeometry() {
  const P = [], { x, z, y } = DESK;
  for (let i = 0; i < 6; i++) P.push(part(box(X1 - X0, 0.02, 0.166), { color: i % 2 ? 0x8f6238 : 0x9d6e42, at: [MX, FLOOR - 0.01, Z0 + 0.09 + i * 0.173] }));
  P.push(part(box(0.52, 0.012, 0.6), { color: C.redDark, at: [1.6, FLOOR + 0.006, z] }));
  P.push(part(box(0.44, 0.014, 0.5), { color: C.red, at: [1.6, FLOOR + 0.007, z] }));
  // the desk
  P.push(part(box(0.44, 0.045, 0.84), { color: 0xa87545, at: [x, y - 0.022, z] }));
  P.push(part(box(0.38, 0.09, 0.78), { color: C.plankDark, at: [x, y - 0.09, z] }));
  for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) P.push(part(box(0.05, y - FLOOR, 0.05), { color: C.plankDark, at: [x + a * 0.17, (y + FLOOR) / 2, z + b * 0.36] }));
  // two books put by, a mug, the inkpot
  P.push(part(box(0.17, 0.04, 0.13), { color: C.blue, at: [2.13, y + 0.02, 0.84], rot: [0, 0.15, 0] }));
  P.push(part(box(0.15, 0.035, 0.12), { color: 0x8a5a33, at: [2.13, y + 0.057, 0.84], rot: [0, -0.2, 0] }));
  P.push(part(cyl(0.036, 0.036, 0.075, 6), { color: 0xd8d2c4, at: [2.16, y + 0.037, 0.63] }));
  P.push(part(cyl(0.028, 0.034, 0.05, 5), { color: 0x23262e, at: [1.9, y + 0.025, 0.27] }));
  // the lamp's foot and cap; its glass is the glowing part (nookLampGeometry)
  P.push(part(cyl(0.05, 0.062, 0.05, 6), { color: 0xb98a3a, at: [LAMP.x, y + 0.025, LAMP.z] }));
  P.push(part(cyl(0.022, 0.03, 0.05, 5), { color: 0xb98a3a, at: [LAMP.x, y + 0.27, LAMP.z] }));
  // the chair
  const s = SEAT;
  P.push(part(box(0.25, 0.035, 0.27), { color: 0x7a4c2a, at: [s.x, s.y - 0.02, s.z] }));
  P.push(part(box(0.035, 0.36, 0.27), { color: 0x6a4124, at: [s.x - 0.14, s.y + 0.16, s.z] }));
  for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) P.push(part(box(0.035, s.y - FLOOR, 0.035), { color: 0x5a3820, at: [s.x + a * 0.1, (s.y + FLOOR) / 2, s.z + b * 0.11] }));
  // a shelf of books on the wall beside the way in
  for (const zz of [0.17]) {
    P.push(part(box(0.13, 0.025, 0.2), { color: C.plank, at: [X0 + 0.12, 0.98, zz] }));
    const spines = [C.red, 0xd8c9a3, C.blue, 0x4f7a3e];
    spines.forEach((c, i) => P.push(part(box(0.09, 0.12 + (i % 3) * 0.018, 0.036), { color: c, at: [X0 + 0.12, 1.05 + (i % 3) * 0.009, zz - 0.066 + i * 0.044] })));
  }
  return merge(P);
}

// The open notebook on the desk: a leather cover, two pages with lines of writing on them, a red ribbon.
export function deskBookGeometry() {
  const P = [part(box(0.215, 0.014, 0.33), { color: 0x6a3a1e, at: [0, -0.012, 0] })];
  for (const s of [-1, 1]) {
    P.push(part(box(0.19, 0.022, 0.148), { color: 0xf3e7c6, at: [0, 0.004, s * 0.077], rot: [s * 0.07, 0, 0] }));
    for (let i = 0; i < 4; i++) P.push(part(box(0.016, 0.004, 0.1 - (i % 2) * 0.03), { color: 0xa88a62, at: [0.066 - i * 0.04, 0.0165, s * 0.08], rot: [s * 0.07, 0, 0] }));
  }
  P.push(part(box(0.24, 0.006, 0.018), { color: C.red, at: [-0.02, 0.017, 0] }));
  return merge(P);
}

export const nookLampGeometry = () => part(cyl(0.045, 0.052, 0.2, 6), { color: 0xffffff, at: [LAMP.x, DESK.y + 0.15, LAMP.z] });

// The way through into the cabin behind his chair, shaded like the front doorway (dark by day, lamplit after dusk).
export function nookDoorwayGeometry() {
  const g = part(box(0.02, 0.92, 0.46), { color: 0xffffff, at: [X0 + 0.035, FLOOR + 0.46, 0.53] });
  const pos = g.attributes.position, col = g.attributes.color;
  for (let i = 0; i < pos.count; i++) { const k = 1 - 0.55 * (pos.getY(i) - FLOOR) / 0.92; col.setXYZ(i, col.getX(i) * k, col.getY(i) * k, col.getZ(i) * k); }
  return g;
}

// The light on the glass: a few short slanting streaks on the panes, never over the desk.
export function nookGlintGeometry() {
  const P = [];
  const onRoof = (x, z, len) => P.push(part(box(len, 0.004, 0.022), { color: 0xffffff, at: [x, roofY(x) + 0.035, z], rot: [0, 0.7, -SLOPE] }));
  onRoof(1.42, 0.2, 0.2); onRoof(1.5, 0.25, 0.1); onRoof(2.2, 0.9, 0.16);
  for (const [x, y, len] of [[1.5, 0.98, 0.16], [2.14, 0.8, 0.14]]) P.push(part(box(len, 0.02, 0.004), { color: 0xffffff, at: [x, y, Z1 + 0.03], rot: [0, 0, 0.8] }));
  P.push(part(box(0.004, 0.02, 0.16), { color: 0xffffff, at: [X1 + 0.03, 0.9, 0.76], rot: [-0.8, 0, 0] }));
  return merge(P);
}
