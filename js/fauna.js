// Life around the board: creatures of the banks and the river that come and go on their own.
//   • deer step out of the woods to graze, lift their heads to listen, and wander off again; now and
//     then a doe brings her fawn, and very rarely a white stag comes down from the hills;
//   • rabbits slip out from under the bushes, nibble and sit up, and slip back;
//   • a pair of ducks flies in to paddle and dabble, fish jump, and once in a while a mother duck leads
//     her ducklings down the river or a run of fish tries to leap the upper falls;
//   • a heron wades by the bank, still as a post until it strikes;
//   • the beds of reeds along the water's edge (reeds.js) are where much of it lives: a duck has her nest
//     in one, and leads her ducklings out for a paddle and home again; frogs sit out on the lily pads, a
//     water vole swims from bed to bed, a warbler flits up, dragonflies hunt over the tops, and very
//     rarely an otter comes through. After dark the frogs call to each other and fireflies rise;
//   • in the low light of morning and evening a fox trots out to hunt mice in the grass.
// None of them ever sets foot on the board or stands where it would hide a cell (see habitat()). They
// come in from beyond the edge of the screen or out of cover and go back the same way, and they keep to
// a slow, easy pace, so the eye stays on the game. A tap sends them off (or gets a quack). The rarer
// sights wait for players who have played a good many games (sightings.js).

import THREE from './three.js';
import { part, merge, box, clamp, lerp } from './geo.js';
import { WATER_Y, UPPER_WATER_Y } from './world.js';
import { Pebbles } from './pebble.js';
import { sightings } from './sightings.js';
import { Bow, BOW_SQUASH } from './bow.js';
import { ReedBeds } from './reeds.js';

const rand = (a, b) => a + Math.random() * (b - a);
const pick = list => list[Math.floor(Math.random() * list.length)];
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const ease = t => t * t * (3 - 2 * t);
const TAU = Math.PI * 2;
const CELL = 0.3;                        // the habitat grid's spacing
const SMALL = 1, BIG = 2;                // habitat fit: clear of the board on screen for a small creature, a tall one
const DOWNSTREAM = { x: Math.sqrt(3) / 2, z: 0.5 };

// A flight path's points with the distance flown to each, and its whole length.
function withLength(way) {
  let s = 0;
  way.pts.forEach((p, k) => { if (k) { const q = way.pts[k - 1]; s += Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z); } p.s = s; });
  way.len = s;
  return way;
}
// The same way flown backwards: in from out of sight, down to where it began.
function reversed(way) { return withLength({ ...way, yaw: way.yaw + Math.PI, pts: way.pts.slice().reverse().map(p => ({ x: p.x, y: p.y, z: p.z })) }); }
// Where a flier is a fraction e of the way along a path, and which way it is heading there.
function alongPath(pts, len, e, out) {
  const s = clamp(e, 0, 1) * len;
  let k = 1;
  while (k < pts.length - 1 && pts[k].s < s) k++;
  const a = pts[k - 1], b = pts[k], u = b.s > a.s ? clamp((s - a.s) / (b.s - a.s), 0, 1) : 1;
  out.x = a.x + (b.x - a.x) * u; out.y = a.y + (b.y - a.y) * u; out.z = a.z + (b.z - a.z) * u;
  out.yaw = Math.atan2(b.x - a.x, b.z - a.z);
  return out;
}
const _fp = { x: 0, y: 0, z: 0, yaw: 0 };

// ---- shapes ------------------------------------------------------------------------------------------
// Each faces +z with its feet (or its waterline) at y = 0, in the plain blocky style of the builders.

const DEER = {
  doe: { coat: 0x9b6b3c, back: 0x83592f, belly: 0xe0d0b2, rump: 0xf0e8d6, leg: 0x7c5835, hoof: 0x2c2018, muzzle: 0x6c4a2c, ear: 0xd8b48e },
  fawn: { coat: 0xb27c46, back: 0x9a6a3a, belly: 0xe8dcc0, rump: 0xf2ead8, leg: 0x8a6440, hoof: 0x2c2018, muzzle: 0x7a5434, ear: 0xe0c098,
    spots: [[-0.04, 0.12], [0.035, 0.08], [-0.03, 0.01], [0.04, -0.03], [-0.035, -0.1], [0.03, -0.13], [0, 0.05], [-0.002, -0.06]] },
  stag: { coat: 0xebe6da, back: 0xdcd5c6, belly: 0xf6f2e8, rump: 0xf8f5ee, leg: 0xd2cabb, hoof: 0x4a4038, muzzle: 0xcfc6b6, ear: 0xe8d8c8, antler: 0xcdb88e },
};
const RABBIT = { body: 0x8b7556, back: 0x75614a, belly: 0xdccfba, ear: 0x7e6a50, inner: 0xcfa892, tail: 0xf6f2ec };
const FOX = { coat: 0xc8642c, back: 0xae531e, white: 0xefe5d4, dark: 0x2a1e18 };
const DUCK = {
  drake: { body: 0xbdb7ab, wing: 0x8e897f, chest: 0x6c3a2a, head: 0x2b6a40, ring: 0xf2f0ea, rear: 0x26221e, tail: 0xe8e4dc, bill: 0xd9c24a },
  hen: { body: 0x8e6c48, wing: 0x6e5236, chest: 0x86643f, head: 0x7c5d3e, ring: 0x7c5d3e, rear: 0x6e5236, tail: 0x9a7a56, bill: 0xc77c32 },
};
const HERON = { body: 0xa0a7ad, wing: 0x868d94, tips: 0x33373c, neck: 0xe4e4de, crest: 0x24262a, bill: 0xd9b445, leg: 0xa69f6c };

function deerParts(c, antlers = false) {
  const L = 0.27;
  const body = [
    part(box(0.15, 0.16, 0.4), { color: c.coat, at: [0, L + 0.07, 0] }),
    part(box(0.154, 0.035, 0.34), { color: c.back, at: [0, L + 0.135, -0.01] }),
    part(box(0.126, 0.03, 0.3), { color: c.belly, at: [0, L - 0.003, 0.015] }),
    part(box(0.124, 0.11, 0.02), { color: c.rump, at: [0, L + 0.07, -0.2] }),
    part(box(0.13, 0.13, 0.06), { color: c.coat, at: [0, L + 0.085, 0.19] }),
  ];
  for (const [x, z] of c.spots || []) body.push(part(box(0.024, 0.008, 0.024), { color: c.rump, at: [x, L + 0.153, z] }));
  const head = [
    part(box(0.084, 0.084, 0.1), { color: c.coat, at: [0, 0.02, 0.015] }),
    part(box(0.056, 0.054, 0.08), { color: c.muzzle, at: [0, -0.006, 0.095] }),
    part(box(0.04, 0.024, 0.014), { color: 0x1c1410, at: [0, 0.006, 0.136] }),
    part(box(0.012, 0.014, 0.012), { color: 0x14100c, at: [-0.043, 0.036, 0.045] }),
    part(box(0.012, 0.014, 0.012), { color: 0x14100c, at: [0.043, 0.036, 0.045] }),
    part(box(0.03, 0.08, 0.016), { color: c.coat, at: [-0.052, 0.085, -0.012], rot: [0, 0, 0.6] }),
    part(box(0.03, 0.08, 0.016), { color: c.coat, at: [0.052, 0.085, -0.012], rot: [0, 0, -0.6] }),
    part(box(0.018, 0.05, 0.006), { color: c.ear, at: [-0.05, 0.085, -0.002], rot: [0, 0, 0.6] }),
    part(box(0.018, 0.05, 0.006), { color: c.ear, at: [0.05, 0.085, -0.002], rot: [0, 0, -0.6] }),
  ];
  if (antlers) for (const s of [-1, 1]) head.push(
    part(box(0.016, 0.17, 0.016), { color: c.antler, at: [s * 0.05, 0.14, -0.03], rot: [-0.35, 0, -s * 0.35] }),
    part(box(0.013, 0.075, 0.013), { color: c.antler, at: [s * 0.064, 0.15, 0.015], rot: [0.55, 0, -s * 0.2] }),
    part(box(0.013, 0.07, 0.013), { color: c.antler, at: [s * 0.092, 0.22, -0.045], rot: [-0.1, 0, -s * 0.7] }),
    part(box(0.012, 0.065, 0.012), { color: c.antler, at: [s * 0.07, 0.235, -0.085], rot: [-0.7, 0, -s * 0.25] }),
    part(box(0.012, 0.05, 0.012), { color: c.antler, at: [s * 0.04, 0.095, 0.04], rot: [1.0, 0, 0] }),
  );
  return {
    L,
    body: merge(body),
    neck: part(box(0.068, 0.26, 0.084), { color: c.coat, at: [0, 0.12, 0] }),
    head: merge(head),
    leg: merge([
      part(box(0.044, 0.14, 0.052), { color: c.coat, at: [0, -0.06, 0] }),
      part(box(0.028, 0.14, 0.032), { color: c.leg, at: [0, -0.19, 0] }),
      part(box(0.032, 0.03, 0.036), { color: c.hoof, at: [0, -L + 0.015, 0.004] }),
    ]),
    tail: merge([
      part(box(0.046, 0.085, 0.022), { color: c.coat, at: [0, -0.04, -0.006] }),
      part(box(0.04, 0.075, 0.006), { color: 0xf6f2ea, at: [0, -0.036, 0.008] }),
    ]),
  };
}

function duckParts(c) {
  return {
    body: merge([
      part(box(0.074, 0.05, 0.135), { color: c.body, at: [0, 0.01, -0.005] }),
      part(box(0.07, 0.046, 0.035), { color: c.chest, at: [0, 0.016, 0.06] }),
      part(box(0.078, 0.022, 0.1), { color: c.wing, at: [0, 0.033, -0.015] }),
      part(box(0.06, 0.03, 0.04), { color: c.rear, at: [0, 0.026, -0.072], rot: [-0.45, 0, 0] }),
      part(box(0.046, 0.012, 0.024), { color: c.tail, at: [0, 0.042, -0.094], rot: [-0.45, 0, 0] }),
    ]),
    head: merge([                     // pivot at the base of the neck
      part(box(0.03, 0.045, 0.03), { color: c.head, at: [0, 0.018, 0.002] }),
      part(box(0.032, 0.008, 0.032), { color: c.ring, at: [0, 0.012, 0.002] }),
      part(box(0.04, 0.04, 0.05), { color: c.head, at: [0, 0.05, 0.01] }),
      part(box(0.022, 0.012, 0.036), { color: c.bill, at: [0, 0.044, 0.048] }),
      part(box(0.006, 0.006, 0.006), { color: 0x14100c, at: [-0.02, 0.056, 0.02] }),
      part(box(0.006, 0.006, 0.006), { color: 0x14100c, at: [0.02, 0.056, 0.02] }),
    ]),
    wing: part(box(0.12, 0.008, 0.06), { color: c.wing, at: [0.06, 0, -0.005] }),   // out along +x from the shoulder
  };
}

function faunaGeometry() {
  const g = {};
  g.deer = { doe: deerParts(DEER.doe), fawn: deerParts(DEER.fawn), stag: deerParts(DEER.stag, true) };
  const R = RABBIT;
  g.rabbit = {
    feet: merge([-1, 1].map(s => part(box(0.022, 0.016, 0.055), { color: R.body, at: [s * 0.026, 0.008, -0.012] }))),
    body: merge([                     // pivot at the haunches
      part(box(0.074, 0.062, 0.1), { color: R.body, at: [0, 0.032, 0.04] }),
      part(box(0.076, 0.02, 0.07), { color: R.back, at: [0, 0.058, 0.03] }),
      part(box(0.06, 0.014, 0.07), { color: R.belly, at: [0, 0.004, 0.05] }),
      part(box(0.028, 0.028, 0.02), { color: R.tail, at: [0, 0.042, -0.018] }),
      ...[-1, 1].map(s => part(box(0.014, 0.03, 0.016), { color: R.body, at: [s * 0.02, 0.0, 0.085] })),
    ]),
    head: merge([                     // pivot at the neck
      part(box(0.05, 0.048, 0.056), { color: R.body, at: [0, 0.006, 0.016] }),
      part(box(0.034, 0.026, 0.016), { color: R.belly, at: [0, -0.006, 0.046] }),
      part(box(0.008, 0.008, 0.006), { color: 0xc4908a, at: [0, 0.004, 0.0555] }),
      ...[-1, 1].map(s => part(box(0.008, 0.01, 0.008), { color: 0x16120e, at: [s * 0.025, 0.014, 0.024] })),
      ...[-1, 1].map(s => part(box(0.015, 0.07, 0.012), { color: R.ear, at: [s * 0.012, 0.06, -0.006], rot: [-0.18, 0, -s * 0.1] })),
      ...[-1, 1].map(s => part(box(0.008, 0.05, 0.004), { color: R.inner, at: [s * 0.012, 0.062, 0.002], rot: [-0.18, 0, -s * 0.1] })),
    ]),
  };
  const F = FOX;
  g.fox = {
    body: merge([
      part(box(0.085, 0.085, 0.27), { color: F.coat, at: [0, 0.19, 0] }),
      part(box(0.088, 0.025, 0.22), { color: F.back, at: [0, 0.226, -0.01] }),
      part(box(0.07, 0.02, 0.18), { color: F.white, at: [0, 0.148, 0.03] }),
      part(box(0.075, 0.07, 0.03), { color: F.white, at: [0, 0.175, 0.128] }),
    ]),
    head: merge([                     // pivot at the neck
      part(box(0.085, 0.072, 0.085), { color: F.coat, at: [0, 0.03, 0.04] }),
      part(box(0.09, 0.03, 0.06), { color: F.white, at: [0, 0.004, 0.05] }),
      part(box(0.04, 0.034, 0.07), { color: F.coat, at: [0, 0.016, 0.105] }),
      part(box(0.036, 0.014, 0.06), { color: F.white, at: [0, 0.002, 0.108] }),
      part(box(0.02, 0.016, 0.012), { color: F.dark, at: [0, 0.024, 0.142] }),
      ...[-1, 1].map(s => part(box(0.01, 0.01, 0.006), { color: 0x1a120c, at: [s * 0.025, 0.045, 0.083] })),
      ...[-1, 1].map(s => part(box(0.03, 0.055, 0.014), { color: F.coat, at: [s * 0.027, 0.085, 0.03], rot: [0, 0, -s * 0.15] })),
      ...[-1, 1].map(s => part(box(0.031, 0.018, 0.015), { color: F.dark, at: [s * 0.03, 0.105, 0.03], rot: [0, 0, -s * 0.15] })),
    ]),
    leg: merge([
      part(box(0.026, 0.1, 0.032), { color: F.coat, at: [0, -0.045, 0] }),
      part(box(0.024, 0.065, 0.028), { color: F.dark, at: [0, -0.12, 0.002] }),
    ]),
    tail: merge([                     // pivot at its root
      part(box(0.055, 0.055, 0.17), { color: F.coat, at: [0, 0, -0.085] }),
      part(box(0.062, 0.062, 0.06), { color: F.coat, at: [0, -0.002, -0.15] }),
      part(box(0.056, 0.056, 0.04), { color: F.white, at: [0, -0.002, -0.2] }),
    ]),
  };
  g.duck = { drake: duckParts(DUCK.drake), hen: duckParts(DUCK.hen) };
  g.duckling = merge([
    part(box(0.036, 0.028, 0.048), { color: 0x86703f, at: [0, 0.008, 0] }),
    part(box(0.026, 0.026, 0.026), { color: 0x9a8248, at: [0, 0.03, 0.02] }),
    part(box(0.027, 0.012, 0.02), { color: 0xe2cc6a, at: [0, 0.026, 0.026] }),
    part(box(0.012, 0.006, 0.012), { color: 0x4a3e2a, at: [0, 0.028, 0.038] }),
  ]);
  const H = HERON;
  g.heron = {
    leg: merge([part(box(0.012, 0.3, 0.012), { color: H.leg, at: [0, -0.15, 0] }), part(box(0.034, 0.006, 0.05), { color: H.leg, at: [0, -0.297, 0.012] })]),
    body: merge([                     // pivot at the hips
      part(box(0.085, 0.09, 0.2), { color: H.body, at: [0, 0.05, 0] }),
      part(box(0.092, 0.05, 0.16), { color: H.wing, at: [0, 0.07, -0.02] }),
      part(box(0.08, 0.03, 0.06), { color: H.tips, at: [0, 0.045, -0.115] }),
      part(box(0.05, 0.06, 0.03), { color: H.neck, at: [0, 0.05, 0.095] }),
    ]),
    neck1: part(box(0.03, 0.12, 0.03), { color: H.neck, at: [0, 0.055, 0] }),
    neck2: part(box(0.026, 0.12, 0.026), { color: H.neck, at: [0, 0.055, 0] }),
    head: merge([
      part(box(0.036, 0.036, 0.05), { color: H.neck, at: [0, 0.012, 0.012] }),
      part(box(0.037, 0.012, 0.05), { color: H.crest, at: [0, 0.028, 0.004] }),
      part(box(0.008, 0.008, 0.06), { color: H.crest, at: [0, 0.024, -0.04], rot: [-0.25, 0, 0] }),
      part(box(0.012, 0.014, 0.09), { color: H.bill, at: [0, 0.006, 0.08] }),
      part(box(0.006, 0.006, 0.006), { color: 0xd8c040, at: [-0.018, 0.018, 0.022] }),
      part(box(0.006, 0.006, 0.006), { color: 0xd8c040, at: [0.018, 0.018, 0.022] }),
    ]),
    wing: merge([part(box(0.3, 0.012, 0.15), { color: H.wing, at: [0.15, 0, 0] }), part(box(0.12, 0.013, 0.15), { color: H.tips, at: [0.25, 0.001, 0] })]),
  };
  g.fish = merge([
    part(box(0.028, 0.034, 0.1), { color: 0xc2ccd0, at: [0, 0, 0] }),
    part(box(0.03, 0.012, 0.09), { color: 0x5c6c72, at: [0, 0.014, -0.004] }),
    part(box(0.006, 0.036, 0.026), { color: 0x8a989e, at: [0, 0, -0.06] }),
  ]);
  g.salmon = merge([
    part(box(0.034, 0.046, 0.13), { color: 0xb89488, at: [0, 0, 0] }),
    part(box(0.036, 0.016, 0.12), { color: 0x4e5a52, at: [0, 0.018, -0.004] }),
    part(box(0.008, 0.05, 0.034), { color: 0x6e6a60, at: [0, 0, -0.08] }),
  ]);
  g.frog = merge([
    part(box(0.046, 0.024, 0.058), { color: 0x8cc84e, at: [0, 0.012, 0] }),
    part(box(0.038, 0.008, 0.036), { color: 0x6aa63c, at: [0, 0.027, -0.006] }),
    part(box(0.034, 0.008, 0.03), { color: 0xeee8ae, at: [0, 0.002, 0.01] }),
    part(box(0.013, 0.013, 0.013), { color: 0x2f3a1f, at: [-0.016, 0.03, 0.02] }),
    part(box(0.013, 0.013, 0.013), { color: 0x2f3a1f, at: [0.016, 0.03, 0.02] }),
    part(box(0.012, 0.01, 0.05), { color: 0x6aa63c, at: [-0.026, 0.006, -0.046] }),
    part(box(0.012, 0.01, 0.05), { color: 0x6aa63c, at: [0.026, 0.006, -0.046] }),
  ]);
  // a water vole: a round brown swimmer, nose just clear of the water
  g.vole = merge([
    part(box(0.05, 0.034, 0.085), { color: 0x94683f, at: [0, 0.006, -0.008] }),
    part(box(0.052, 0.014, 0.07), { color: 0x7c5533, at: [0, 0.024, -0.012] }),
    part(box(0.042, 0.034, 0.04), { color: 0xa67848, at: [0, 0.014, 0.05] }),
    part(box(0.024, 0.018, 0.016), { color: 0xd0a878, at: [0, 0.008, 0.074] }),
    part(box(0.008, 0.008, 0.006), { color: 0x2a1c14, at: [0, 0.012, 0.084] }),
    ...[-1, 1].map(s => part(box(0.012, 0.012, 0.008), { color: 0x7c5533, at: [s * 0.017, 0.034, 0.042] })),
    ...[-1, 1].map(s => part(box(0.007, 0.008, 0.007), { color: 0x14100c, at: [s * 0.0215, 0.02, 0.06] })),
    part(box(0.01, 0.008, 0.06), { color: 0x6a4a2e, at: [0, 0.006, -0.078] }),
  ]);
  // an otter: a broad flat head, a long low back, a thick tail
  g.otter = {
    head: merge([
      part(box(0.078, 0.056, 0.08), { color: 0x8e6646, at: [0, 0.02, 0.01] }),
      part(box(0.064, 0.036, 0.034), { color: 0xe4cba6, at: [0, 0.01, 0.06] }),
      part(box(0.024, 0.016, 0.012), { color: 0x1c1410, at: [0, 0.026, 0.08] }),
      ...[-1, 1].map(s => part(box(0.018, 0.018, 0.012), { color: 0x74513a, at: [s * 0.036, 0.046, -0.012] })),
      ...[-1, 1].map(s => part(box(0.01, 0.011, 0.01), { color: 0x120e0a, at: [s * 0.024, 0.036, 0.048] })),
    ]),
    back: merge([part(box(0.088, 0.06, 0.2), { color: 0x7e5a3e, at: [0, 0, 0] }), part(box(0.07, 0.02, 0.18), { color: 0x8e6646, at: [0, 0.034, 0] })]),
    belly: part(box(0.074, 0.02, 0.18), { color: 0xe4cba6, at: [0, 0.036, 0] }),
    paw: part(box(0.02, 0.05, 0.02), { color: 0x74513a, at: [0, 0.02, 0] }),
    tail: part(box(0.04, 0.03, 0.17), { color: 0x74513a, at: [0, 0, -0.085] }),
  };
  g.dragonfly = merge([
    part(box(0.014, 0.014, 0.08), { color: 0x2f8fc0, at: [0, 0, -0.014] }),
    part(box(0.018, 0.016, 0.02), { color: 0x1f5f86, at: [0, 0.001, 0.03] }),
    part(box(0.09, 0.003, 0.016), { color: 0xdfeef2, at: [0, 0.008, 0.012] }),
    part(box(0.08, 0.003, 0.014), { color: 0xd2e4ea, at: [0, 0.008, -0.006] }),
  ]);
  // a small bird and an owl, flushed out of a tree by a tap
  g.bird = {
    body: merge([
      part(box(0.05, 0.044, 0.085), { color: 0x7a5c40, at: [0, 0, 0] }),
      part(box(0.044, 0.018, 0.06), { color: 0xc8b090, at: [0, -0.016, 0.008] }),
      part(box(0.04, 0.038, 0.04), { color: 0x6a4e36, at: [0, 0.018, 0.05] }),
      part(box(0.012, 0.01, 0.02), { color: 0x3a3028, at: [0, 0.014, 0.078] }),
      part(box(0.032, 0.01, 0.05), { color: 0x5e4630, at: [0, 0.008, -0.062], rot: [0.3, 0, 0] }),
    ]),
    wing: part(box(0.06, 0.008, 0.055), { color: 0x5e4630, at: [0.03, 0, 0] }),
  };
  g.owl = {
    body: merge([
      part(box(0.09, 0.1, 0.1), { color: 0x7f6d55, at: [0, 0, 0] }),
      part(box(0.07, 0.07, 0.012), { color: 0xc7b592, at: [0, -0.01, 0.05] }),
      part(box(0.08, 0.07, 0.07), { color: 0x7a6850, at: [0, 0.06, 0.04] }),
      part(box(0.064, 0.05, 0.008), { color: 0xd8caa8, at: [0, 0.06, 0.076] }),
      part(box(0.014, 0.014, 0.006), { color: 0xe8b84a, at: [-0.016, 0.066, 0.081] }),
      part(box(0.014, 0.014, 0.006), { color: 0xe8b84a, at: [0.016, 0.066, 0.081] }),
    ]),
    wing: part(box(0.14, 0.012, 0.09), { color: 0x6c5b45, at: [0.07, 0, 0] }),
  };
  return g;
}

// ---- creatures -------------------------------------------------------------------------------------

const _v = new THREE.Vector3();

class Animal {
  constructor(f, kind) {
    this.f = f; this.kind = kind;
    this.root = new THREE.Group();
    this.root.rotation.order = 'YXZ';
    f.root.add(this.root);
    this.x = 0; this.y = 0; this.z = 0; this.yaw = 0; this.goal = 0;
    this.path = null; this.k = 0;
    this.plan = []; this.step = null; this.t = 0; this.age = 0;
    this.done = false;
    this.size = 0.3; this.height = 0.3;           // for taps and visibility
    this.seenAs = null; this.seenT = 0;           // a sighting to note once it has been on screen
  }
  mesh(geo, parent = this.root, at = null, shadow = true) {
    const m = new THREE.Mesh(geo, this.f.mat);
    m.castShadow = shadow; m.receiveShadow = true;
    if (at) m.position.set(...at);
    parent.add(m);
    return m;
  }
  // Small things on the water are drawn without the dark outline, which would be most of what there is of them.
  plainly() { this.root.traverse(o => { if (o.isMesh) { o.layers.set(1); o.layers.enable(3); } }); }
  pivot(parent, at, order = 'XYZ') { const g = new THREE.Group(); g.position.set(...at); g.rotation.order = order; parent.add(g); return g; }
  place(x, z, yaw = this.yaw) { this.x = x; this.z = z; this.yaw = this.goal = yaw; this.y = this.f.ground(x, z); }
  go(path) { this.path = path; this.k = 0; }
  // Walk the path at `speed`, turning towards each point as it goes (slowing on a sharp turn). True once at its end.
  along(dt, speed, turn = 5) {
    const p = this.path;
    if (!p || this.k >= p.length) return true;
    const q = p[this.k], dx = q.x - this.x, dz = q.z - this.z, d = Math.hypot(dx, dz);
    if (d > 1e-4) this.goal = Math.atan2(dx, dz);
    const v = speed * clamp(Math.cos(wrap(this.goal - this.yaw)), 0.2, 1);
    if (d <= v * dt) { this.x = q.x; this.z = q.z; this.k++; } else { this.x += (dx / d) * v * dt; this.z += (dz / d) * v * dt; }
    this.turn(dt, turn);
    return this.k >= p.length;
  }
  turn(dt, rate = 5) { this.yaw += wrap(this.goal - this.yaw) * Math.min(1, dt * rate); }
  next() { this.step = this.plan.shift() || null; this.t = 0; if (!this.step) this.done = true; else if (this.step.path) this.go(this.step.path); }
  sync() { this.root.position.set(this.x, this.y, this.z); this.root.rotation.y = this.yaw; }
  dispose() { this.f.root.remove(this.root); }
  centre() { return { x: this.x, y: this.y + this.height * 0.5, z: this.z }; }
  // Note a sighting once it is properly in view.
  watchFor(dt) {
    if (!this.seenAs) return;
    this.seenT -= dt;
    if (this.seenT > 0) return;
    this.seenT = 0.5;
    const c = this.centre();
    if (this.f.inView(c.x, c.y, c.z, 0, 10, false)) { for (const id of [].concat(this.seenAs)) sightings.saw(id); this.seenAs = null; }
  }
  // Head off out of sight by land: on along the habitat to somewhere off screen.
  leave(speedStep) {
    const path = this.f.wayOff(this.x, this.z, this.need, this.fit);
    this.plan = path ? [{ ...speedStep, path }] : [{ do: 'fade' }];
  }
  poke() {}
}

// A deer: walks a four-beat walk, grazes with its head down, looks up and about, bounds away when startled.
const DEER_LEGS = [[-0.05, 0.15, 0], [0.05, 0.15, 0.5], [-0.05, -0.15, 0.75], [0.05, -0.15, 0.25]];
class Deer extends Animal {
  constructor(f, look) {
    super(f, 'deer');
    const g = f.geo.deer[look], L = g.L;
    this.look = look; this.L = L;
    this.scale = look === 'fawn' ? 0.62 : look === 'stag' ? 1.14 : 1;
    this.size = 0.45 * this.scale; this.height = 0.72 * this.scale;
    this.need = 0.5; this.fit = BIG;
    this.root.scale.setScalar(this.scale);
    this.lift = this.pivot(this.root, [0, L + 0.07, 0]);          // pitches about the middle of the body
    const body = this.pivot(this.lift, [0, -(L + 0.07), 0]);
    this.mesh(g.body, body);
    this.neck = this.pivot(body, [0, L + 0.1, 0.17], 'YXZ');
    this.mesh(g.neck, this.neck);
    this.head = this.pivot(this.neck, [0, 0.235, 0]);
    this.mesh(g.head, this.head);
    this.legs = DEER_LEGS.map(([x, z]) => { const p = this.pivot(body, [x, L, z]); this.mesh(g.leg, p); return p; });
    this.tail = this.pivot(body, [0, L + 0.135, -0.205]);
    this.mesh(g.tail, this.tail);
    this.pose = { neck: 0.7, head: -0.35, turn: 0, tail: 0 };
    this.gait = Math.random(); this.flick = rand(1, 4); this.flickT = 0;
    this.trail = [];                                               // where it has walked (a fawn follows it)
    this.mother = null; this.moving = false; this.bounding = false;
  }

  update(dt) {
    this.age += dt;
    if (this.mother) this.follow(dt);
    else this.act(dt);
    if (this.done) return;
    this.animate(dt);
    this.y = this.f.ground(this.x, this.z) + this.hop;
    this.sync();
    const last = this.trail[this.trail.length - 1];
    if (!last || Math.hypot(this.x - last.x, this.z - last.z) > 0.04) { this.trail.push({ x: this.x, z: this.z }); if (this.trail.length > 80) this.trail.shift(); }
    this.watchFor(dt);
  }

  act(dt) {
    if (!this.step) this.next();
    if (this.done) return;
    const s = this.step;
    this.t += dt;
    this.speed = 0; this.bounding = false;
    // head up, slightly forward; the head itself held level
    let want = { neck: 0.7, head: -0.35, turn: 0, tail: 0 };
    if (s.do === 'walk') {
      this.speed = s.speed || 0.3;
      if (this.along(dt, this.speed, 4)) this.next();
    } else if (s.do === 'bound') {
      this.speed = 2.1; this.bounding = true;
      want = { neck: 0.3, head: -0.15, turn: 0, tail: -2.5 };
      if (this.along(dt, this.speed, 8)) this.next();
    } else if (s.do === 'graze') {
      // head down to the grass, and now and then up to look about; a step or two now and then
      if (s.cycle === undefined) { s.cycle = rand(2.5, 5); s.up = false; }
      s.cycle -= dt;
      if (s.cycle <= 0) {
        s.up = !s.up;
        s.cycle = s.up ? rand(1.6, 3.2) : rand(3, 6.5);
        s.look = this.lookToward(rand(-1, 1));
        if (!s.up && Math.random() < 0.45) s.shuffle = rand(0.6, 1.4);
      }
      if (s.shuffle > 0) {
        s.shuffle -= dt;
        const nx = this.x + Math.sin(this.yaw) * 0.11 * dt, nz = this.z + Math.cos(this.yaw) * 0.11 * dt;
        if (this.f.walkable(nx, nz, this.need, this.fit)) { this.x = nx; this.z = nz; this.speed = 0.11; } else s.shuffle = 0;
      }
      want = s.up ? { neck: 0.25, head: -0.1, turn: s.look, tail: 0 } : { neck: 2.5, head: -1.05, turn: 0, tail: 0 };
      if (this.t > s.time && s.up) this.next();
    } else if (s.do === 'look') {
      // stand tall and look: at the camera (the player) unless told otherwise
      const turn = s.at === undefined ? this.lookToward(this.f.cameraYaw() - this.yaw) : s.at;
      want = { neck: 0.15, head: -0.05, turn, tail: 0 };
      if (s.stamp && this.t > 0.12 && !s.stamped) { s.stamped = true; this.f.sound('snort', { tap: true, pan: this.f.pan(this.x, this.y, this.z) }); }
      if (this.t > s.time) this.next();
    } else if (s.do === 'fade') {
      this.root.scale.setScalar(this.scale * Math.max(0.001, 1 - this.t / 0.6));
      if (this.t > 0.6) this.done = true;
    } else if (s.do === 'leave') {
      this.leave({ do: 'walk', speed: 0.32 });
      this.next();
    }
    this.want = want;
  }

  // A fawn keeps to its mother: close behind her while she walks, beside her while she grazes.
  follow(dt) {
    const m = this.mother;
    this.speed = 0; this.bounding = m.bounding;
    if (m.done) {
      const last = m.trail[m.trail.length - 1] || { x: m.x, z: m.z };
      this.mother = null;
      this.plan = [{ do: 'walk', path: [last], speed: 0.5 }, { do: 'leave' }];
      this.next();
      return;
    }
    let tx, tz;
    if (m.speed > 0.05) {
      const p = m.behind(0.55);
      tx = p.x; tz = p.z;
    } else {
      // beside her, a little back, on her camera side when there is room
      const sx = Math.cos(m.yaw), sz = -Math.sin(m.yaw), bx = -Math.sin(m.yaw), bz = -Math.cos(m.yaw);
      const side = this.side || (this.side = Math.random() < 0.5 ? 1 : -1);
      tx = m.x + sx * 0.32 * side + bx * 0.12; tz = m.z + sz * 0.32 * side + bz * 0.12;
      if (!this.f.walkable(tx, tz, 0.3, BIG)) { this.side = -side; tx = m.x - sx * 0.32 * side + bx * 0.12; tz = m.z - sz * 0.32 * side + bz * 0.12; }
    }
    const dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz);
    if (d > 0.04) {
      this.speed = clamp(d * 1.8, 0.12, m.bounding ? 2.6 : 0.75);
      this.goal = Math.atan2(dx, dz);
      const v = this.speed * clamp(Math.cos(wrap(this.goal - this.yaw)), 0.3, 1);
      this.x += (dx / d) * Math.min(d, v * dt); this.z += (dz / d) * Math.min(d, v * dt);
      this.turn(dt, 5);
      this.want = m.bounding ? { neck: 0.3, head: -0.15, turn: 0, tail: -2.5 } : { neck: 0.6, head: -0.3, turn: 0, tail: 0 };
    } else {
      // stopped by her: graze when she does, otherwise look about (a fawn looks at everything)
      this.goal = m.yaw; this.turn(dt, 2);
      const grazing = m.want && m.want.neck > 2;
      this.idle = (this.idle || 0) - dt;
      if (this.idle <= 0) { this.idle = rand(1.2, 3); this.glance = this.lookToward(rand(-1.2, 1.2)); }
      this.want = grazing ? { neck: 2.5, head: -1.05, turn: 0, tail: 0 } : { neck: 0.2, head: -0.05, turn: this.glance || 0, tail: 0 };
    }
  }

  // The point on its own trail `dist` behind where it is now.
  behind(dist) {
    let x = this.x, z = this.z, left = dist;
    for (let i = this.trail.length - 1; i >= 0; i--) {
      const p = this.trail[i], d = Math.hypot(p.x - x, p.z - z);
      if (d >= left) return { x: x + ((p.x - x) * left) / d, z: z + ((p.z - z) * left) / d };
      left -= d; x = p.x; z = p.z;
    }
    return { x, z };
  }

  // A neck turn towards `rel` (radians from straight ahead), as far as a neck goes.
  lookToward(rel) { return clamp(wrap(rel), -1.25, 1.25); }

  animate(dt) {
    const P = this.pose, W = this.want || P, k = Math.min(1, dt * (this.bounding ? 9 : 3.2));
    for (const key of ['neck', 'head', 'turn', 'tail']) P[key] += (W[key] - P[key]) * k;
    this.hop = 0;
    this.lift.rotation.x = 0;
    if (this.bounding) {
      this.gait += dt * this.speed / 0.95;
      const u = this.gait % 1, air = Math.sin(u * Math.PI);
      this.hop = air * 0.2;
      this.lift.rotation.x = Math.cos(u * TAU) * 0.18;
      this.legs.forEach((leg, i) => { leg.rotation.x = i < 2 ? (u < 0.55 ? -0.85 * air : 0.45) : (u < 0.55 ? 0.9 * air : -0.35); });
    } else {
      this.gait += dt * this.speed / 0.3;
      const amp = 0.38 * clamp(this.speed / 0.2, 0, 1);
      this.legs.forEach((leg, i) => { leg.rotation.x = Math.sin((this.gait + DEER_LEGS[i][2]) * TAU) * amp; });
      this.hop = Math.abs(Math.sin(this.gait * TAU)) * 0.006 * clamp(this.speed / 0.2, 0, 1);
    }
    const nod = this.speed > 0 && !this.bounding ? Math.sin(this.gait * TAU * 2) * 0.05 : 0;
    const chew = P.neck > 2 ? Math.sin(this.age * 9) * 0.05 : 0;
    this.neck.rotation.set(P.neck + nod, P.turn, 0);
    this.head.rotation.x = P.head + chew;
    // a flick of the tail now and then
    this.flick -= dt;
    if (this.flick <= 0) { this.flick = rand(2, 6); this.flickT = 0.25; }
    this.flickT = Math.max(0, this.flickT - dt);
    this.tail.rotation.x = P.tail - Math.sin((this.flickT / 0.25) * Math.PI) * 0.7;
  }

  heed() { const s = this.step; if (s && s.do === 'graze') { s.up = true; s.cycle = rand(1.4, 2.4); s.shuffle = 0; const L = this.f.stage.board.layout, m = L.pos((this.f.n - 1) / 2, (this.f.n - 1) / 2); s.look = this.lookToward(Math.atan2(m.x - this.x, m.z - this.z) - this.yaw); } }
  bits() { return [0x5c9c41, 0x6fae49, 0x8a7a4a]; }
  poke() {
    if (this.mother) { this.mother.start = 1; this.mother.poke(); return; }
    if (this.startled) return;
    this.startled = true;
    // head up, a stamp and a snort, then away in great bounds, white tail up
    const out = this.f.wayOff(this.x, this.z, this.need, this.fit);
    this.plan = [{ do: 'look', time: 0.55, stamp: true }, ...(out ? [{ do: 'bound', path: out }] : [{ do: 'fade' }])];
    this.next();
  }
}

// A rabbit: hops in short bursts, nibbles, sits up with its ears high, and slips back under cover.
class Rabbit extends Animal {
  constructor(f) {
    super(f, 'rabbit');
    const g = f.geo.rabbit;
    this.size = 0.14; this.height = 0.12;
    this.need = 0.04; this.fit = SMALL;
    this.mesh(g.feet, this.root, null, false);
    this.body = this.pivot(this.root, [0, 0.016, -0.03]);
    this.mesh(g.body, this.body, null, false);
    this.head = this.pivot(this.body, [0, 0.062, 0.088], 'YXZ');
    this.mesh(g.head, this.head, null, false);
    this.pose = { body: 0, head: 0.1, turn: 0 };
    this.hopT = -1; this.rest = 0;
  }

  update(dt) {
    this.age += dt;
    if (!this.step) this.next();
    if (this.done) return;
    const s = this.step;
    this.t += dt;
    let want = { body: 0, head: 0.1, turn: 0 }, jump = 0;
    if (s.do === 'hop') {
      // hop by hop along the path: a quick leap, then a pause
      const fast = !!s.fast;
      if (this.hopT < 0) {
        this.rest -= dt;
        if (this.rest <= 0) {
          if (!this.path || this.k >= this.path.length) { this.next(); return this.finish(dt, want, 0); }
          const q = this.path[this.k], dx = q.x - this.x, dz = q.z - this.z, d = Math.hypot(dx, dz);
          const len = Math.min(d, fast ? 0.24 : rand(0.1, 0.17));
          this.from = { x: this.x, z: this.z };
          this.to = { x: this.x + (dx / (d || 1)) * len, z: this.z + (dz / (d || 1)) * len };
          if (d - len < 0.01) this.k++;
          this.goal = Math.atan2(dx, dz);
          this.hopT = 0; this.hopLen = fast ? 0.17 : 0.26;
        }
      } else {
        this.hopT += dt / this.hopLen;
        const u = Math.min(1, this.hopT);
        this.x = this.from.x + (this.to.x - this.from.x) * u;
        this.z = this.from.z + (this.to.z - this.from.z) * u;
        jump = Math.sin(u * Math.PI) * (fast ? 0.06 : 0.045);
        want.body = -0.35 * Math.sin(u * Math.PI);
        if (u >= 1) { this.hopT = -1; this.rest = fast ? 0.02 : rand(0.12, 0.55); }
      }
      this.turn(dt, 12);
    } else if (s.do === 'nibble') {
      want = { body: 0.12, head: 0.55 + Math.sin(this.age * 14) * 0.07, turn: 0 };
      if (this.t > s.time) this.next();
    } else if (s.do === 'sit') {
      // up on its haunches, ears high, turning its head to listen
      s.look = s.look ?? rand(-0.8, 0.8);
      if (this.t > s.time * 0.5 && !s.turned) { s.turned = true; s.look = rand(-0.8, 0.8); }
      want = { body: -1.0, head: 0.85, turn: s.look };
      if (this.t > s.time) this.next();
    } else if (s.do === 'freeze') {
      want = { body: -0.15, head: -0.1, turn: 0 };
      if (s.thump && !s.thumped && this.t > 0.05) { s.thumped = true; this.f.sound('thump', { tap: true, pan: this.f.pan(this.x, this.y, this.z) }); }
      if (this.t > s.time) this.next();
    } else if (s.do === 'fade') {
      this.done = true; return;
    }
    this.finish(dt, want, jump);
    this.watchFor(dt);
  }

  finish(dt, want, jump) {
    const P = this.pose, k = Math.min(1, dt * 9);
    for (const key of ['body', 'head', 'turn']) P[key] += (want[key] - P[key]) * k;
    this.body.rotation.x = P.body;
    this.head.rotation.set(P.head, P.turn, 0);
    this.root.scale.setScalar(this.f.minScale(0.14, 3));
    this.y = this.f.ground(this.x, this.z) + jump;
    this.sync();
  }

  heed() { if (this.step && this.step.do === 'nibble') { this.plan.unshift({ do: 'sit', time: rand(1, 2) }); this.next(); } }
  bits() { return [0x5c9c41, 0x6fae49, 0xb9a27a]; }
  poke() {
    if (this.startled) return;
    this.startled = true;
    // freeze, thump, and dash for the nearest cover
    const home = this.f.coverRoute(this.x, this.z, this.home);
    this.plan = [{ do: 'freeze', time: 0.35, thump: true }, ...(home ? [{ do: 'hop', fast: true, path: home }] : [{ do: 'fade' }])];
    this.next();
  }
}

// A fox: trots, stops dead to listen with its head on one side, then leaps high and dives nose first
// into the grass after a mouse.
const FOX_LEGS = [[-0.035, 0.1, 0], [0.035, 0.1, 0.5], [-0.035, -0.1, 0.5], [0.035, -0.1, 0]];
class Fox extends Animal {
  constructor(f) {
    super(f, 'fox');
    const g = f.geo.fox;
    this.size = 0.35; this.height = 0.3;
    this.need = 0.3; this.fit = BIG;
    this.lift = this.pivot(this.root, [0, 0.19, 0]);
    const body = this.pivot(this.lift, [0, -0.19, 0]);
    this.mesh(g.body, body);
    this.head = this.pivot(body, [0, 0.215, 0.13], 'YXZ');
    this.mesh(g.head, this.head);
    this.legs = FOX_LEGS.map(([x, z]) => { const p = this.pivot(body, [x, 0.152, z]); this.mesh(g.leg, p); return p; });
    this.tail = this.pivot(body, [0, 0.21, -0.135], 'YXZ');
    this.mesh(g.tail, this.tail);
    this.pose = { head: 0.15, tilt: 0, turn: 0, tail: 0.5, wag: 0, pitch: 0, low: 0 };
    this.gait = 0;
  }

  update(dt) {
    this.age += dt;
    if (!this.step) this.next();
    if (this.done) return;
    const s = this.step;
    this.t += dt;
    this.speed = 0;
    let want = { head: 0.15, tilt: 0, turn: 0, tail: 0.5, wag: 0, pitch: 0, low: 0 }, jump = 0, legs = null;
    if (s.do === 'trot') {
      this.speed = s.speed || 0.62;
      if (this.along(dt, this.speed, 6)) this.next();
    } else if (s.do === 'listen') {
      // ears pricked at the grass ahead, the head tipping from side to side
      const side = Math.floor(this.t / 0.9) % 2 ? 1 : -1;
      want = { head: 0.45, tilt: 0.32 * side, turn: 0, tail: 0.45, wag: 0, pitch: 0, low: 0 };
      if (this.t > s.time) this.next();
    } else if (s.do === 'crouch') {
      want = { head: 0.5, tilt: 0, turn: 0, tail: 0.35, wag: Math.sin(this.age * 16) * 0.12, pitch: 0.05, low: 0.045 };
      if (this.t > s.time) this.next();
    } else if (s.do === 'pounce') {
      // up in a high arc and down nose first
      const T = 0.62, u = Math.min(1, this.t / T);
      if (!s.from) { s.from = { x: this.x, z: this.z }; s.to = { x: this.x + Math.sin(this.yaw) * 0.42, z: this.z + Math.cos(this.yaw) * 0.42 }; }
      this.x = s.from.x + (s.to.x - s.from.x) * u; this.z = s.from.z + (s.to.z - s.from.z) * u;
      jump = Math.sin(u * Math.PI) * 0.34;
      want = { head: 0.6, tilt: 0, turn: 0, tail: -0.2, wag: 0, pitch: -0.7 + 1.6 * u, low: 0 };
      legs = u < 0.5 ? [-0.6, -0.6, 0.7, 0.7] : [-1.0, -1.0, 0.3, 0.3];
      if (u >= 1) { this.f.puff(this.x + Math.sin(this.yaw) * 0.12, this.z + Math.cos(this.yaw) * 0.12); this.next(); }
    } else if (s.do === 'dig') {
      // nose in the grass, tail up and swishing
      want = { head: 0.85, tilt: 0, turn: 0, tail: -0.35, wag: Math.sin(this.age * 9) * 0.5, pitch: 0.36, low: 0.02 };
      legs = [-0.5, -0.5, 0.2, 0.2];
      if (this.t > s.time) this.next();
    } else if (s.do === 'stare') {
      // stops dead and looks straight at whoever is watching
      want = { head: -0.05, tilt: 0, turn: clamp(wrap(this.f.cameraYaw() - this.yaw), -1.3, 1.3), tail: 0.4, wag: 0, pitch: 0, low: 0 };
      if (this.t > s.time) this.next();
    } else if (s.do === 'sit') {
      want = { head: 0.0, tilt: 0, turn: clamp(wrap(this.f.cameraYaw() - this.yaw), -1, 1) * 0.6, tail: 0.6, wag: 0, pitch: -0.35, low: 0.03 };
      legs = [0.1, 0.1, -1.1, -1.1];
      if (this.t > s.time) this.next();
    } else if (s.do === 'fade') {
      this.root.scale.setScalar(Math.max(0.001, 1 - this.t / 0.6));
      if (this.t > 0.6) { this.done = true; return; }
    } else if (s.do === 'leave') {
      this.leave({ do: 'trot', speed: s.speed || 0.62 });
      this.next();
    }
    const P = this.pose, k = Math.min(1, dt * (s.do === 'pounce' ? 14 : 6));
    for (const key of Object.keys(want)) P[key] += (want[key] - P[key]) * k;
    this.gait += dt * this.speed / 0.32;
    const amp = 0.55 * clamp(this.speed / 0.3, 0, 1);
    this.legs.forEach((leg, i) => { leg.rotation.x = legs ? legs[i] : Math.sin((this.gait + FOX_LEGS[i][2]) * TAU) * amp; });
    this.head.rotation.set(P.head, P.turn, P.tilt);
    this.tail.rotation.set(P.tail, P.wag, 0);
    this.lift.rotation.x = P.pitch;
    const bob = this.speed > 0 ? Math.abs(Math.sin(this.gait * TAU)) * 0.012 : 0;
    this.y = this.f.ground(this.x, this.z) + jump + bob - P.low;
    this.sync();
    this.watchFor(dt);
  }

  heed() { const s = this.step; if (s && (s.do === 'listen' || s.do === 'sit' || s.do === 'dig')) { this.plan.unshift({ do: 'stare', time: rand(0.8, 1.4) }); this.next(); } }
  bits() { return [0xb8632e, 0xe8d8c0, 0x6fae49]; }
  poke() {
    if (this.startled) return;
    this.startled = true;
    this.f.sound('yip', { tap: true, pan: this.f.pan(this.x, this.y, this.z) });
    this.plan = [{ do: 'stare', time: 0.9 }, { do: 'leave', speed: 1.25 }];
    this.next();
  }
}

// A duck: paddles with a gentle bob and a faint wake, tips up to dabble, preens, flies in and out.
class Duck extends Animal {
  constructor(f, look) {
    super(f, 'duck');
    const g = f.geo.duck[look];
    this.look = look;
    this.size = 0.15; this.height = 0.1; this.swims = true;
    this.tilt = this.pivot(this.root, [0, 0, 0.01]);
    this.mesh(g.body, this.tilt, null, false);
    this.head = this.pivot(this.tilt, [0, 0.03, 0.06], 'YXZ');
    this.mesh(g.head, this.head, null, false);
    this.wings = [1, -1].map(s => { const p = this.pivot(this.tilt, [s * 0.034, 0.036, 0], 'YXZ'); p.rotation.y = s > 0 ? 0 : Math.PI; this.mesh(g.wing, p, null, false); p.visible = false; return p; });
    this.pose = { tilt: 0, head: 0, turn: 0 };
    this.flap = 0; this.wake = 0; this.flying = false;
    this.mate = null; this.chicks = [];
  }

  update(dt) {
    this.age += dt;
    if (!this.step) this.next();
    if (this.done) return;
    const s = this.step;
    this.t += dt;
    let want = { tilt: 0, head: 0, turn: 0 }, moving = false, wings = 0;
    this.flying = false;
    if (s.do === 'fly') {
      // along a curve: flapping, then gliding in with the feet down; a splash where it meets the water
      this.flying = true;
      const T = s.time, u = Math.min(1, this.t / T), e = s.land ? 1 - (1 - u) * (1 - u) : u * u;
      alongPath(s.pts, s.len, e, _fp);
      this.x = _fp.x; this.y = _fp.y; this.z = _fp.z;
      this.goal = _fp.yaw; this.turn(dt, 6);
      // going, it patters along the surface a moment, kicking up spray, before it lifts clear
      if (!s.land && this.y < WATER_Y + 0.05 && Math.random() < dt * 22) this.f.splash(this.x, this.z, 1, 0.5);
      wings = s.land && u > 0.75 ? 0.15 : !s.land && u < 0.3 ? 1.3 : 1;
      want.tilt = s.land && u > 0.75 ? -0.45 : -0.1;
      if (u >= 1) {
        if (s.land) { this.f.splash(this.x, this.z, 10, 0.9); this.f.sound('splash'); this.y = WATER_Y; }
        this.next();
        if (!s.land) { this.done = true; return; }
      }
    } else if (s.do === 'swim') {
      moving = true;
      if (this.along(dt, s.speed || 0.11, 3)) this.next();
    } else if (s.do === 'idle') {
      // drift, bob, and now and then tip up to dabble or turn to preen
      if (s.what === undefined) s.what = Math.random() < 0.35 ? 'dabble' : Math.random() < 0.4 ? 'preen' : 'rest';
      if (s.what === 'dabble' && this.t > 0.6 && this.t < s.time - 0.8) want = { tilt: 1.45, head: 0.4, turn: 0 };
      else if (s.what === 'preen' && this.t > 0.5 && this.t < s.time - 0.5) want = { tilt: 0, head: 0.7, turn: 2.3 * (s.side || (s.side = Math.random() < 0.5 ? 1 : -1)) + Math.sin(this.age * 11) * 0.1 };
      if (this.t > s.time) this.next();
    } else if (s.do === 'quack') {
      want = { tilt: -0.1, head: -0.25 + Math.abs(Math.sin(this.t * 14)) * 0.25, turn: 0 };
      if (this.t > 0.5) this.next();
    } else if (s.do === 'wander') {
      this.wander(); this.next(); return;
    } else if (s.do === 'takeoff') {
      // it picks its way up and out of the gorge, clear of the cliffs, the trees and the board, turns into
      // it, and goes (straight up off the water, as a dabbling duck can, if there is no clear way along)
      if (!s.way) s.way = this.f.flightOut(this.x, WATER_Y, this.z, { clear: 0.3, prefer: this.yaw }) || this.f.springOut(this.x, this.z, this.yaw);
      this.goal = s.way.yaw; this.turn(dt, 8);
      want.tilt = -0.12;
      if (this.t > 0.4 || Math.abs(wrap(this.goal - this.yaw)) < 0.2) { this.plan = [{ do: 'fly', pts: s.way.pts, len: s.way.len, time: s.way.len / 2.5 }]; this.next(); }
    } else if (s.do === 'follow') {
      // a duckling, or the drake keeping by the hen
      moving = this.keepUp(dt, s);
      if (s.mother.done) { this.done = true; return; }
    } else if (s.do === 'hide') {
      // home in the reeds: she waits there for the little ones to come in after her
      this.hiding = true;
      if (this.chicks.every(c => c.done || Math.hypot(c.x - this.den.x, c.z - this.den.z) < 0.05) || this.t > 20) { this.done = true; return; }
    } else if (s.do === 'fade') {
      this.done = true; return;
    }
    if (!this.flying) { this.y = WATER_Y + Math.sin(this.age * 1.7 + this.x) * 0.006; this.record(); }
    // in among the reeds of a nest she is hidden, and comes into sight as she paddles clear of them
    const den = this.den, out = den ? clamp((Math.hypot(this.x - den.x, this.z - den.z) - den.r * 0.25) / (den.r * 0.75), 0, 1) : 1;
    // pose
    const P = this.pose, k = Math.min(1, dt * 5);
    for (const key of ['tilt', 'head', 'turn']) P[key] += (want[key] - P[key]) * k;
    this.tilt.rotation.x = P.tilt;
    this.head.rotation.set(P.head, P.turn, 0);
    for (const w of this.wings) w.visible = wings > 0;
    if (wings > 0) { this.flap += dt * (wings > 0.5 ? 13 : 2); const a = wings > 0.5 ? Math.sin(this.flap) * 0.9 : 0.15; for (const w of this.wings) w.rotation.z = a; }
    // a faint wake while it paddles
    if (moving && !this.flying && out > 0.6 && this.kind !== 'duckling') { this.wake -= dt; if (this.wake <= 0) { this.wake = 0.8; this.f.wake(this.x - Math.sin(this.yaw) * 0.06, this.z - Math.cos(this.yaw) * 0.06, this.yaw); } }
    this.root.scale.setScalar((this.minLen ? this.f.minScale(this.minLen, 1.5) : this.f.minScale(0.15, 3)) * out);
    this.sync();
    this.watchFor(dt);
  }

  // Paddle somewhere nearby on the water and rest there; leave when its time is up.
  wander() {
    if (this.age > this.stay) { this.plan = [{ do: 'takeoff' }]; return; }
    const to = this.f.waterNear(this.x, this.z, 0.4, 1.5);
    this.plan = to ? [{ do: 'swim', path: [to] }, { do: 'idle', time: rand(2.5, 6) }, { do: 'wander' }] : [{ do: 'idle', time: rand(3, 6) }, { do: 'wander' }];
  }

  // Paddle after the one ahead: a duckling after the one in front of it, the drake after the hen.
  keepUp(dt, s) {
    const m = s.mother, lead = s.lead || m, gap = s.gap || 0.1;
    const p = m.hiding ? { x: m.den.x, z: m.den.z } : lead.behind ? lead.behind(gap) : { x: lead.x, z: lead.z };
    const dx = p.x - this.x, dz = p.z - this.z, d = Math.hypot(dx, dz);
    if (m.flying) { if (!this.flying && !s.left) { s.left = true; this.plan = [{ do: 'takeoff' }]; this.next(); } return false; }
    if (d < 0.02) { this.goal = lead.yaw; this.turn(dt, 2); return false; }
    const v = clamp(d * 1.4, 0.04, 0.3);
    this.goal = Math.atan2(dx, dz); this.turn(dt, 4);
    this.x += (dx / d) * Math.min(d, v * dt); this.z += (dz / d) * Math.min(d, v * dt);
    return true;
  }

  record() {
    const t = this.trail || (this.trail = []), last = t[t.length - 1];
    if (!last || Math.hypot(this.x - last.x, this.z - last.z) > 0.02) { t.push({ x: this.x, z: this.z }); if (t.length > 60) t.shift(); }
  }
  behind(dist) { return Deer.prototype.behind.call({ x: this.x, z: this.z, trail: this.trail || [] }, dist); }

  poke() {
    const hen = this.mate || this;
    if (hen.step && (hen.step.do === 'fly' || hen.step.do === 'takeoff')) return;
    const now = this.f.clock;
    hen.pokes = (hen.lastPoke && now - hen.lastPoke < 10) ? (hen.pokes || 0) + 1 : 1;
    hen.lastPoke = now;
    this.f.sound(this.kind === 'duckling' ? 'cheep' : 'quack', { tap: true, n: hen.pokes >= 2 ? 5 : 2, pan: this.f.pan(this.x, this.y, this.z) });
    this.f.pebbles.ring(this.x, WATER_Y, this.z, 0.5); this.f.pebbles.ring(this.x, WATER_Y, this.z, 0.32, { delay: 0.18 });
    if (hen.pokes >= 2 && !hen.brood) { hen.plan = [{ do: 'takeoff' }]; hen.next(); return; }
    // a quack, then paddle off a little way from the fuss
    const cam = this.f.cameraDir(), to = this.f.waterNear(hen.x, hen.z, 0.5, 1.4, { x: hen.x + cam.x, z: hen.z + cam.z });
    if (!hen.brood) { hen.plan = [{ do: 'quack' }, ...(to ? [{ do: 'swim', path: [to], speed: 0.3 }] : []), { do: 'idle', time: rand(2, 4) }, { do: 'wander' }]; hen.next(); }
  }
}

// A frog: a leap through the air, nose up then nose down, and a plop; or onto a lily pad, where it sits,
// its throat going, until it has had enough or something puts it off.
class Frog extends Animal {
  constructor(f, from, to, pad = null) {
    super(f, 'frog');
    this.size = 0.07; this.height = 0.03;
    this.body = this.pivot(this.root, [0, 0, 0]);
    this.mesh(f.geo.frog, this.body, null, false);
    this.plainly();
    this.leap(from, to, pad);
  }
  leap(from, to, pad = null) {
    this.from = from; this.to = to; this.pad = pad; this.sits = 0;
    this.place(from.x, from.z, Math.atan2(to.x - from.x, to.z - from.z));
    this.t = 0; this.T = 0.34 + 0.2 * Math.hypot(to.x - from.x, to.z - from.z);
    this.low = from.y ?? 0.03;
  }
  // Climbed out onto a pad to sit in the sun.
  static out(f, pad) { const q = new Frog(f, { x: pad.x, z: pad.z }, { x: pad.x, z: pad.z + 0.01 }, pad); q.t = 9; q.climb = 0; q.settle(); q.yaw = rand(0, TAU); return q; }
  settle() { this.sits = rand(12, 34); this.pad.taken = this; this.x = this.pad.x; this.z = this.pad.z; this.call = rand(3, 12); }
  update(dt) {
    this.age += dt;
    const k = this.f.minScale(0.06, 2.6) * 1.2;
    if (this.sits > 0) {
      this.sits -= dt;
      this.climb = Math.min(1, (this.climb ?? 1) + dt * 3);
      this.y = WATER_Y + 0.016 - (1 - this.climb) * 0.04;
      this.root.rotation.x = 0;
      const calling = this.call < 0.32 && this.call > 0, p = calling ? 0.22 : 0.05 + 0.05 * Math.max(0, Math.sin(this.age * 7));
      this.body.scale.set(1 + p * 0.5, 1 + p, 1);
      if ((this.call -= dt) < -0.1) { this.call = rand(6, 16); }
      if (calling && !this.said) { this.said = true; if (this.f.daypart() !== 'day' && Math.random() < 0.6) this.f.sound('frog', { pan: this.f.pan(this.x, this.y, this.z) }); }
      if (!calling) this.said = false;
      this.root.scale.setScalar(k);
      this.sync();
      this.watchFor(dt);
      // something on the water comes close by, or it has had enough
      if (this.sits <= 0 || (this.age > 1 && this.f.list.some(a => a !== this && a.swims && !a.flying && Math.hypot(a.x - this.x, a.z - this.z) < 0.26))) this.off();
      return;
    }
    this.t += dt;
    const u = Math.min(1, this.t / this.T);
    this.x = lerp(this.from.x, this.to.x, u); this.z = lerp(this.from.z, this.to.z, u);
    this.y = WATER_Y + this.low * (1 - u) + Math.sin(u * Math.PI) * 0.16;
    this.root.rotation.x = -0.7 + u * (this.pad ? 0.7 : 1.5);
    this.body.scale.set(1, 1, 1 + 0.35 * Math.sin(u * Math.PI));
    this.root.scale.setScalar(k);
    this.sync();
    this.watchFor(dt);
    if (u < 1) return;
    if (this.pad && !this.pad.taken) { this.settle(); this.f.pebbles.ring(this.x, WATER_Y, this.z, 0.3, { strength: 0.4 }); return; }
    this.f.ripple(this.x, this.z, 0.9); this.f.splash(this.x, this.z, 3, 0.35); this.f.sound('plop'); this.done = true;
  }
  off() {
    if (this.pad) this.pad.taken = null;
    const to = this.f.wetNear(this.x, this.z, 0.24, 0.42) || { x: this.x, z: this.z + 0.02 };
    this.leap({ x: this.x, z: this.z }, to);
  }
  dispose() { if (this.pad && this.pad.taken === this) this.pad.taken = null; super.dispose(); }
  bits() { return [0xf4fbfc, 0x8fbf5a]; }
  poke() { if (this.sits > 0) { this.f.sound('frog', { tap: true, pan: this.f.pan(this.x, this.y, this.z) }); this.sits = 0.12; } }
}

// A water vole: out of one bed and across to another, nose up, with a V of ripples behind it, stopping now
// and then to look about. Anything untoward and it is gone, with a plop.
class Vole extends Animal {
  constructor(f, from, path) {
    super(f, 'vole');
    this.size = 0.1; this.height = 0.04; this.swims = true;
    this.body = this.pivot(this.root, [0, 0, 0]);
    this.mesh(f.geo.vole, this.body, null, false);
    this.plainly();
    this.place(from.x, from.z, Math.atan2(path[0].x - from.x, path[0].z - from.z));
    this.show = 0; this.wake = 0; this.stop = rand(0.8, 2.2);
    this.plan = [{ do: 'swim', path }, { do: 'in' }];
    this.seenAs = 'vole';
  }
  update(dt) {
    this.age += dt;
    if (!this.step) this.next();
    if (this.done) return;
    this.t += dt;
    const s = this.step;
    let nose = -0.1, moving = false;
    if (s.do === 'swim') {
      this.show = Math.min(1, this.show + dt * 3);
      if (this.wait > 0) { this.wait -= dt; nose = -0.34; this.yaw += Math.sin(this.age * 2.3) * dt * 0.7; } else {
        moving = true;
        if ((this.stop -= dt) < 0) { this.stop = rand(2, 4.5); this.wait = rand(0.4, 1.1); }
        if (this.along(dt, this.hurry ? 0.42 : 0.2, 4)) this.next();
      }
    } else if (s.do === 'in') { if ((this.show -= dt * 3) <= 0) { this.done = true; return; } }
    else if (s.do === 'dive') {
      nose = 0.9 * Math.min(1, this.t / 0.15); this.show = 1 - clamp((this.t - 0.16) / 0.14, 0, 1);
      if (this.show <= 0) { this.f.ripple(this.x, this.z, 0.9); this.f.splash(this.x, this.z, 3, 0.3); this.done = true; return; }
    }
    this.pitch = (this.pitch || 0) + (nose - (this.pitch || 0)) * Math.min(1, dt * 12);
    this.body.rotation.x = this.pitch;
    this.y = WATER_Y + Math.sin(this.age * 5) * 0.003 - (s.do === 'dive' ? 0.03 * Math.min(1, this.t / 0.2) : 0);
    this.root.scale.setScalar(Math.max(0.001, this.show) * this.f.minScale(0.1, 4) * 1.15);
    if (moving && this.show > 0.6 && (this.wake -= dt) <= 0) { this.wake = 0.34; this.f.wake(this.x - Math.sin(this.yaw) * 0.05, this.z - Math.cos(this.yaw) * 0.05, this.yaw, 1); }
    this.sync();
    this.watchFor(dt);
  }
  poke() { if (this.step && this.step.do === 'dive') return; this.f.sound('plop', { tap: true, pan: this.f.pan(this.x, this.y, this.z) }); this.plan = [{ do: 'dive' }]; this.next(); }
}

// An otter, seldom seen: a flat head and a long back slipping through the water. It rolls under with its
// tail in the air, comes up somewhere else, and may lie on its back a while with a fish.
class Otter extends Animal {
  constructor(f, from) {
    super(f, 'otter');
    const g = f.geo.otter;
    this.size = 0.3; this.height = 0.08; this.swims = true;
    this.roll = this.pivot(this.root, [0, 0, 0]);
    this.back = this.pivot(this.roll, [0, -0.012, -0.03]); this.mesh(g.back, this.back, null, false);
    this.head = this.pivot(this.roll, [0, 0.012, 0.13]); this.mesh(g.head, this.head, null, false);
    this.tail = this.pivot(this.roll, [0, -0.004, -0.13], 'YXZ'); this.mesh(g.tail, this.tail, null, false);
    // what shows when it lies on its back: a pale belly, two paws and the fish between them
    this.lying = this.pivot(this.roll, [0, 0, -0.03]);
    this.mesh(g.belly, this.lying, null, false);
    for (const s of [-1, 1]) this.mesh(g.paw, this.lying, [s * 0.026, 0.04, 0.05], false);
    this.fish = this.mesh(f.geo.fish, this.lying, [0, 0.095, 0.055], false); this.fish.rotation.y = Math.PI / 2;
    this.lying.visible = false;
    this.plainly();
    this.place(from.x, from.z); this.sink = 0; this.wake = 0; this.rounds = 0;
    this.f.ripple(this.x, this.z, 1);
    this.plan = [{ do: 'off' }];
    this.seenAs = 'otter';
  }
  update(dt) {
    this.age += dt;
    if (!this.step) this.next();
    if (this.done) return;
    this.t += dt;
    const s = this.step;
    let pitch = 0, head = -0.12, tail = Math.sin(this.age * 5) * 0.25, deep = 0;
    if (s.do === 'off') {
      const to = this.f.waterNear(this.x, this.z, 0.7, 1.7);
      if (!to || this.rounds >= 3) { this.plan = [{ do: 'dive', last: true }]; this.next(); return; }
      this.rounds++;
      this.plan = [{ do: 'swim', path: [to] }, ...(this.rounds === 2 ? [{ do: 'float', time: rand(4, 6.5) }] : [{ do: 'look', time: rand(0.8, 1.6) }]), { do: 'dive' }];
      this.next(); return;
    } else if (s.do === 'swim') {
      if (this.along(dt, 0.34, 3)) this.next();
      if ((this.wake -= dt) <= 0) { this.wake = 0.26; this.f.wake(this.x - Math.sin(this.yaw) * 0.12, this.z - Math.cos(this.yaw) * 0.12, this.yaw, 1.5); }
    } else if (s.do === 'look') { head = -0.5; if (this.t > s.time) this.next(); }
    else if (s.do === 'float') {
      if (!s.on) { s.on = true; this.lying.visible = true; this.f.ripple(this.x, this.z, 0.8); }
      head = -0.55 + Math.max(0, Math.sin(this.t * 6)) * 0.25; tail = Math.sin(this.age * 2) * 0.3;
      this.fish.rotation.z = Math.sin(this.t * 6) * 0.2;
      if (this.t > s.time) { this.lying.visible = false; this.f.splash(this.x, this.z, 5, 0.5); this.next(); }
    } else if (s.do === 'dive') {
      // over it goes, head first, and the tail last of all
      const u = this.t / 0.75;
      if (!s.on) { s.on = true; this.f.sound('plop', { pan: this.f.pan(this.x, this.y, this.z) }); }
      pitch = 1.5 * Math.min(1, u * 1.6); deep = 0.26 * clamp((u - 0.35) / 0.65, 0, 1); head = 0.3;
      if (u < 1) { this.x += Math.sin(this.yaw) * dt * 0.2; this.z += Math.cos(this.yaw) * dt * 0.2; }
      else {
        if (!s.under) { s.under = true; this.f.ripple(this.x, this.z, 1.1); this.root.visible = false; if (s.last) { this.done = true; return; } }
        if (u > 3.4) {                                   // up again, a little way off
          const to = this.f.waterNear(this.x, this.z, 0.4, 1) || this;
          this.x = to.x; this.z = to.z; this.root.visible = true; this.sink = 0.2; this.pitch = -0.4;
          this.f.ripple(this.x, this.z, 1); this.f.splash(this.x, this.z, 4, 0.4);
          this.plan = [{ do: 'off' }]; this.next();
        }
      }
    }
    const k = Math.min(1, dt * 8);
    this.sink = (this.sink || 0) + (deep - (this.sink || 0)) * (deep ? 1 : k);
    this.pitch = (this.pitch || 0) + (pitch - (this.pitch || 0)) * k;
    this.roll.rotation.x = this.pitch;
    this.head.rotation.x += (head - this.head.rotation.x) * k;
    this.tail.rotation.y = tail;
    this.y = WATER_Y + Math.sin(this.age * 2) * 0.006 - this.sink;
    this.root.scale.setScalar(this.f.minScale(0.3, 7) * 1.2);
    this.sync();
    this.watchFor(dt);
  }
  poke() {
    if (!this.step || this.step.do === 'dive') return;
    this.f.sound('splash', { tap: true, pan: this.f.pan(this.x, this.y, this.z) }); this.f.splash(this.x, this.z, 8, 0.7);
    this.lying.visible = false; this.rounds = Math.max(this.rounds, 2);
    this.plan = [{ do: 'dive' }]; this.next();
  }
}

// A dragonfly hunting over the reeds: a dart, a hover, a dart, and after a while off it goes.
class Dragonfly extends Animal {
  constructor(f, reeds) {
    super(f, 'dragonfly');
    this.size = 0.09; this.height = 0.02;
    this.reeds = reeds;
    this.mesh(f.geo.dragonfly, this.root, null, false);
    const p = this.spot();
    this.place(p.x, p.z, rand(0, TAU)); this.y = p.y;
    this.stay = rand(14, 28); this.hover = rand(0.4, 1.2); this.dart = null;
  }
  // somewhere over the water by the reeds, well clear of the board
  spot() {
    const R = this.reeds;
    for (let i = 0; i < 12; i++) {
      const a = rand(0, TAU), d = rand(0.15, 0.7), x = R.x + Math.sin(a) * d, z = R.z + Math.cos(a) * d, k = this.f.cellAt(x, z);
      if (k >= 0 && this.f.hab.kind[k] && (this.f.hab.fit[k] & BIG)) return { x, y: WATER_Y + rand(0.1, 0.32), z };
    }
    return { x: R.x, y: WATER_Y + 0.3, z: R.z };
  }
  // Tapped, it is somewhere else before you have seen it go, and somewhere else again; the second time it leaves.
  poke() {
    this.f.sound('whirr', { tap: true, pan: this.f.pan(this.x, this.y, this.z) });
    if (this.jinks) this.stay = 0;
    this.jinks = 3; this.dart = null; this.hover = 0;
  }
  update(dt) {
    this.age += dt;
    const d = this.dart;
    if (d) {
      this.t += dt;
      const u = ease(Math.min(1, this.t / d.T));
      this.x = lerp(d.from.x, d.to.x, u); this.y = lerp(d.from.y, d.to.y, u); this.z = lerp(d.from.z, d.to.z, u);
      if (this.t >= d.T) { this.dart = null; this.hover = this.jinks > 1 ? (this.jinks--, 0.06) : rand(0.5, 2.2); if (d.away) { this.done = true; return; } }
    } else {
      this.hover -= dt;
      this.y += Math.sin(this.age * 9) * 0.0004;
      if (this.hover <= 0) {
        const away = this.age > this.stay, to = away ? this.f.skyExit(this.x, this.y, this.z, rand(0, TAU)) : this.spot();
        this.dart = { from: { x: this.x, y: this.y, z: this.z }, to, T: away ? 1.6 : rand(0.22, 0.45) * (this.jinks > 1 ? 0.6 : 1), away };
        this.t = 0;
        this.yaw = this.goal = Math.atan2(to.x - this.x, to.z - this.z);   // they turn on the spot, then go
      }
    }
    this.root.rotation.z = Math.sin(this.age * 31) * 0.05;
    this.root.scale.setScalar(this.f.minScale(0.09, 3));
    this.sync();
  }
}

// A heron: wades at the edge of the water, motionless for long spells, then stabs at a fish.
class Heron extends Animal {
  constructor(f) {
    super(f, 'heron');
    const g = f.geo.heron;
    this.size = 0.35; this.height = 0.6;
    this.legs = [-0.02, 0.02].map(x => { const p = this.pivot(this.root, [x, 0.3, 0]); this.mesh(g.leg, p); return p; });
    this.body = this.pivot(this.root, [0, 0.3, 0]);
    this.mesh(g.body, this.body);
    this.neck1 = this.pivot(this.body, [0, 0.085, 0.095]);
    this.mesh(g.neck1, this.neck1);
    this.neck2 = this.pivot(this.neck1, [0, 0.11, 0]);
    this.mesh(g.neck2, this.neck2);
    this.head = this.pivot(this.neck2, [0, 0.11, 0]);
    this.mesh(g.head, this.head);
    this.catch = this.mesh(f.geo.fish, this.head, [0, 0.0, 0.13], false);
    this.catch.rotation.y = Math.PI / 2; this.catch.visible = false;
    this.wings = [1, -1].map(s => { const p = this.pivot(this.body, [s * 0.04, 0.08, 0], 'YXZ'); p.rotation.y = s > 0 ? 0 : Math.PI; this.mesh(g.wing, p); p.visible = false; return p; });
    // absolute angles of the body, the two halves of the neck and the head (0 = upright; head 0 = level)
    this.pose = { body: -0.45, n1: -0.25, n2: 0.95, head: 0.1, legs: 0, step: 0 };
    this.flap = 0;
  }

  update(dt) {
    this.age += dt;
    if (!this.step) this.next();
    if (this.done) return;
    const s = this.step;
    this.t += dt;
    let want = { body: -0.45, n1: -0.25, n2: 0.95, head: 0.1, legs: 0, step: 0 }, wings = 0;
    if (s.do === 'fly') {
      // great slow wingbeats, neck drawn in, legs trailing; the wings spread wide to brake at the end
      const T = s.time, u = Math.min(1, this.t / T), e = s.land ? 1 - (1 - u) * (1 - u) : u * u;
      alongPath(s.pts, s.len, e, _fp);
      this.x = _fp.x; this.y = _fp.y; this.z = _fp.z;
      this.goal = _fp.yaw; this.turn(dt, 3);
      const braking = s.land && u > 0.8;
      want = braking ? { body: -0.7, n1: -0.2, n2: 1.0, head: 0.2, legs: 0.2, step: 0 } : { body: 0, n1: -0.9, n2: 2.2, head: 0, legs: 1.4, step: 0 };
      wings = braking ? 2 : 1;
      if (u >= 1) { if (s.land) { this.f.splash(this.x, this.z, 6, 0.6); this.y = WATER_Y - 0.1; } this.next(); if (!s.land) { this.done = true; return; } }
    } else if (s.do === 'stand') {
      // it stands looking out over the open water, never into the bank
      if (s.face == null) s.face = this.f.openWay(this.x, this.z);
      this.goal = s.face; this.turn(dt, 1.2);
      if (this.t > s.time) this.next();
    } else if (s.do === 'hunch') {
      want = { body: -0.3, n1: -0.6, n2: 1.9, head: 0.05, legs: 0, step: 0 };
      if (this.t > s.time) this.next();
    } else if (s.do === 'wade') {
      // one slow deliberate step, a leg lifted high
      if (!s.from) { s.from = { x: this.x, z: this.z }; s.to = s.to || this.f.waterNear(this.x, this.z, 0.06, 0.16, null, [0.24, 0.75]) || s.from; this.goal = Math.atan2(s.to.x - this.x, s.to.z - this.z); }
      const u = Math.min(1, this.t / 1.6);
      this.x = s.from.x + (s.to.x - s.from.x) * ease(u); this.z = s.from.z + (s.to.z - s.from.z) * ease(u);
      this.turn(dt, 2);
      want.step = Math.sin(u * Math.PI);
      if (u >= 1) this.next();
    } else if (s.do === 'aim') {
      // the neck draws slowly back and down, the bill on the water (open water: it turns from the bank first)
      if (s.face == null) s.face = this.f.openWay(this.x, this.z);
      this.goal = s.face; this.turn(dt, 1.5);
      want = { body: -0.2, n1: 0.1, n2: 1.4, head: 0.9, legs: 0, step: 0 };
      if (this.t > s.time) this.next();
    } else if (s.do === 'strike') {
      const u = this.t / 0.5;
      want = u < 0.35 ? { body: 0.05, n1: 0.95, n2: 1.25, head: 1.35, legs: 0, step: 0 } : { body: -0.3, n1: 0.2, n2: 1.2, head: 0.6, legs: 0, step: 0 };
      if (!s.hit && u > 0.3) { s.hit = true; const h = this.head.getWorldPosition(_v); this.f.splash(h.x, h.z, 5, 0.5); this.f.sound('plop'); if (Math.random() < 0.45) s.caught = true; }
      if (u >= 1) { if (s.caught) this.plan.unshift({ do: 'swallow', time: 1.6 }); this.next(); }
    } else if (s.do === 'swallow') {
      this.catch.visible = this.t < 1.2;
      want = { body: -0.45, n1: -0.2, n2: 0.8, head: this.t < 1.1 ? -0.3 - Math.abs(Math.sin(this.t * 7)) * 0.3 : 0.1, legs: 0, step: 0 };
      if (this.t > s.time) { this.catch.visible = false; this.next(); }
    } else if (s.do === 'takeoff') {
      const way = this.f.flightOut(this.x, this.y, this.z, { clear: 0.5, climbs: [0.4, 0.6, 0.85, 1.2, 1.6], prefer: this.yaw }) || this.f.springOut(this.x, this.z, this.yaw);
      this.plan = [{ do: 'fly', pts: way.pts, len: way.len, time: way.len / 1.7 }];
      this.f.splash(this.x, this.z, 6, 0.6);
      this.next();
    } else if (s.do === 'hunt') {
      // the rest of its stay, one spell at a time; then away
      if (this.age > this.stay) { this.plan = [{ do: 'takeoff' }]; this.next(); return; }
      const r = Math.random();
      this.plan = r < 0.35 ? [{ do: 'stand', time: rand(5, 11) }, { do: 'hunt' }]
        : r < 0.6 ? [{ do: 'wade' }, { do: 'stand', time: rand(2, 5) }, { do: 'hunt' }]
        : r < 0.88 ? [{ do: 'aim', time: rand(2, 4.5) }, { do: 'strike' }, { do: 'stand', time: rand(2, 4) }, { do: 'hunt' }]
        : [{ do: 'hunch', time: rand(6, 12) }, { do: 'hunt' }];
      this.next();
      return;
    }
    const P = this.pose, k = Math.min(1, dt * (s.do === 'strike' ? 22 : s.do === 'fly' ? 4 : 2.2));
    for (const key of Object.keys(want)) P[key] += (want[key] - P[key]) * k;
    this.body.rotation.x = P.body;
    this.neck1.rotation.x = P.n1 - P.body;
    this.neck2.rotation.x = P.n2 - P.n1;
    this.head.rotation.x = Math.PI / 2 - P.n2 + P.head - Math.PI / 2;
    this.legs[0].rotation.x = P.legs - P.step * 0.9; this.legs[1].rotation.x = P.legs;
    this.legs[0].position.y = 0.3 + P.step * 0.06;
    for (const w of this.wings) w.visible = wings > 0;
    if (wings > 0) { this.flap += dt * (wings > 1 ? 7 : 4.2); const a = Math.sin(this.flap) * (wings > 1 ? 0.8 : 0.65); for (const w of this.wings) w.rotation.z = a; }
    if (s.do !== 'fly') this.y = WATER_Y - 0.1;
    this.sync();
    this.watchFor(dt);
  }

  poke() {
    if (!this.step || this.step.do === 'fly' || this.startled) return;
    this.startled = true;
    this.f.sound('croak', { tap: true, pan: this.f.pan(this.x, this.y, this.z) }); this.f.sound('wings', { tap: true, big: true, delay: 0.25, pan: this.f.pan(this.x, this.y, this.z) });
    this.plan = [{ do: 'takeoff' }];
    this.next();
  }
}

// A fish jumping clear of the water, a small splash going out and coming down.
class Fish extends Animal {
  constructor(f, at, { dir, up = 1.5, along = 0.45, salmon = false } = {}) {
    super(f, 'fish');
    this.mesh(salmon ? f.geo.salmon : f.geo.fish, this.root, null, false);
    this.size = 0.12; this.height = 0.1;
    this.x = at.x; this.z = at.z; this.y = WATER_Y;
    const a = dir ?? rand(0, TAU);
    this.v = { x: Math.sin(a) * along, y: up, z: Math.cos(a) * along };
    this.yaw = a; this.salmon = salmon;
    f.splash(this.x, this.z, salmon ? 6 : 4, 0.6);
  }
  update(dt) {
    this.age += dt;
    this.v.y -= 6 * dt;
    this.x += this.v.x * dt; this.y += this.v.y * dt; this.z += this.v.z * dt;
    if (this.y < WATER_Y && this.v.y < 0) {
      this.f.splash(this.x, this.z, this.salmon ? 10 : 7, 0.8);
      this.f.ripple(this.x, this.z, 1);
      this.f.sound(this.salmon ? 'splash' : 'plop');
      this.done = true;
      return;
    }
    this.root.rotation.x = -Math.atan2(this.v.y, Math.hypot(this.v.x, this.v.z)) * 0.8 + Math.sin(this.age * 30) * 0.15;
    this.root.scale.setScalar(this.f.minScale(0.1, 3));
    this.sync();
  }
}

// A small bird or an owl, flushed out of a tree: away on quick wingbeats to beyond the screen's edge.
class Flyer extends Animal {
  constructor(f, kind, from, to, way = null) {
    super(f, kind);
    this.way = way;
    const g = f.geo[kind];
    this.mesh(g.body, this.root, null, false);
    this.wings = [1, -1].map(s => { const p = this.pivot(this.root, [s * (kind === 'owl' ? 0.04 : 0.022), 0.01, 0], 'YXZ'); p.rotation.y = s > 0 ? 0 : Math.PI; this.mesh(g.wing, p, null, false); return p; });
    this.from = from; this.to = to; this.via = { x: (from.x + to.x) / 2, y: Math.max(from.y, to.y) + 0.5, z: (from.z + to.z) / 2 };
    this.time = (way ? way.len : Math.hypot(to.x - from.x, to.z - from.z)) / (kind === 'owl' ? 1.6 : 2.4);
    this.size = kind === 'owl' ? 0.16 : 0.09;
    this.yaw = Math.atan2(to.x - from.x, to.z - from.z);
    this.x = from.x; this.y = from.y; this.z = from.z; this.beat = Math.random();
  }
  update(dt) {
    this.age += dt;
    const u = Math.min(1, this.age / this.time), w = 1 - u, a = this.from, b = this.via, c = this.to;
    if (this.way) { alongPath(this.way.pts, this.way.len, u, _fp); this.x = _fp.x; this.y = _fp.y; this.z = _fp.z; this.yaw = _fp.yaw; }
    else {
      this.x = w * w * a.x + 2 * w * u * b.x + u * u * c.x;
      this.y = w * w * a.y + 2 * w * u * b.y + u * u * c.y;
      this.z = w * w * a.z + 2 * w * u * b.z + u * u * c.z;
    }
    // a small bird bounds: a burst of beats, wings shut, a dip; an owl beats slowly and glides
    const q = (this.age * (this.kind === 'owl' ? 0.45 : 2.2) + this.beat) % 1, shut = this.kind !== 'owl' && q > 0.62 && this.age > 0.5;
    const beat = this.kind === 'owl' ? (q > 0.55 ? 0.12 : Math.sin(this.age * 15) * 0.7) : shut ? -1.1 : Math.sin(this.age * 68) * 0.95;
    this.wing = (this.wing || 0) + (beat - (this.wing || 0)) * Math.min(1, dt * 40);
    for (const wg of this.wings) wg.rotation.z = this.wing;
    if (this.kind !== 'owl') this.y += 0.05 * Math.min(1, this.age * 2) * (q < 0.62 ? (q / 0.62) * 2 - 1 : 1 - 2 * ((q - 0.62) / 0.38));
    this.root.scale.setScalar(this.f.minScale(this.size, 3));
    this.sync();
    if (u >= 1) this.done = true;
  }
}

// ---- the keeper of it all ----------------------------------------------------------------------------

export class Fauna {
  constructor(stage) {
    this.stage = stage; this.world = stage.world;
    this.root = new THREE.Group();
    this.root.name = 'fauna';
    stage.scene.add(this.root);
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    this.geo = faunaGeometry();
    this.list = [];
    this.n = 0; this.hab = null; this.clock = 0;
    this.next = {};
    this.counts = {};
    this.shakes = [];
    this.bow = new Bow(stage);
    this.beds = new ReedBeds(this);
    this.lastMist = 0;
    this.pebbles = null;                                // made once the stage holds this (see build)
  }

  sound(name, opts) { const s = this.stage.board && this.stage.board.sound; if (s) s(name, opts); }

  build(n) {
    this.clear();
    this.n = n; this.hab = null; this.clock = 0;
    this.next = { big: rand(16, 32), rabbit: rand(8, 18), duck: rand(22, 40), fish: rand(6, 14), dragonfly: rand(25, 50), frog: rand(10, 25), vole: rand(35, 70), chorus: rand(12, 30) };
    this.beds.build();                                  // the reeds come up once the new board is in view (update)
    this.bow.hide();
    if (this.pebbles) this.pebbles.clear(); else this.pebbles = new Pebbles(this.stage);
  }

  clear() {
    for (const a of this.list) a.dispose();
    this.list = [];
    for (const s of this.shakes) this.setTree(s, 0, 0);
    this.shakes = [];
  }

  add(a) { this.list.push(a); this.counts[a.kind] = (this.counts[a.kind] || 0) + 1; return a; }
  has(kind) { return this.list.some(a => a.kind === kind && !a.done); }
  count(kind) { return this.list.filter(a => a.kind === kind && !a.done).length; }

  update(dt) {
    const st = this.stage;
    if (!this.n || !st.view || !st.base) return;
    this.updateShakes(dt);
    this.beds.update(dt);
    this.bow.update(dt);
    this.pebbles.update(dt);
    // the spray thrown up as a game is won: in daylight, often enough, a bow stands in it
    const mist = this.world.mist || 0;
    if (mist > 0.7 && mist > this.lastMist + 0.3 && this.daypart() !== 'night' && Math.random() < 0.5) this.later(0.8, () => this.rainbow());
    this.lastMist = mist;
    if (st.reduced) { if (this.list.length) this.clear(); return; }
    this.clock += dt;
    for (const k of Object.keys(this.next)) this.next[k] -= dt;
    if (this.next.big <= 0) this.next.big = this.spawnBig() ? rand(70, 130) : rand(10, 18);
    if (this.next.rabbit <= 0) this.next.rabbit = this.spawnRabbit() ? rand(30, 65) : rand(8, 15);
    if (this.next.duck <= 0) this.next.duck = this.spawnWaterfowl() ? rand(70, 140) : rand(12, 22);
    if (this.next.fish <= 0) this.next.fish = this.fishEvent() ? rand(14, 38) : rand(5, 10);
    if (this.next.dragonfly <= 0) this.next.dragonfly = this.spawnDragonfly() ? rand(60, 130) : rand(20, 40);
    if (this.next.frog <= 0) this.next.frog = this.frogOut() ? rand(35, 80) : rand(15, 30);
    if (this.next.vole <= 0) this.next.vole = this.voleOut() ? rand(80, 160) : rand(20, 40);
    if (this.next.chorus <= 0) this.next.chorus = this.daypart() === 'night' && this.chorus() ? rand(25, 60) : rand(12, 30);
    for (const a of [...this.list]) {
      this.jump(a, dt);
      if (a.done) { a.dispose(); this.list.splice(this.list.indexOf(a), 1); }
    }
  }

  // One creature's frame. Just tapped, it jumps out of its skin on top of whatever it is doing: a hop with
  // a stretch, a squash as it lands, and then it is away.
  jump(a, dt) {
    const R = a.root;
    if (!R || !(a.start > 0)) { a.update(dt); return; }
    if (a.plain) R.scale.copy(a.plain);
    a.update(dt);
    if (a.done) return;
    a.plain = (a.plain || new THREE.Vector3()).copy(R.scale);
    a.start = Math.max(0, a.start - dt / 0.36);
    const u = 1 - a.start, up = u < 0.55 ? Math.sin((u / 0.55) * Math.PI) : 0, k = u < 0.55 ? 0.22 * up : -0.2 * Math.sin(((u - 0.55) / 0.45) * Math.PI) * (1 - u) * 2;
    R.position.y += up * a.height * (a.swims ? 0.12 : 0.28);
    R.scale.set(a.plain.x * (1 - k * 0.45), a.plain.y * (1 + k), a.plain.z * (1 - k * 0.45));
    if (!a.start) R.scale.copy(a.plain);
  }

  // Three short strokes over the head of something startled, as you would draw them, and a little of what
  // it is standing in kicked up. `at` is its head, `size` how big it is; `bits` the colours thrown up.
  surprise(at, size, bits = null) {
    const fx = this.stage.fx, yaw = this.cameraYaw(), cx = Math.cos(yaw), cz = -Math.sin(yaw), b = this.stage.board, px = 1 / ((b && (b.artCloseness || b.closeness)) || 17);
    const r0 = Math.max(size * 0.5, px * 3);
    for (const a of [-0.75, 0, 0.75]) for (let k = 0; k < 3; k++) {
      const r = r0 + (k + 1) * px * 1.05, dx = Math.sin(a), dy = Math.cos(a);
      fx.emit(at.x + cx * dx * r, at.y + dy * r * 1.25, at.z + cz * dx * r, { vx: cx * dx * px * 9, vy: dy * px * 11, vz: cz * dx * px * 9, color: 0xfff3d0, size: 1, life: 0.3, drag: 3 });
    }
    if (bits) for (let i = 0; i < 7; i++) {
      const a = rand(0, TAU), v = rand(0.2, 0.5);
      fx.emit(at.x, at.y - size * 0.5, at.z, { vx: Math.sin(a) * v, vy: rand(0.4, 1), vz: Math.cos(a) * v, color: pick(bits), size: 1, life: rand(0.4, 0.7), gravity: 2.8 });
    }
  }

  // Which side of the scene a point is on, for the ear: -0.7 (left) .. 0.7.
  pan(x, y, z) { const st = this.stage; return st.view ? clamp((this.screen(x, y, z).x / st.cssW) * 2 - 1, -1, 1) * 0.7 : 0; }

  // A piece has come down on the board: heads go up out of the grass, the nearest first.
  heed(x, z) {
    if (this.stage.reduced) return;
    for (const a of this.list) {
      if (!a.root || a.startled || a.mother || !a.heed) continue;
      const d = Math.hypot(a.x - x, a.z - z);
      if (d < 8 && Math.random() < 0.75 - d * 0.06) this.later(0.05 + d * 0.06, () => { if (!a.done && !a.startled) a.heed(); });
    }
  }

  // The quickest way off by land, with as much room as it can have: a way there nearly always is.
  wayOff(x, z, need, fit) { for (const [n, f] of [[need, fit], [need * 0.5, fit], [0.12, SMALL], [0.05, 0]]) { const p = this.routeOut(x, z, n, f); if (p) return p; } return null; }

  // ---- the lie of the land -------------------------------------------------------------------------

  // Where creatures may go: a grid over the whole diorama marking land and open water, how much room
  // each spot has (from trees, rocks, props, the cliff edge or the shore), and whether something standing
  // there would come anywhere near the board on screen, from either camera turn. Made when first needed.
  habitat() {
    if (this.hab) return this.hab;
    const w = this.world, { X0, X1, Z0, Z1 } = w.extent;
    const nx = Math.ceil((X1 - X0) / CELL), nz = Math.ceil((Z1 - Z0) / CELL), N = nx * nz;
    const kind = new Uint8Array(N), fit = new Uint8Array(N), room = new Float32Array(N), ground = new Float32Array(N);
    // obstacles in buckets: trees, rocks, the camps and the cabin (from the world's own keep-clear list), and bushes
    const BK = 2, bw = Math.ceil((X1 - X0) / BK) + 1, bh = Math.ceil((Z1 - Z0) / BK) + 1;
    const buckets = Array.from({ length: bw * bh }, () => []);
    const put = (x, z, r) => { const i = Math.floor((x - X0) / BK), j = Math.floor((z - Z0) / BK); if (i >= 0 && j >= 0 && i < bw && j < bh) buckets[j * bw + i].push([x, z, r]); };
    for (const [x, z, r] of w.avoid || []) put(x, z, r);
    for (const [x, , z, s] of (w.flora && w.flora.bushes) || []) put(x, z, 0.26 * s);
    for (const [x, , z, s] of (w.flora && w.flora.pines) || []) put(x, z, 0.55 * s);
    const clear = (x, z) => {
      let best = 4;
      const bi = Math.floor((x - X0) / BK), bj = Math.floor((z - Z0) / BK);
      for (let j = Math.max(0, bj - 2); j <= Math.min(bh - 1, bj + 2); j++) for (let i = Math.max(0, bi - 2); i <= Math.min(bw - 1, bi + 2); i++)
        for (const [ax, az, ar] of buckets[j * bw + i]) { const d = Math.hypot(x - ax, z - az) - ar; if (d < best) best = d; }
      return best;
    };
    const H = (x, z) => w.heightAt(x, z);
    const slope = (x, z) => Math.hypot(H(x + 0.2, z) - H(x - 0.2, z), H(x, z + 0.2) - H(x, z - 0.2)) / 0.4;
    const falls = w.fallPoints && w.fallPoints.upper;
    const land = [], water = [];
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, x = X0 + (i + 0.5) * CELL, z = Z0 + (j + 0.5) * CELL;
      const y = ground[k] = H(x, z);
      if (y < -12) continue;
      const { dU, dD, tN, tF } = w.info(x, z);
      const beyond = Math.max(0, -dU, -dD);
      const upper = beyond > 0 && -dU - w.Lup > -0.6;             // the plateau and the channel above the upper falls
      if (y > -0.35 && !(upper && y < 2.1)) {
        if (z > w.zEsc(x) - 0.6 || slope(x, z) > 0.42) continue;
        kind[k] = 1; land.push(k);
        room[k] = clear(x, z);
        if (w.clearOfBoard(x, y, z, 0.2, 0.1, 0.75)) fit[k] |= SMALL;
        if ((fit[k] & SMALL) && w.clearOfBoard(x, y, z, 0.8, 0.28, 1.05)) fit[k] |= BIG;
      } else if (y < WATER_Y - 0.08 && !upper && this.wetAt(x, z)) {
        if (z > w.zEsc(x) - 1.7) continue;
        if (falls && Math.hypot(x - falls.x, z - falls.z) < 1.3) continue;
        kind[k] = 2; water.push(k);
        if (w.clearOfBoard(x, WATER_Y, z, 0.16, 0.1, 0.6)) fit[k] |= SMALL;
        if ((fit[k] & SMALL) && w.clearOfBoard(x, WATER_Y, z, 0.62, 0.22, 0.95)) fit[k] |= BIG;
      }
    }
    // how far each spot is from the edge of its own kind: land from the cliff or the water, water from the shore
    const edge = new Float32Array(N);
    for (const type of [1, 2]) edgeDistance(kind, nx, nz, type, edge);
    for (const k of land) room[k] = Math.min(room[k], edge[k]);
    // near the shore, measure the open water round the spot itself: a cell's centre can be well short of
    // a cliff's foot or a wall's face on the cell grid
    for (const k of water) { const i = k % nx, j = (k - i) / nx; room[k] = edge[k] > 1.2 ? edge[k] : Math.min(edge[k], this.roomAt(X0 + (i + 0.5) * CELL, Z0 + (j + 0.5) * CELL)); }
    this.hab = { nx, nz, X0, Z0, kind, fit, room, ground, land, water };
    this.canopy = null;
    return this.hab;
  }

  cellAt(x, z) {
    const h = this.habitat(), i = Math.floor((x - h.X0) / CELL), j = Math.floor((z - h.Z0) / CELL);
    return i < 0 || j < 0 || i >= h.nx || j >= h.nz ? -1 : j * h.nx + i;
  }
  centreOf(k) { const h = this.hab; return { x: h.X0 + ((k % h.nx) + 0.5) * CELL, z: h.Z0 + (Math.floor(k / h.nx) + 0.5) * CELL }; }
  ok(k, type, need, fit) { const h = this.hab; return k >= 0 && h.kind[k] === type && h.room[k] >= need && (h.fit[k] & fit) === fit; }
  walkable(x, z, need, fit) { return this.ok(this.cellAt(x, z), 1, need, fit); }
  swimmable(x, z, need, fit = SMALL) { return this.ok(this.cellAt(x, z), 2, need, fit); }
  ground(x, z) { return this.world.heightAt(x, z); }
  // Is the straight line from a to b all on cells that pass `test`?
  line(ax, az, bx, bz, test) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(d / (CELL * 0.5)));
    for (let i = 0; i <= n; i++) if (!test(this.cellAt(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n))) return false;
    return true;
  }

  // Breadth-first over cells that pass `pass`, from the cell at (x, z) to one that passes `goal`
  // (one of the first few found, at random); the path comes back pulled straight where it can be.
  route(x, z, pass, goal, take = 10) {
    const h = this.habitat(), { nx, nz } = h, N = nx * nz;
    const start = this.cellAt(x, z);
    if (start < 0) return null;
    const prev = new Int32Array(N).fill(-2), queue = new Int32Array(N);
    let head = 0, tail = 0;
    prev[start] = -1; queue[tail++] = start;
    const found = [];
    while (head < tail && found.length < take) {
      const k = queue[head++], i = k % nx, j = (k - i) / nx;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue;
        const kk = jj * nx + ii;
        if (prev[kk] !== -2 || !pass(kk)) continue;
        if (di && dj && !(pass(j * nx + ii) && pass(jj * nx + i))) continue;     // no cutting corners
        prev[kk] = k; queue[tail++] = kk;
        if (goal(kk)) found.push(kk);
      }
    }
    if (!found.length) return null;
    const cells = [];
    for (let k = pick(found); k >= 0; k = prev[k]) cells.push(k);
    cells.reverse();
    const pts = cells.map(k => this.centreOf(k));
    pts[0] = { x, z };
    const test = k => k >= 0 && pass(k);
    const out = [pts[0]];
    for (let a = 0; a < pts.length - 1;) {
      let b = pts.length - 1;
      while (b > a + 1 && !this.line(pts[a].x, pts[a].z, pts[b].x, pts[b].z, test)) b--;
      out.push(pts[b]); a = b;
    }
    return out.slice(1);
  }

  // A way from (x, z) to somewhere out of sight, over land with room `need`.
  routeOut(x, z, need, fit) {
    const pass = k => this.ok(k, 1, need * 0.8, fit);
    const goal = k => { const c = this.centreOf(k); return this.hidden(c.x, this.hab.ground[k], c.z, 0.7); };
    return this.route(x, z, pass, goal, 12);
  }

  // ---- the screen ----------------------------------------------------------------------------------

  // Where a world point lands on screen (CSS px), in the view as it is or in the whole-board view.
  screen(x, y, z, whole = false) {
    const st = this.stage, b = st.base;
    const v = whole && b ? { s: b.s, x: b.cx - b.scx * b.s, y: b.cy - (st.cssH - b.scy) * b.s } : st.view;
    _v.set(x, y, z).applyMatrix4(st.camera.matrixWorldInverse);
    return { x: (_v.x - v.x) / v.s, y: st.cssH - (_v.y - v.y) / v.s };
  }

  // Is the point (and the point `top` above it) clear of the HUD in view, by `m` px? When zoomed in,
  // somewhere the whole-board view shows will do as well (unless `strict`).
  inView(x, y, z, top = 0, m = 24, whole = true) {
    const st = this.stage, ins = st.insets, W = st.cssW, H = st.cssH;
    const inside = q => q.x > ins.left + m && q.x < W - ins.right - m && q.y > ins.top + m && q.y < H - ins.bottom - m;
    const test = w => inside(this.screen(x, y, z, w)) && inside(this.screen(x, y + top, z, w));
    return test(false) || (whole && st.zoomed && test(true));
  }

  // Out of sight: beyond the edges of the screen, in the view as it is and in the whole-board view.
  hidden(x, y, z, top = 0.5) {
    const st = this.stage, W = st.cssW, H = st.cssH, m = 12;
    const out = q => q.x < -m || q.x > W + m || q.y < -m || q.y > H + m;
    for (const w of [false, true]) if (!(out(this.screen(x, y, z, w)) && out(this.screen(x, y + top, z, w)))) return false;
    return true;
  }

  cameraYaw() { return this.stage.camYaw ?? this.stage.yaw ?? 0; }
  cameraDir() { const a = this.cameraYaw(); return { x: Math.sin(a), z: Math.cos(a) }; }
  minScale(len, px = 2.5) { const b = this.stage.board, c = (b && (b.artCloseness || b.closeness)) || 17; return Math.max(1, px / (len * c)); }

  // A random cell of the given type in view, passing the given needs.
  spotInView(type, need, fit, top, tries = 400, test = null) {
    const h = this.habitat(), list = type === 1 ? h.land : h.water;
    if (!list.length) return -1;
    for (let t = 0; t < tries; t++) {
      const k = list[Math.floor(Math.random() * list.length)];
      if (!this.ok(k, type, need, fit)) continue;
      const c = this.centreOf(k), y = type === 1 ? h.ground[k] : WATER_Y;
      if (!this.inView(c.x, y, c.z, top, 30)) continue;
      if (test && !test(k, c)) continue;
      return k;
    }
    return -1;
  }

  // Open water near (x, z), between `min` and `max` away (away from `from` if given), reachable in a straight line.
  waterNear(x, z, min, max, from = null, shore = null) {
    const test = k => this.ok(k, 2, shore ? shore[0] : 0.25, SMALL) && (!shore || this.hab.room[k] <= shore[1]);
    for (let t = 0; t < 40; t++) {
      let a = rand(0, TAU);
      if (from) a = Math.atan2(x - from.x, z - from.z) + rand(-0.8, 0.8);
      const d = rand(min, max), p = { x: x + Math.sin(a) * d, z: z + Math.cos(a) * d };
      if (!test(this.cellAt(p.x, p.z)) || !this.inView(p.x, WATER_Y, p.z, 0.1, 16)) continue;
      if (!this.swimLine(x, z, p.x, p.z, 0.1)) continue;
      return p;
    }
    return null;
  }

  // ---- open water -------------------------------------------------------------------------------------
  // The river over its bed: not the foot of a cliff or the bank, not under the board, and not where the
  // Mason's walls at its two ends stand out over the water.
  wetAt(x, z) {
    const w = this.world;
    if (w.heightAt(x, z) > WATER_Y - 0.03) return false;
    const { tN, tF, dU, dD } = w.info(x, z);
    return !(tN > -0.25 && tF > -0.25 && dU > -0.47 && dD > -0.47);
  }
  // How far open water runs every way round (x, z), up to `max`: the room a swimmer has there.
  roomAt(x, z, max = 0.9) {
    if (!this.wetAt(x, z)) return 0;
    for (let r = 0.06; r <= max + 1e-6; r += 0.06) for (let k = 0; k < 12; k++) {
      const a = (k + r * 5) * TAU / 12;
      if (!this.wetAt(x + Math.sin(a) * r, z + Math.cos(a) * r)) return r - 0.06;
    }
    return max;
  }
  // Can a swimmer `half` wide each side paddle straight from a to b in open water all the way?
  swimLine(ax, az, bx, bz, half = 0.1) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(d / 0.08)), px = (bz - az) / (d || 1), pz = -(bx - ax) / (d || 1);
    for (let i = 0; i <= n; i++) {
      const x = ax + ((bx - ax) * i) / n, z = az + ((bz - az) * i) / n;
      if (!this.wetAt(x, z) || !this.wetAt(x + px * half, z + pz * half) || !this.wetAt(x - px * half, z - pz * half)) return false;
    }
    return true;
  }
  // The way from (x, z) with the most open water ahead: where a heron looks out over the river.
  openWay(x, z, reach = 0.8) {
    let best = 0, bd = -1;
    for (let k = 0; k < 16; k++) {
      const a = (k * TAU) / 16;
      let d = 0;
      while (d < reach && this.wetAt(x + Math.sin(a) * (d + 0.05), z + Math.cos(a) * (d + 0.05))) d += 0.05;
      if (d > bd) { bd = d; best = a; }
    }
    return best;
  }

  // ---- flight -----------------------------------------------------------------------------------------
  // Whatever flies keeps clear of all that is solid: the ground and the trees on it, the cliffs of the
  // gorge, the cabin and the camps, and the board with its walls, its kerbs and everything on it. A way
  // up and out of sight from a point (or, run backwards, a way in to it) goes straight in plan, climbing
  // as it goes; of all the ways round, it takes the gentlest climb that clears everything it passes over.

  // The tops of the trees, bushes, cabin and camps, on a grid (made once per board).
  canopyAt(x, z) {
    const w = this.world, { X0, X1, Z0, Z1 } = w.extent, G = 0.25;
    if (!this.canopy) {
      const nx = Math.ceil((X1 - X0) / G) + 1, nz = Math.ceil((Z1 - Z0) / G) + 1, top = new Float32Array(nx * nz).fill(-99);
      const put = (cx, cz, r, t) => {
        for (let j = Math.max(0, Math.floor((cz - r - Z0) / G)); j <= Math.min(nz - 1, Math.ceil((cz + r - Z0) / G)); j++)
          for (let i = Math.max(0, Math.floor((cx - r - X0) / G)); i <= Math.min(nx - 1, Math.ceil((cx + r - X0) / G)); i++)
            if (Math.hypot(X0 + i * G - cx, Z0 + j * G - cz) <= r + G * 0.75) top[j * nx + i] = Math.max(top[j * nx + i], t);
      };
      const fl = w.flora || {};
      for (const [x, y, z, s] of fl.pines || []) put(x, z, 0.64 * s, y + 1.92 * s);
      for (const [x, y, z, s] of fl.rounds || []) put(x, z, 0.5 * s, y + 1.42 * s);
      for (const [x, y, z, s] of fl.bushes || []) put(x, z, 0.3 * s, y + 0.42 * s);
      for (const sp of Object.values(w.spots || {})) put(sp.x, sp.z, Math.min(sp.r || 1, 1.2), w.heightAt(sp.x, sp.z) + 1.7);   // cabin, camps
      this.canopy = { nx, nz, top, G };
    }
    const c = this.canopy, i = Math.round((x - X0) / c.G), j = Math.round((z - Z0) / c.G);
    return i < 0 || j < 0 || i >= c.nx || j >= c.nz ? -99 : c.top[j * c.nx + i];
  }

  // The lowest a flier with `clear` to spare may pass over (x, z). Over open water, the water itself.
  floorAt(x, z, clear) {
    const w = this.world, g = w.heightAt(x, z);
    let top = g > WATER_Y - 0.04 ? g + 0.1 : -99;
    const { tN, tF, dU, dD } = w.info(x, z);
    if (tN > -0.8 && tF > -0.8 && dU > -0.85 && dD > -0.85) top = Math.max(top, 1.3);   // the board and all on it
    top = Math.max(top, this.canopyAt(x, z));
    return top <= -99 ? WATER_Y - 0.15 : top + clear;   // (a wading bird stands a little way into it)
  }

  // Straight out along (dx, dz) from (x, y0, z), climbing `r` up for each one along: points every 0.15,
  // out to where it is out of sight. Null if it would come too close to anything on the way. From the
  // water it skims the surface a moment first, gathering speed; from a perch it is free of its own tree
  // for the first `skip`.
  climbOut(x, y0, z, dx, dz, r, clear, skip = 0) {
    const STEP = 0.15, water = Math.abs(y0 - WATER_Y) < 0.15, pts = [{ x, y: y0, z }];
    let y = y0;
    for (let k = 1, s = STEP; k < 300; k++, s += STEP) {
      const px = x + dx * s, pz = z + dz * s;
      const rate = y > 3.2 ? r * 0.3 : water && s < 0.5 ? r * (s / 0.5) ** 2 : r;
      y += STEP * rate;
      if (s > skip && y < this.floorAt(px, pz, clear)) return null;
      pts.push({ x: px, y, z: pz });
      if (k % 3 === 0 && s > 2 && this.hidden(px, y, pz, 0.25)) return pts;
    }
    return null;
  }

  // The best way up and out of sight from (x, y, z): { pts, len, yaw }, or null. `prefer` leans the
  // choice towards a heading (the way a bird already faces); `climbs` are the climbs it can manage,
  // gentlest first.
  flightOut(x, y, z, { clear = 0.3, climbs = [0.5, 0.75, 1.05, 1.5], prefer = null, skip = 0 } = {}) {
    const N = 24, a0 = Math.random() * TAU;
    for (const r of climbs) {
      let best = null;
      for (let t = 0; t < N; t++) {
        const a = a0 + (t / N) * TAU, pts = this.climbOut(x, y, z, Math.sin(a), Math.cos(a), r, clear, skip);
        if (!pts) continue;
        const score = pts.length * 0.15 + (prefer == null ? 0 : (1 - Math.cos(wrap(a - prefer))) * 2.5);
        if (!best || score < best.score) best = { pts, score, yaw: a };
      }
      if (best) return withLength(best);
    }
    return null;
  }

  // When no straight way clears everything: up off the water nearly straight (as a dabbling duck can),
  // to well above the gorge and its trees, and away down the river.
  springOut(x, z, yaw) {
    const pts = [], top = 4.4, hx = Math.sin(yaw) * 0.08, hz = Math.cos(yaw) * 0.08;
    for (let y = WATER_Y; y < top; y += 0.15) pts.push({ x: x + hx * (y - WATER_Y), y, z: z + hz * (y - WATER_Y) });
    let { x: px, z: pz } = pts[pts.length - 1];
    for (let k = 0; k < 300; k++) {
      px += DOWNSTREAM.x * 0.15; pz += DOWNSTREAM.z * 0.15;
      pts.push({ x: px, y: top + k * 0.02, z: pz });
      if (k % 3 === 0 && this.hidden(px, top, pz, 0.25)) break;
    }
    return withLength({ pts, yaw });
  }

  // Somewhere up in the sky beyond the edge of the screen, roughly ahead of a bird heading `yaw`.
  skyExit(x, y, z, yaw) {
    for (let t = 0; t < 24; t++) {
      const a = yaw + rand(-0.9, 0.9) * (t < 12 ? 1 : 3), d = 9 + t * 0.6;
      const p = { x: x + Math.sin(a) * d, y: y + 3 + t * 0.2, z: z + Math.cos(a) * d };
      if (this.hidden(p.x, p.y, p.z, 0.2)) return p;
    }
    return { x: x + Math.sin(yaw) * 30, y: y + 8, z: z + Math.cos(yaw) * 30 };
  }

  // A point up in the sky out of sight, from which a bird can fly in to (x, y, z).
  skyEntry(x, y, z) {
    for (let t = 0; t < 30; t++) {
      const a = rand(0, TAU), d = 8 + t * 0.5;
      const p = { x: x + Math.sin(a) * d, y: y + 3.2 + t * 0.15, z: z + Math.cos(a) * d };
      if (this.hidden(p.x, p.y, p.z, 0.2)) return p;
    }
    return null;
  }

  // ---- arrivals --------------------------------------------------------------------------------------

  daypart() {
    const L = (this.world.todTarget && this.world.todTarget.label) || 'Midday';
    return L === 'Night' ? 'night' : L === 'Morning' || L === 'Golden hour' || L === 'Dusk' ? 'low' : 'day';
  }

  // One of the larger visitors at a time: a deer, a heron or a fox, as suits the hour.
  spawnBig(kind = null) {
    if (this.list.some(a => (a.kind === 'deer' || a.kind === 'heron' || a.kind === 'fox') && !a.done)) return false;
    const part = this.daypart();
    const choice = kind ? { id: kind } : sightings.choose([
      { id: 'deer', w: part === 'low' ? 1.5 : part === 'day' ? 0.9 : 0.35 },
      { id: 'heron', w: part === 'day' ? 0.7 : part === 'low' ? 0.45 : 0, after: 1 },
      { id: 'fox', w: part === 'low' ? 0.9 : part === 'night' ? 0.7 : 0, after: 2 },
    ]);
    if (!choice) return false;
    if (choice.id === 'deer') return this.spawnDeer();
    if (choice.id === 'heron') return this.spawnHeron();
    return this.spawnFox();
  }

  // A spot in view with open ground, and a way to it from out of sight.
  landVisit(need, fit, top) {
    for (let t = 0; t < 6; t++) {
      const k = this.spotInView(1, need, fit, top);
      if (k < 0) return null;
      const c = this.centreOf(k);
      const back = this.routeOut(c.x, c.z, need, fit);
      if (!back) continue;
      const path = back.slice().reverse();
      const start = path.shift() || c;
      path.push(c);
      return { start, path, cell: k };
    }
    return null;
  }

  spawnDeer(look = null) {
    const stag = look ? look === 'stag' : sightings.chance('white-stag', 0.06, 20);
    look = stag ? 'stag' : 'doe';
    const top = stag ? 0.85 : 0.75;
    const v = this.landVisit(0.5, BIG, top);
    if (!v) return false;
    const deer = this.add(new Deer(this, look));
    deer.place(v.start.x, v.start.z, Math.atan2(v.path[0].x - v.start.x, v.path[0].z - v.start.z));
    deer.seenAs = stag ? ['deer', 'white-stag'] : 'deer';
    // on in, a long graze, perhaps on a little further, a long look round, and away
    const plan = [{ do: 'walk', path: v.path, speed: 0.3 }, { do: 'graze', time: rand(8, 16) }];
    const c = this.centreOf(v.cell);
    for (let t = 0; t < 12 && Math.random() < 0.6; t++) {
      const a = rand(0, TAU), d = rand(0.8, 2), p = { x: c.x + Math.sin(a) * d, z: c.z + Math.cos(a) * d };
      if (!this.walkable(p.x, p.z, 0.5, BIG) || !this.inView(p.x, this.ground(p.x, p.z), p.z, top, 30)) continue;
      if (!this.line(c.x, c.z, p.x, p.z, k => this.ok(k, 1, 0.4, BIG))) continue;
      plan.push({ do: 'walk', path: [p], speed: 0.24 }, { do: 'graze', time: rand(6, 12) });
      break;
    }
    plan.push({ do: 'look', time: stag ? rand(4, 7) : rand(1.5, 3) }, { do: 'leave' });
    deer.plan = plan;
    if (!stag && (look === 'fawn' || sightings.chance('fawn', 0.3, 2))) {
      const fawn = this.add(new Deer(this, 'fawn'));
      fawn.mother = deer;
      fawn.place(v.start.x - Math.sin(deer.yaw) * 0.5, v.start.z - Math.cos(deer.yaw) * 0.5, deer.yaw);
      fawn.seenAs = 'fawn';
    }
    return true;
  }

  spawnFox() {
    const v = this.landVisit(0.3, BIG, 0.35);
    if (!v) return false;
    const fox = this.add(new Fox(this));
    fox.place(v.start.x, v.start.z, Math.atan2(v.path[0].x - v.start.x, v.path[0].z - v.start.z));
    fox.seenAs = 'fox';
    const hunt = () => [{ do: 'listen', time: rand(2, 4.5) }, { do: 'crouch', time: rand(0.5, 1) }, { do: 'pounce' }, { do: 'dig', time: rand(1.2, 2.2) }];
    const plan = [{ do: 'trot', path: v.path }, ...hunt()];
    const c = this.centreOf(v.cell);
    for (let t = 0; t < 12 && Math.random() < 0.6; t++) {
      const a = rand(0, TAU), d = rand(0.6, 1.4), p = { x: c.x + Math.sin(a) * d, z: c.z + Math.cos(a) * d };
      if (!this.walkable(p.x, p.z, 0.3, BIG) || !this.inView(p.x, this.ground(p.x, p.z), p.z, 0.35, 30)) continue;
      if (!this.line(c.x, c.z, p.x, p.z, k => this.ok(k, 1, 0.25, BIG))) continue;
      plan.push({ do: 'trot', path: [p], speed: 0.45 }, ...hunt());
      break;
    }
    if (Math.random() < 0.4) plan.push({ do: 'sit', time: rand(2.5, 5) });
    plan.push({ do: 'leave' });
    fox.plan = plan;
    return true;
  }

  // Bushes in view with grass beside them: a rabbit comes out of one, and goes back into one.
  spawnRabbit(pair = null) {
    if (this.count('rabbit') >= 2) return false;
    const bushes = (this.world.flora && this.world.flora.bushes) || [];
    const order = bushes.map((b, i) => i).sort(() => Math.random() - 0.5);
    for (const i of order) {
      const [bx, by, bz, s] = bushes[i];
      if (!this.inView(bx, by, bz, 0.2, 20)) continue;
      const out = this.rabbitSpot(bx, bz, s);
      if (!out) continue;
      const make = (delay = 0) => {
        const first = delay ? this.rabbitSpot(bx, bz, s) || out : out;
        const r = this.add(new Rabbit(this));
        r.home = { x: bx, z: bz, s };
        r.place(bx, bz, Math.atan2(first.x - bx, first.z - bz));
        r.seenAs = 'rabbit';
        const plan = delay ? [{ do: 'freeze', time: delay }] : [];
        plan.push({ do: 'hop', path: [first] });
        const nibble = () => [{ do: 'nibble', time: rand(2, 5) }, ...(Math.random() < 0.6 ? [{ do: 'sit', time: rand(1.5, 3.2) }] : [])];
        plan.push(...nibble());
        let at = first;
        for (let t = 0; t < 3 && Math.random() < 0.7; t++) {
          const p = this.rabbitSpot(at.x, at.z, 0, 0.25, 0.7);
          if (!p) break;
          plan.push({ do: 'hop', path: [p] }, ...nibble());
          at = p;
        }
        plan.push({ do: 'hop', path: [{ x: bx, z: bz }] }, { do: 'fade' });
        r.plan = plan;
        return r;
      };
      make();
      if (pair ?? sightings.chance('rabbit-pair', 0.2, 1)) { const second = make(rand(0.8, 1.6)); second.seenAs = 'rabbit-pair'; }
      return true;
    }
    return false;
  }

  // Open grass `min`–`max` from (x, z) in view and in a clear straight hop, for a rabbit.
  rabbitSpot(x, z, s, min = 0.35, max = 0.95) {
    for (let t = 0; t < 30; t++) {
      const a = rand(0, TAU), d = rand(min, max) + 0.22 * s, p = { x: x + Math.sin(a) * d, z: z + Math.cos(a) * d };
      if (!this.walkable(p.x, p.z, 0.06, SMALL) || !this.inView(p.x, this.ground(p.x, p.z), p.z, 0.15, 20)) continue;
      const sx = x + Math.sin(a) * 0.26 * s, sz = z + Math.cos(a) * 0.26 * s;
      if (!this.line(sx, sz, p.x, p.z, k => this.ok(k, 1, 0.02, SMALL))) continue;
      return p;
    }
    return null;
  }

  // The nearest bush (or the one it came from) with a clear run to it; or a way off screen.
  coverRoute(x, z, home) {
    const bushes = (this.world.flora && this.world.flora.bushes) || [];
    let best = null, bd = 3;
    for (const [bx, , bz, s] of bushes) {
      const d = Math.hypot(bx - x, bz - z);
      if (d > bd) continue;
      const a = Math.atan2(x - bx, z - bz), ex = bx + Math.sin(a) * 0.26 * s, ez = bz + Math.cos(a) * 0.26 * s;
      if (!this.line(x, z, ex, ez, k => k >= 0 && this.hab.kind[k] === 1)) continue;
      best = { x: bx, z: bz }; bd = d;
    }
    if (best) return [best];
    const out = this.routeOut(x, z, 0.04, SMALL);
    return out;
  }

  spawnWaterfowl(brood = null) {
    if (this.has('duck')) return false;
    if ((brood ?? sightings.chance('ducklings', 0.22, 3)) && (this.spawnBrood() || this.broodFromReeds())) return true;
    return this.spawnDucks();
  }

  // A pair of ducks flies in, lands with a splash, and stays a while.
  spawnDucks() {
    const k = this.spotInView(2, 0.45, SMALL, 0.15);
    if (k < 0) return false;
    const c = this.centreOf(k);
    // in from out of sight by a way that clears the cliffs, the trees and the board, gliding down to land
    const way = this.flightOut(c.x, WATER_Y, c.z, { clear: 0.3 });
    if (!way) return false;
    const stay = rand(45, 90);
    const make = (look, w) => {
      const d = this.add(new Duck(this, look)), inb = reversed(w), p0 = inb.pts[0];
      d.stay = stay;
      d.place(p0.x, p0.z, inb.yaw);
      d.y = p0.y;
      d.plan = [{ do: 'fly', land: true, pts: inb.pts, len: inb.len, time: inb.len / 2.4 }];
      return d;
    };
    const hen = make('hen', way);
    hen.plan.push({ do: 'idle', time: rand(2, 4) }, { do: 'wander' });
    hen.seenAs = 'ducks';
    const p = this.waterNear(c.x, c.z, 0.2, 0.35);
    const drake = make('drake', (p && this.flightOut(p.x, WATER_Y, p.z, { clear: 0.3, prefer: way.yaw })) || way);
    drake.plan = [{ ...drake.plan[0], time: drake.plan[0].time * 1.08 }, { do: 'follow', mother: hen, lead: hen, gap: 0.22 }];
    drake.mate = hen; hen.mate = null;
    return true;
  }

  // A mother duck leading a line of ducklings along the river: in from out of sight and out of sight
  // again, by another way if the water in view has one, else after a turn about the pool, back the way
  // they came.
  spawnBrood() {
    const k = this.spotInView(2, 0.4, SMALL, 0.1);
    if (k < 0) return false;
    const c = this.centreOf(k);
    const pass = kk => this.ok(kk, 2, 0.3, SMALL);
    const out = kk => { const p = this.centreOf(kk); return this.hidden(p.x, WATER_Y, p.z, 0.1); };
    const a = this.route(c.x, c.z, pass, out, 6);
    if (!a) return false;
    const ea = a[a.length - 1];
    const b = this.route(c.x, c.z, pass, kk => { if (!out(kk)) return false; const p = this.centreOf(kk); return Math.hypot(p.x - ea.x, p.z - ea.z) >= 3; }, 30);
    const path = a.slice().reverse();
    const start = path.shift();
    path.push(c);
    if (b) path.push(...b);
    else {
      const turn = this.waterNear(c.x, c.z, 0.6, 1.3);
      if (turn) path.push(turn, c);
      path.push(...a);
    }
    const hen = this.add(new Duck(this, 'hen'));
    hen.brood = true;
    hen.place(start.x, start.z, Math.atan2(path[0].x - start.x, path[0].z - start.z));
    hen.plan = [{ do: 'swim', path, speed: 0.12 }, { do: 'fade' }];
    hen.seenAs = 'ducklings';
    this.ducklings(hen, start, 0.12);
    return true;
  }

  // Three to five ducklings in a line behind their mother, the first a little further back.
  ducklings(hen, at, spacing) {
    let lead = hen;
    const n = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const d = this.add(new Duck(this, 'hen'));
      d.kind = 'duckling';
      d.root.remove(d.tilt);
      d.tilt = d.pivot(d.root, [0, 0, 0]); d.mesh(this.geo.duckling, d.tilt, null, false);
      d.head = d.pivot(d.tilt, [0, 0, 0]); d.wings = [];
      d.place(at.x - Math.sin(hen.yaw) * spacing * (i + 1), at.z - Math.cos(hen.yaw) * spacing * (i + 1), hen.yaw);
      d.plan = [{ do: 'follow', mother: hen, lead, gap: i ? 0.075 : 0.13 }];
      d.minLen = 0.05;
      d.mate = hen;
      d.den = hen.den || null;
      hen.chicks.push(d);
      lead = d;
    }
  }

  // ---- the reeds -------------------------------------------------------------------------------------

  // The beds in view, with `test` if given, in no order.
  bedsWhere(test = () => true) {
    return this.beds.beds.filter(b => !b.gone && b.shoots.some(s => s.up > 0.6) && this.inView(b.x, WATER_Y, b.z, 0.3, 6) && test(b)).sort(() => Math.random() - 0.5);
  }
  // Water a frog could land in near (x, z).
  wetNear(x, z, min, max) {
    for (let i = 0; i < 14; i++) {
      const a = rand(0, TAU), d = rand(min, max), p = { x: x + Math.sin(a) * d, z: z + Math.cos(a) * d };
      if (this.wetAt(p.x, p.z) && this.roomAt(p.x, p.z, 0.12) >= 0.1 && this.world.clearOfBoard(p.x, WATER_Y, p.z, 0.16, 0.1, 0.6)) return p;
    }
    return null;
  }
  // Can something the size of a duck come out of this bed onto open water? The way out, or null.
  outOf(b, min = 0.7, max = 1.8) { return this.waterNear(b.x, b.z, min, max); }

  // A mother duck leads her ducklings out of the reeds for a paddle about the pool, and home again.
  broodFromReeds(bed = null) {
    if (this.has('duck')) return false;
    for (const R of bed ? [bed] : this.bedsWhere(b => b.shoots.length > 3).sort((a, b) => (b.home === 'ducks') - (a.home === 'ducks'))) {
      const out = this.outOf(R, 0.8, 2.0);
      if (!out) continue;
      const turn = this.waterNear(out.x, out.z, 0.4, 1.1) || out, back = this.swimLine(turn.x, turn.z, R.x, R.z, 0.08) ? [turn] : [turn, out];
      const hen = this.add(new Duck(this, 'hen'));
      hen.brood = true; hen.den = { x: R.x, z: R.z, r: 0.24 };
      hen.place(R.x, R.z, Math.atan2(out.x - R.x, out.z - R.z));
      hen.plan = [{ do: 'swim', path: [out], speed: 0.1 }, { do: 'idle', time: rand(3, 7) }, { do: 'swim', path: [...back, { x: R.x, z: R.z }], speed: 0.1 }, { do: 'hide' }];
      hen.seenAs = 'ducklings';
      this.ducklings(hen, R, 0);
      this.beds.nudge(R, R.x - (out.x - R.x) * 0.1, R.z - (out.z - R.z) * 0.1, 0.5);
      this.lastBrood = this.clock;
      return true;
    }
    return false;
  }

  // Put up out of the reeds, a duck goes straight off the water with a great fuss.
  duckUp(bed) {
    if (this.has('duck')) return false;
    const out = this.waterNear(bed.x, bed.z, 0.3, 0.6);
    if (!out) return false;
    const d = this.add(new Duck(this, Math.random() < 0.6 ? 'drake' : 'hen'));
    d.den = { x: bed.x, z: bed.z, r: 0.18 };
    d.place(bed.x, bed.z, Math.atan2(out.x - bed.x, out.z - bed.z));
    d.plan = [{ do: 'swim', path: [out], speed: 0.6 }, { do: 'takeoff' }];
    d.seenAs = 'ducks';
    this.beds.nudge(bed, bed.x, bed.z, 0.9);
    this.sound('quack', { tap: true, n: 4, pan: this.pan(bed.x, WATER_Y, bed.z) });
    this.later(0.35, () => this.sound('wings', { tap: true, big: true, pan: this.pan(out.x, WATER_Y, out.z) }));
    this.splash(out.x, out.z, 6, 0.7);
    return true;
  }

  // A dragonfly comes to hunt over one of the beds, by day.
  spawnDragonfly(bed = null, n = 1) {
    if (this.count('dragonfly') >= 2 || this.daypart() === 'night') return false;
    const R = bed || this.bedsWhere()[0];
    if (!R) return false;
    for (let i = 0; i < n; i++) this.add(new Dragonfly(this, R));
    return true;
  }

  // A frog springs out of a bed at (x, z): onto a lily pad if there is one free within a leap, or into the water.
  frog(bed, from = null) {
    if (this.count('frog') > 3) return false;
    const s = from || pick(this.beds.standing(bed)) || bed;
    const pad = Math.random() < 0.55 && bed.pads.find(p => p.up > 0.9 && p.r > 0.08 && !p.taken && Math.hypot(p.x - s.x, p.z - s.z) < 0.75);
    const to = pad || this.wetNear(s.x, s.z, 0.32, 0.55);
    if (!to) return false;
    this.add(new Frog(this, { x: s.x, z: s.z }, { x: to.x, z: to.z }, pad || null));
    sightings.saw('frog');
    return true;
  }
  // Now and then one climbs out onto a pad to sit.
  frogOut() {
    const pads = this.bedsWhere().flatMap(b => b.pads).filter(p => p.up > 0.9 && p.r > 0.08 && !p.taken && !p.flower);
    if (!pads.length || this.count('frog') > 1) return false;
    this.add(Frog.out(this, pick(pads)));
    return true;
  }

  // A water vole crosses from this bed to another within easy reach, or out round the shallows and back.
  voleOut(bed = null) {
    if (this.has('vole') || this.has('otter')) return false;
    for (const b of bed ? [bed] : this.bedsWhere()) {
      const other = this.bedsWhere(o => o !== b && Math.hypot(o.x - b.x, o.z - b.z) < 4.5 && this.swimLine(b.x, b.z, o.x, o.z, 0.04))[0];
      let path = other && [{ x: other.x, z: other.z }];
      if (!path) { const out = this.outOf(b, 0.6, 1.5); if (out) { const on = this.waterNear(out.x, out.z, 0.3, 0.9); path = on && this.swimLine(on.x, on.z, b.x, b.z, 0.04) ? [out, on, { x: b.x, z: b.z }] : [out, { x: b.x, z: b.z }]; } }
      if (!path) continue;
      this.add(new Vole(this, b, path));
      this.beds.nudge(b, b.x, b.z, 0.35);
      return true;
    }
    return false;
  }

  otterOut(bed) {
    if (this.has('otter') || this.has('duck') || !this.outOf(bed)) return false;
    this.beds.nudge(bed, bed.x, bed.z, 1);
    this.add(new Otter(this, bed));
    return true;
  }

  // One frog calls, and from bed to bed the others answer. `from` is where it starts.
  chorus(from = null) {
    const all = this.bedsWhere(), first = from || all[0];
    if (!first) return false;
    const rest = all.filter(b => b !== first).sort((a, b) => Math.hypot(a.x - first.x, a.z - first.z) - Math.hypot(b.x - first.x, b.z - first.z));
    let t = from ? rand(0.4, 0.8) : 0;
    const call = (b, tap) => { const s = pick(this.beds.standing(b)) || b; this.sound('frog', { tap, pan: this.pan(s.x, WATER_Y, s.z) }); this.pebbles.ring(s.x, WATER_Y, s.z, 0.34, { strength: 0.4 }); };
    this.later(t, () => call(first, !!from));
    rest.slice(0, from ? 3 : 2).forEach(b => { t += rand(0.45, 1.1); this.later(t, () => call(b, !!from)); });
    if (from && rest.length) this.later(t + rand(0.6, 1), () => call(first, true));
    return true;
  }
  // After dark, fireflies rise out of the reeds.
  firefliesFrom(bed) {
    const n = 7 + Math.floor(Math.random() * 4);
    this.sound('glow', { n: 6, pan: this.pan(bed.x, WATER_Y, bed.z) });
    for (let i = 0; i < n; i++) {
      const s = pick(this.beds.standing(bed)) || bed;
      this.stage.fx.emit(s.x + rand(-0.06, 0.06), WATER_Y + rand(0.12, 0.45), s.z + rand(-0.06, 0.06), {
        vx: rand(-0.1, 0.1), vy: rand(0.05, 0.15), vz: rand(-0.1, 0.1), color: pick([0xe8ff7a, 0xd4f55a, 0xfff2a0]), size: 1, life: rand(3, 5.5), drag: 0.2, gravity: -0.008, flicker: 0.6 });
    }
    return true;
  }

  // What might be in the reeds just now, and how likely; each bed is home to something in particular.
  inReeds(bed) {
    const part = this.daypart(), day = part !== 'night', at = k => (bed.home === k ? 3 : 1);
    const big = bed.shoots.length > 3, list = [];
    const put = (id, w, go) => list.push({ id, w: w * (bed.last === id ? 0.15 : 1) * (this.lastOut === id ? 0.5 : 1), go });
    if (day) {
      put('frog', 1.3 * at('frogs'), () => { if (!this.frog(bed)) return false; if (big && bed.home === 'frogs') for (let i = 1; i < 3; i++) this.later(i * rand(0.16, 0.34), () => this.frog(bed)); return true; });
      if (big && this.clock - (this.lastBrood ?? -1e9) > 120) put('brood', 0.6 * at('ducks'), () => this.broodFromReeds(bed));
      if (big && this.clock - (this.lastDuck ?? -1e9) > 45) put('duck', 0.5 * at('ducks'), () => this.duckUp(bed) && ((this.lastDuck = this.clock), true));
      put('vole', 0.8 * at('vole'), () => this.voleOut(bed));
      put('warbler', 0.7 * at('warbler'), () => { const s = pick(this.beds.standing(bed)) || bed; this.flushBird({ x: s.x, y: WATER_Y + 0.4, z: s.z }, Math.random() < 0.3 ? 2 : 1); return true; });
      put('dragonflies', 0.6 * at('dragonflies'), () => this.spawnDragonfly(bed, 2) && (this.sound('whirr', { tap: true, pan: this.pan(bed.x, WATER_Y, bed.z) }), true));
    } else {
      put('chorus', 1.4 * at('frogs'), () => this.chorus(bed));
      put('fireflies', 1.4 * at('dragonflies'), () => this.firefliesFrom(bed));
      put('vole', 0.7 * at('vole'), () => this.voleOut(bed));
      put('frog', 0.5, () => this.frog(bed));
    }
    put('fish', 0.5, () => { const p = this.wetNear(bed.x, bed.z, 0.4, 0.7); if (p) this.add(new Fish(this, p)); return !!p; });
    if (big) put('otter', 0.22 * sightings.boost('otter', 4), () => this.otterOut(bed));
    return list;
  }

  // A hand through the reeds: they part and sound (they are pipes, after all), a little cattail fluff drifts
  // off, and whatever is in there comes out.
  touchReeds(p, bed = null) {
    const R = bed || this.beds.near(p.x, p.z, 0.6);
    if (!R) return;
    // each clump has its own note, the tallest the lowest: the one touched, then those beside it
    const near = this.beds.standing(R).map(s => ({ s, d: Math.hypot(s.x - p.x, s.z - p.z) })).sort((a, b) => a.d - b.d).slice(0, 3).map(o => o.s);
    const at = near[0] || R;
    this.sound('pipes', { tap: true, notes: near.length ? near.map(s => s.note) : [2], pan: this.pan(at.x, WATER_Y, at.z) });
    this.beds.nudge(R, p.x, p.z);
    for (let k = 0; k < 4; k++) this.stage.fx.emit(at.x + rand(-0.1, 0.1), WATER_Y + rand(0.3, 0.45), at.z + rand(-0.1, 0.1), {
      vx: rand(-0.12, 0.12), vy: rand(0.03, 0.1), vz: rand(-0.12, 0.12), color: 0xf2ede0, size: 1, life: rand(2.5, 4), alpha: 0.85, drag: 0.5, gravity: 0.015,
    });
    if (this.stage.reduced) return;
    for (const pad of R.pads) if (pad.taken && Math.hypot(pad.x - p.x, pad.z - p.z) < 0.6) pad.taken.sits = rand(0.1, 0.4);
    // stirred again at once, there is nothing left in there to come out
    if (this.clock - (R.stirred ?? -9) < 2.2) return;
    R.stirred = this.clock;
    if (Math.random() < 0.1) return;                    // and sometimes it is only the reeds
    const list = this.inReeds(R);
    this.later(rand(0.15, 0.5), () => {
      for (let tries = 0; tries < 4 && list.length; tries++) {
        let r = Math.random() * list.reduce((n, o) => n + o.w, 0), i = 0;
        while (i < list.length - 1 && (r -= list[i].w) > 0) i++;
        const [o] = list.splice(i, 1);
        if (o.w > 0 && o.go()) { R.last = this.lastOut = o.id; return; }
      }
    });
  }

  // Fish: one jumps somewhere in view; or, rarely, a run of them leaps at the upper falls.
  fishEvent(run = null) {
    if ((run ?? sightings.chance('salmon-run', 0.06, 6)) && this.salmonRun()) return true;
    const k = this.spotInView(2, 0.3, SMALL, 0.2);
    if (k < 0) return false;
    this.add(new Fish(this, this.centreOf(k)));
    return true;
  }

  salmonRun() {
    const f = this.world.fallPoints && this.world.fallPoints.upper;
    if (!f) return false;
    const pool = { x: f.x + DOWNSTREAM.x * 0.95, z: f.z + DOWNSTREAM.z * 0.95 };
    if (!this.inView(pool.x, WATER_Y, pool.z, 1, 30)) return false;
    const n = 5 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {
      const t = i * rand(1.6, 3.2) + rand(0, 0.8);
      this.later(t, () => {
        const across = rand(-0.55, 0.55);
        const at = { x: pool.x + DOWNSTREAM.x * rand(0, 0.4) + 0.5 * across, z: pool.z + DOWNSTREAM.z * rand(0, 0.4) - (Math.sqrt(3) / 2) * across };
        this.add(new Fish(this, at, { dir: Math.atan2(-DOWNSTREAM.x, -DOWNSTREAM.z) + rand(-0.25, 0.25), up: rand(2.8, 3.5), along: rand(0.55, 0.8), salmon: true }));
      });
    }
    sightings.saw('salmon-run');
    return true;
  }

  // Do `fn` after `t` seconds (an invisible creature that only waits).
  later(t, fn) { this.add({ kind: 'timer', t, update(dt) { this.t -= dt; if (this.t <= 0) { this.done = true; fn(); } }, dispose() {}, done: false }); }

  // A heron flies in to wade near the bank.
  spawnHeron() {
    const k = this.spotInView(2, 0.25, BIG, 0.55, 500, kk => this.hab.room[kk] <= 0.75);
    if (k < 0) return false;
    const c = this.centreOf(k);
    const way = this.flightOut(c.x, WATER_Y - 0.1, c.z, { clear: 0.5, climbs: [0.4, 0.6, 0.85, 1.2] });
    if (!way) return false;
    const inb = reversed(way), p0 = inb.pts[0];
    const h = this.add(new Heron(this));
    h.stay = rand(45, 85);
    h.place(p0.x, p0.z, inb.yaw);
    h.y = p0.y;
    h.seenAs = 'heron';
    h.plan = [{ do: 'fly', land: true, pts: inb.pts, len: inb.len, time: inb.len / 1.6 }, { do: 'stand', time: rand(3, 6) }, { do: 'hunt' }];
    return true;
  }

  // ---- touches ----------------------------------------------------------------------------------------

  // A tap at a screen point: the creature under it (if any) reacts. True if one did.
  pokeAt(px, py) {
    let best = null, bd = 1e9;
    const s = this.stage.view.s;
    for (const a of this.list) {
      if (!a.root || a.done || a.kind === 'fish') continue;
      const c = a.centre(), q = this.screen(c.x, c.y, c.z);
      const r = Math.max(16, (a.size * (a.root.scale.x || 1) * 0.7) / s);
      const d = Math.hypot(q.x - px, q.y - py);
      if (d < r && d < bd) { bd = d; best = a; }
    }
    if (!best) return false;
    if (this.stage.reduced) return true;
    if (!(best.start > 0)) {
      const c = best.centre(), k = best.root.scale.y || 1, h = best.head && best.head.isObject3D ? best.head.getWorldPosition(new THREE.Vector3()) : { x: c.x, y: best.y + best.height * k, z: c.z };
      best.start = 1; best.plain = null;
      this.surprise({ x: h.x, y: h.y + 0.03 * k, z: h.z }, Math.min(0.16, best.size * 0.5), best.bits ? best.bits() : best.swims ? [0xf4fbfc, 0xcfe8ee] : null);
    }
    best.poke();
    return true;
  }

  // A pebble goes skipping off across the water from where it was touched (pebble.js).
  touchWater(p) {
    this.pebbles.throw({ x: p.x, y: p.y > 1 ? UPPER_WATER_Y : WATER_Y, z: p.z });
    if (p.y < 1) this.stoneNear(p.x, p.z);
  }

  // Is there open water at (x, z)? For a stone thrown over the pool below, or along the river above the falls.
  openWater(y) {
    this.habitat();
    const w = this.world, h = this.hab;
    if (y > 1) return (x, z) => { const g = w.heightAt(x, z); return g < UPPER_WATER_Y - 0.06 && g > 0.6; };
    return (x, z) => { const k = this.cellAt(x, z); return k >= 0 && h.kind[k] === 2 && !this.beds.near(x, z, 0.12); };
  }

  // A pebble has come down at (x, z): a duck it nearly hit has something to say, the reeds nod, and where
  // it goes under a fish may come up to see what it was.
  stoneNear(x, z, last = false) {
    if (this.stage.reduced) return;
    for (const a of this.list) if (a.kind === 'duck' && !a.mate && !a.brood && a.poke && Math.hypot(a.x - x, a.z - z) < 0.6 && !(a.start > 0)) { a.start = 1; a.plain = null; a.poke(); break; }
    const R = this.beds.near(x, z, 0.5);
    if (R) this.beds.nudge(R, x, z, 0.35);
    if (last && Math.random() < 0.3 && this.swimmable(x, z, 0.2)) this.later(rand(0.5, 1.3), () => this.add(new Fish(this, { x, z })));
  }

  // A hand put into the falls: the water is thrown off it in drops, and the falls are strung. Seven
  // strings run up the scale, and as each one sounds its colour of the bow is drawn across the mist, red
  // first and lowest. Touched again while the bow hangs there, they are strummed, and its bands tremble.
  touchFalls(p) {
    const w = this.world, fx = this.stage.fx, cam = this.cameraDir(), pan = this.pan(p.x, p.y, p.z), night = this.daypart() === 'night';
    const f = w.fallPoints && w.fallPoints.upper, upper = f && Math.hypot(p.x - f.x, p.z - f.z) < 3.5;
    this.sound('spill', { tap: true, pan });
    // off the hand, out to either side and down
    const cx = cam.z, cz = -cam.x;
    for (let i = 0; i < 30; i++) {
      const a = rand(-1.25, 1.25), v = rand(0.5, 1.5);
      fx.emit(p.x + cam.x * 0.1 + cx * Math.sin(a) * 0.05, p.y + 0.03, p.z + cam.z * 0.1 + cz * Math.sin(a) * 0.05, {
        vx: cx * Math.sin(a) * v + cam.x * rand(0.15, 0.6), vy: Math.cos(a) * v * 0.9, vz: cz * Math.sin(a) * v + cam.z * rand(0.15, 0.6), color: Math.random() < 0.55 ? 0xffffff : 0xd4eef4,
        size: Math.random() < 0.25 ? 2 : 1, life: rand(0.7, 1.3), gravity: 3.2, alpha: 0.95, shrink: 0.4 });
    }
    if (!this.stage.reduced) w.mist = Math.max(w.mist || 0, 0.4);
    const again = this.bow.showing && upper, up = again ? (this.strums = (this.strums || 0) + 1) % 2 === 0 : true;
    const shown = upper && !this.stage.reduced && this.rainbow(p);
    const n = shown ? 7 : 5, gap = again ? 0.055 : this.bow.gap;
    if (again) this.bow.strum(up);
    for (let i = 0; i < n; i++) this.sound('harp', { k: (up ? i : n - 1 - i) + (again ? 1 : 0) - (night ? 3 : 0), night, soft: !shown, delay: 0.04 + i * gap, force: true, pan });
    if (this.stage.reduced) return;
    if (upper && Math.random() < 0.4) this.later(0.9, () => this.add(new Fish(this, { x: f.x + DOWNSTREAM.x * 0.95, z: f.z + DOWNSTREAM.z * 0.95 }, { dir: Math.atan2(-DOWNSTREAM.x, -DOWNSTREAM.z), up: 3, along: 0.6, salmon: true })));
  }

  // A rainbow in the spray at the foot of the upper falls (bow.js), a little in front of it (below where
  // they were tapped, if they were), as big as will stay clear of the board on screen. By night only now
  // and then, as a pale moonbow.
  rainbow(near = null) {
    const f = this.world.fallPoints && this.world.fallPoints.upper;
    if (!f) return false;
    const cam = this.cameraDir(), yaw = this.cameraYaw(), c = near && Math.hypot(near.x - f.x, near.z - f.z) < 3 ? near : f;
    const foot = { x: c.x + DOWNSTREAM.x * 0.5 + cam.x * 0.7, y: WATER_Y + 0.02, z: c.z + DOWNSTREAM.z * 0.5 + cam.z * 0.7 };
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);    // across the screen; the bow stands upright, stretched
    for (const R of [1.6, 1.3, 1.05, 0.85]) {
      let clear = true;
      for (let a = 0; a <= Math.PI + 1e-6 && clear; a += Math.PI / 10) {
        const k = Math.cos(a) * R * 1.4, h = Math.sin(a) * R * 1.4 / BOW_SQUASH;
        clear = this.world.clearOfBoardFrom(yaw, foot.x + rx * k, foot.y + h, foot.z + rz * k, 0, 0.05, 0.4);
      }
      if (!clear) continue;
      if (!this.bow.show(foot, R, !!near)) return false;
      sightings.saw(this.bow.night ? 'moonbow' : 'rainbow');
      return true;
    }
    return false;
  }

  // A tree shakes: needles or leaves fall, and sometimes a bird bursts out of it (at night, an owl).
  touchTree(list, mesh, i) {
    const t = list[i];
    if (!t || this.shakes.some(s => s.mesh === mesh && s.i === i)) return;
    const [x, y, z, s] = t;
    if (!this.stage.reduced) this.shakes.push({ mesh, i, base: t, t: 0, dir: rand(0, TAU) });
    const pine = list === this.world.flora.pines, pan = this.pan(x, y, z);
    this.sound('rustle', { tap: true, kind: pine ? 'pine' : 'leaf', pan });
    if (this.stage.reduced) return;                     // it is heard, and nothing stirs
    // a cone comes down out of a pine: a knock on the ground, and a hop
    if (pine && Math.random() < 0.6) {
      const a = this.cameraYaw() + rand(-0.9, 0.9), cx = x + Math.sin(a) * 0.42 * s, cz = z + Math.cos(a) * 0.42 * s, gy = this.ground(cx, cz), top = y + 0.75 * s, T = Math.sqrt((2 * (top - gy)) / 4);
      const cone = { color: 0x7a5432, size: 2, gravity: 4 };
      this.stage.fx.emit(cx, top, cz, { ...cone, life: T });
      this.later(T, () => { this.stage.fx.emit(cx, gy + 0.03, cz, { ...cone, vx: Math.sin(a) * 0.4, vy: 0.85, vz: Math.cos(a) * 0.4, life: 0.42 }); this.sound('cone', { tap: true, pan }); });
    }
    const crown = y + (pine ? 1.1 : 0.9) * s;
    for (let k = 0; k < 10; k++) this.stage.fx.emit(x + rand(-0.4, 0.4) * s, crown + rand(-0.3, 0.4) * s, z + rand(-0.4, 0.4) * s, {
      vx: rand(-0.2, 0.2), vy: rand(-0.1, 0.2), vz: rand(-0.2, 0.2), color: pine ? pick([0x2f5a2e, 0x3d6b35, 0x6b4a2a]) : pick([0x5c8f3a, 0x77a347, 0xb89a3e]),
      size: 1, life: rand(1.6, 2.6), gravity: 0.35, drag: 0.8, alpha: 1,
    });
    const night = this.daypart() === 'night';
    if (night ? Math.random() < 0.3 : Math.random() < 0.45) {
      const kind = night ? 'owl' : 'bird';
      const n = kind === 'owl' ? 1 : 1 + Math.floor(Math.random() * 3);
      for (let k = 0; k < n; k++) this.later(k * rand(0.1, 0.25) + 0.15, () => {
        const from = { x: x + rand(-0.2, 0.2), y: crown, z: z + rand(-0.2, 0.2) };
        const to = this.skyExit(from.x, from.y, from.z, rand(0, TAU));
        this.add(new Flyer(this, kind, from, to, this.flightOut(from.x, from.y, from.z, { clear: 0.2, climbs: [0.3, 0.6, 1.0], skip: 1.0 })));
        if (kind === 'owl') sightings.saw('owl-flushed');
      });
      if (!night) this.sound('alarm', { tap: true, delay: 0.12, pan });
    }
  }

  // A bird or two (an owl, after dark) startled off a perch at `from`, `delay` seconds from now, and away
  // out of sight.
  flushBird(from, n = 1, delay = 0) {
    const night = this.daypart() === 'night', kind = night ? 'owl' : 'bird';
    for (let k = 0; k < (night ? 1 : n); k++) this.later(delay + k * rand(0.08, 0.22), () => {
      const p = { x: from.x + rand(-0.15, 0.15), y: from.y, z: from.z + rand(-0.1, 0.1) };
      this.add(new Flyer(this, kind, p, this.skyExit(p.x, p.y, p.z, rand(0, TAU)), this.flightOut(p.x, p.y, p.z, { clear: 0.2, climbs: [0.3, 0.6, 1.0], skip: 0.9 })));
      if (kind === 'owl') sightings.saw('owl-flushed');
    });
    if (!night) this.later(delay, () => this.sound('alarm', { tap: true, pan: this.pan(from.x, from.y, from.z) }));
  }

  // A bush rustles, and sometimes a rabbit bolts out of it.
  touchBush(i) {
    const bushes = this.world.flora.bushes, b = bushes[i];
    if (!b) return;
    if (!this.stage.reduced && !this.shakes.some(s => s.mesh === this.world.bushes && s.i === i)) this.shakes.push({ mesh: this.world.bushes, i, base: b, t: 0, dir: rand(0, TAU), small: true });
    this.sound('rustle', { tap: true, kind: 'bush', pan: this.pan(b[0], b[1], b[2]) });
    if (this.stage.reduced) return;
    for (let k = 0; k < 5; k++) this.stage.fx.emit(b[0] + rand(-0.15, 0.15), b[1] + 0.2 * b[3], b[2] + rand(-0.15, 0.15), {
      vx: rand(-0.3, 0.3), vy: rand(0.2, 0.6), vz: rand(-0.3, 0.3), color: pick([0x5c8f3a, 0x77a347]), size: 1, life: 1.2, gravity: 1, drag: 0.6,
    });
    if (Math.random() < 0.35 && this.count('rabbit') < 2) {
      const out = this.rabbitSpot(b[0], b[2], b[3], 0.6, 1.2);
      if (!out) return;
      const r = this.add(new Rabbit(this));
      r.home = { x: b[0], z: b[2], s: b[3] };
      r.place(b[0], b[2], Math.atan2(out.x - b[0], out.z - b[2]));
      r.startled = true;
      const away = this.routeOut(out.x, out.z, 0.04, SMALL);
      r.plan = [{ do: 'hop', fast: true, path: [out] }, { do: 'freeze', time: 0.5 }, ...(away ? [{ do: 'hop', fast: true, path: away }] : [{ do: 'hop', fast: true, path: [{ x: b[0], z: b[2] }] }]), { do: 'fade' }];
    }
  }

  updateShakes(dt) {
    for (const s of [...this.shakes]) {
      s.t += dt;
      const k = Math.max(0, 1 - s.t / (s.small ? 0.8 : 1.4));
      const a = Math.sin(s.t * (s.small ? 30 : 17)) * (s.small ? 0.12 : 0.06) * k;
      this.setTree(s, Math.cos(s.dir) * a, Math.sin(s.dir) * a);
      if (k <= 0) this.shakes.splice(this.shakes.indexOf(s), 1);
    }
  }

  setTree(s, ax, az) {
    const [x, y, z, sc, turn] = s.base;
    _o.position.set(x, y, z); _o.rotation.set(ax, turn, az); _o.scale.setScalar(sc); _o.updateMatrix();
    s.mesh.setMatrixAt(s.i, _o.matrix);
    s.mesh.instanceMatrix.needsUpdate = true;
  }

  // ---- small effects ----------------------------------------------------------------------------------

  splash(x, z, n = 6, power = 1) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), r = rand(0.2, 0.6) * power;
      this.stage.fx.emit(x, WATER_Y + 0.02, z, { vx: Math.sin(a) * r, vy: rand(0.6, 1.3) * power, vz: Math.cos(a) * r, color: Math.random() < 0.6 ? 0xf4fbfc : 0xcfe8ee, size: 1, life: rand(0.4, 0.7), gravity: 4, alpha: 0.95 });
    }
  }

  ripple(x, z, size = 1) {
    this.pebbles.ring(x, WATER_Y, z, 0.62 * size, { strength: 0.6 });
    if (size > 0.7) this.pebbles.ring(x, WATER_Y, z, 0.38 * size, { delay: 0.18, strength: 0.45 });
  }

  // Two flecks either side of a swimmer's tail, parting as they fade: a small V spreading behind it. One
  // pair at a time, so it reads as a ripple and never as a dotted trail.
  wake(x, z, yaw, size = 1) {
    const sx = Math.cos(yaw), sz = -Math.sin(yaw), back = 0.03 * size;
    for (const side of [-1, 1]) {
      this.stage.fx.emit(x + sx * side * 0.025 * size, WATER_Y + 0.008, z + sz * side * 0.025 * size, {
        vx: (sx * side * 0.17 - Math.sin(yaw) * back) * size, vz: (sz * side * 0.17 - Math.cos(yaw) * back) * size,
        color: 0xe2f0f2, size: 1, life: 0.55, alpha: 0.35, drag: 0.6,
      });
    }
  }

  // A little puff of grass where the fox came down.
  puff(x, z) {
    const y = this.ground(x, z);
    for (let i = 0; i < 6; i++) { const a = rand(0, TAU); this.stage.fx.emit(x, y + 0.03, z, { vx: Math.sin(a) * 0.4, vy: rand(0.4, 0.9), vz: Math.cos(a) * 0.4, color: pick([0x6fae49, 0x5c9c41, 0x8a7a4a]), size: 1, life: 0.6, gravity: 3 }); }
  }

  // ---- for tests ---------------------------------------------------------------------------------------

  state() {
    return this.list.filter(a => a.kind !== 'timer').map(a => {
      const c = a.centre ? a.centre() : null, q = c ? this.screen(c.x, c.y, c.z) : null;
      return { kind: a.kind, look: a.look, step: a.step && a.step.do, x: +a.x.toFixed(2), y: +a.y.toFixed(2), z: +a.z.toFixed(2), sx: q && Math.round(q.x), sy: q && Math.round(q.y) };
    });
  }
}

const _o = new THREE.Object3D();

// Distance from each cell of kind `type` to the nearest cell of another kind (or the grid's edge).
function edgeDistance(kind, nx, nz, type, out) {
  const N = nx * nz, d = new Float32Array(N), D1 = CELL, D2 = CELL * Math.SQRT2;
  for (let k = 0; k < N; k++) d[k] = kind[k] === type ? 1e6 : 0;
  const at = (i, j) => (i < 0 || j < 0 || i >= nx || j >= nz ? 0 : d[j * nx + i]);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i;
    if (d[k] === 0) continue;
    d[k] = Math.min(d[k], at(i - 1, j) + D1, at(i, j - 1) + D1, at(i - 1, j - 1) + D2, at(i + 1, j - 1) + D2);
  }
  for (let j = nz - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) {
    const k = j * nx + i;
    if (d[k] === 0) continue;
    d[k] = Math.min(d[k], at(i + 1, j) + D1, at(i, j + 1) + D1, at(i + 1, j + 1) + D2, at(i - 1, j + 1) + D2);
  }
  for (let k = 0; k < N; k++) if (kind[k] === type) out[k] = d[k];
}
