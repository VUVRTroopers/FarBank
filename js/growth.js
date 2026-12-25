// What grows on a piece that has stood a while, and where.
//
// Nothing here is a sticker. The whole gorge has one map of how damp the ground is: wetter towards the
// falls, in drifts a few cells across, wetter or drier with the game's weather. Over every surface lies
// one fine, cloudy field of good and poor spots. Moss takes hold where a good spot is damp enough, and as
// a piece ages it needs less of both, so each patch starts as a speck in some crevice and creeps outward.
// Because the field belongs to the gorge and not to the piece, a patch runs on from one piece to its
// neighbour, a lush corner of the board thins out towards a bare one, and no two pieces are alike.
//
// Damp pieces run to moss, ferns, toadstools and creepers; dry ones to crusts of lichen, which spread in
// slow rounds from a few chance spores, and to straw-coloured grass in the cracks at their feet.
//
// Everything is worked out from the game's seed and the piece's place, so both players in an online game
// see the same growth, and it comes back the same after a reload. This file only decides; wildlife.js draws.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const SQ3 = Math.sqrt(3), SIXTH = Math.PI / 3;
const WOOD = 1;

// ---- dice ------------------------------------------------------------------------------------------

export const seeded = seed => { let s = (Math.imul(seed, 2654435761) >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };

function hash(x, y, z, seed) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1103515245); h ^= h >>> 16;
  h = Math.imul(h, 2246822519);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

// Smooth noise through random values at whole-number points: 0..1, 0.5 on average.
function noise(x, y, z, seed) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  let u = x - i, v = y - j, w = z - k;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const at = (a, b, c) => hash(i + a, j + b, k + c, seed);
  return lerp(
    lerp(lerp(at(0, 0, 0), at(1, 0, 0), u), lerp(at(0, 1, 0), at(1, 1, 0), u), v),
    lerp(lerp(at(0, 0, 1), at(1, 0, 1), u), lerp(at(0, 1, 1), at(1, 1, 1), u), v), w);
}

// ---- the gorge's damp ------------------------------------------------------------------------------

export class Damp {
  // falls: where the spray comes from; size: how far the board reaches; weather: -1 dry .. 1 wet
  constructor({ seed = 1, falls = null, size = 9, weather = 0, n = 9 }) {
    this.seed = seed | 0; this.falls = falls; this.size = size; this.weather = weather;
    this.pace = 7 + n * 0.9;                 // moves for growth to get well under way: longer on a big board
  }

  // How damp the ground is at (x, z): 0 bone dry .. 1 dripping.
  at(x, z) {
    const drift = 0.66 * noise(x / 2.7, 0.5, z / 2.7, this.seed + 11) + 0.34 * noise(x / 1.15, 7.5, z / 1.15, this.seed + 12);
    const near = this.falls ? Math.exp(-Math.hypot(x - this.falls.x, z - this.falls.z) / (0.55 * this.size)) : 0.3;
    return clamp(0.47 + (drift - 0.5) * 2.5 + (near - 0.25) * 0.6 + this.weather * 0.16, 0, 1);
  }

  // How good a foothold a spot is: drifts of good ground a hand's breadth across, ragged at the edges.
  spot(x, y, z) {
    return 0.6 * noise(x / 0.19, y / 0.17, z / 0.19, this.seed + 21) + 0.27 * noise(x / 0.08, y / 0.08, z / 0.08, this.seed + 22)
      + 0.13 * hash(Math.round(x * 90), Math.round(y * 90), Math.round(z * 90), this.seed);
  }

  // How far on growth is after a piece has stood `age` moves: 0 .. 1.
  ripe(age) { return age <= START ? 0 : 1 - Math.exp(-(age - START) / this.pace); }
  // ... and the age at which it has come so far (Infinity if it never does).
  ageAt(ripe) { return ripe <= 0 ? START : ripe >= 0.985 ? Infinity : START - this.pace * Math.log(1 - ripe); }
}

export const START = 3;                      // moves before anything at all takes hold
export const MOST = 92;                      // the most that ever grows on one piece (drawn parts)

// ---- colours ---------------------------------------------------------------------------------------
// Plain greens, greys and browns: nothing may read as the Woodsman's red or the Mason's blue.

const mix = (a, b, t) => {
  const f = s => Math.round(lerp((a >> s) & 255, (b >> s) & 255, clamp(t, 0, 1)));
  return (f(16) << 16) | (f(8) << 8) | f(0);
};
const MOSS_OLD = 0x3f5a28, MOSS_MID = 0x5c7c36, MOSS_TIP = 0x88a748, MOSS_GOLD = 0x9c9a42;
const STAIN = { 1: 0x6d4428, 2: 0x707662 };                      // the damp round a patch, on timber and on stone
// sage, yellow-green and ash; duller on the red boards, where anything pale would glare
const LICHEN = { 1: [[0x7f8a5e, 0x9aa57a], [0x8f8a42, 0xaaa458], [0x857f6c, 0xa29b86]], 2: [[0x8f9a76, 0xaeb892], [0x8f9456, 0xaab072], [0x8f928a, 0xb2b5aa]] };
const FERN = [0x5e8a34, 0x6f9a3e, 0x7fae4c];
const GRASS = [0x4f7a34, 0x6b933e, 0x86aa4a], STRAW = [0xa08a4e, 0xb9a25e, 0x8f7c48];
const STEM = 0x4d3a22;
const FUNGUS = [0xc9a46a, 0xd8b98a, 0xb98f58], FOXFIRE = [0xd5e2c0, 0xc4d4aa];
const LEEK = [0x86a86a, 0x96b67a, 0x6f8f56], SPROUT = [0x3f6b33, 0x4a7a3a, 0x55873f];
export const FLOWER = { stem: 0x5e8a34, white: 0xf6f2e8, eye: 0xf2c94c, yellow: 0xf0d24a, seed: 0xf4f1ea };
// toadstools are pale on the Woodsman's red boards and brown against the Mason's grey stone
const CAP = { 1: 0xffffff, 2: 0xc4946a };

// ---- a piece's surfaces ----------------------------------------------------------------------------
// A surface is a flat face with its own (u, v): `at(u, v, out)` is the point that far along, up and off
// it; `rot(turn)` lays a box flat on it (its width along u, height along v, thickness off the face), and
// `put(u, v, w, h, d, col)` makes one. `n` is its outward direction seen from above (null: it faces the sky).

function towerFaces(S) {
  const K = S.K, C30 = Math.cos(Math.PI / 6);
  const apo = y => C30 * (0.36 - (y / (0.2 * K)) * 0.02) * K;                 // the base's half-width at height y
  const batter = Math.atan2(0.02 * C30, 0.2), midApo = C30 * 0.3 * K;
  const eave = S.roofR * C30, slope = Math.atan2(S.roofH, eave);
  const wall = (k, a, tilt, half, y0, y1, reach) => ({
    k, n: [Math.sin(a), Math.cos(a)], half, y0, y1,
    at: (u, y, out = 0) => { const r = reach(y) + out; return [Math.sin(a) * r + Math.cos(a) * u, y, Math.cos(a) * r - Math.sin(a) * u]; },
    rot: (turn = 0) => [-tilt, a, turn],
  });
  const base = [], mid = [], roof = [];
  for (let k = 0; k < 6; k++) {
    const a = k * SIXTH;
    base.push(wall(k, a, batter, 0.172 * K, 0, S.ledge, apo));
    mid.push(wall(k, a + Math.PI / 6, 0, 0.14 * K, S.ledge, 0.37 * K, () => midApo));
    roof.push({
      k, n: null, a, eave, slope,
      // v runs down the slope: 0 at the finial, 1 at the eaves
      at: (u, v, out = 0) => { const r = v * eave; return [Math.sin(a) * r + Math.cos(a) * u, S.roofBase + (1 - v) * S.roofH + out, Math.cos(a) * r - Math.sin(a) * u]; },
      half: v => v * eave * Math.tan(Math.PI / 6),
      rot: () => [slope, a, 0],
    });
  }
  return { base, mid, roof, apo };
}

// ---- the plan --------------------------------------------------------------------------------------

// Everything the piece of player `p` at (x, z) will ever grow, as a list of parts in the order they come:
//   { kind: 'box' | 'mush' | 'snail', at, size, rot, col, g, tier, ... }  — `g`: how ripe the growth has to be
//   (see Damp.ripe) before the part shows; at, size and rot are in the piece's own frame.
// `blocked` marks the sides something is built against (bit k: the side facing k·60° round from +z);
// `view` is the direction towards the camera, so nothing is spent on faces it can't see.
export function plan({ p, i, x, z, S, damp, view, blocked = 0, avoid = [], vars = [] }) {
  const wet = damp.at(x, z), dry = 1 - wet;
  // Each thing that grows here has dice of its own, so when a wall goes up beside the piece and one of them
  // is gone, the rest stay just where they were.
  let rnd = null;
  const die = k => { rnd = seeded(i * 7919 + p * 101 + damp.seed * 31 + k * 977 + 5); rnd(); rnd(); };
  die(0);
  const R = (a, b) => a + rnd() * (b - a), P = list => list[Math.floor(rnd() * list.length)];
  const facing = n => !n || n[0] * view.x + n[1] * view.z > -0.12;
  const spray = damp.falls ? norm(damp.falls.x - x, damp.falls.z - z) : [0, 0];
  const out = [];
  const box = (at, size, rot, col, g, more) => { out.push({ kind: 'box', at, size, rot, col, g, ...more }); };
  const has = id => vars.includes(id);
  const tooClose = (px, pz, r = 0) => avoid.some(([ax, az, ar]) => Math.hypot(px - ax, pz - az) < ar + r);

  // How ripe growth must be before moss takes a spot (over 1: never), given how kind the surface is there.
  const need = (at, kind, n = null) => {
    const v = damp.spot(x + at[0], at[1], z + at[2]) + kind + (n ? 0.04 * (n[0] * spray[0] + n[1] * spray[1]) : 0);
    return (0.87 - v) / (0.1 + 0.33 * wet);
  };
  // One tuft of moss: older and darker in the middle of a patch, where it is also deepest; paler and
  // thinner at the edges, with here and there a golden one. Just outside the edge the damp only stains.
  const tuft = (at, rotOf, g, j, { w = 0.034, stain = true, flat = false } = {}) => {
    const h1 = hash(Math.round((x + at[0]) * 500), Math.round(at[1] * 500), Math.round((z + at[2]) * 500), damp.seed + 3), h2 = (h1 * 7.31) % 1, h3 = (h1 * 31.7) % 1;
    if (g >= 1) {
      if (stain && g < 1.16 && h2 < 0.6) box(at, sized(flat, w * lerp(0.8, 1.2, h1), w * lerp(0.6, 1, h3), 0.003), rotOf(h1 * 3), STAIN[p], Math.max(0.12, g - 0.2), { thin: true });
      return;
    }
    const deep = clamp(1 - g, 0, 1);
    let col = deep > 0.45 ? mix(MOSS_MID, MOSS_OLD, (deep - 0.45) * 2.4 + h2 * 0.25) : mix(MOSS_TIP, MOSS_MID, deep * 2.2 + (h2 - 0.5) * 0.5);
    if (h3 > 0.93) col = mix(col, MOSS_GOLD, 0.6);
    const d = 0.004 + 0.016 * deep * deep + 0.003 * h3;
    box(at, sized(flat, w * lerp(0.75, 1.3, h1), w * lerp(0.65, 1.1, h2), d), rotOf((h1 - 0.5) * 1.6), col, g, { heart: deep > 0.3 });
  };
  const sized = (flat, w, h, d) => (flat ? [w, d, h] : [w, h, d]);   // on a face that looks up, thickness is y

  // A crust of lichen: from one spore, a round that widens with the years, lobed and paler at the rim.
  const crust = (surf, u0, v0, radius, start, along, tone) => {
    const step = 0.021, turn = rnd() * 6.28, lobes = 3 + Math.floor(rnd() * 4), wob = R(0.12, 0.34);
    for (let a = -radius; a <= radius; a += step) for (let b = -radius; b <= radius; b += step) {
      const u = a + R(-0.006, 0.006), v = b + R(-0.006, 0.006), d = Math.hypot(u, v), ang = Math.atan2(v, u);
      const edge = radius * (1 - wob + wob * Math.sin(ang * lobes + turn));
      if (d > edge) continue;
      const k = d / radius;
      const [at, rot, flat] = surf(u0 + u, v0 + v * along);
      if (!at) continue;
      box(at, sized(flat, step * R(1, 1.35), step * R(1, 1.35), 0.004), rot, mix(tone[0], tone[1], k * 0.9 + R(-0.2, 0.2)), start + (1 - start) * k * 0.8, { thin: true });
    }
  };

  // Blades of grass in the crack where the piece meets the tile: green where it is damp, straw where dry.
  const grass = (px, pz, a, count, tall) => {
    const pal = rnd() < wet * 1.3 ? GRASS : STRAW, g0 = R(0.05, 0.5);
    for (let k = 0; k < count; k++) {
      const h = tall * R(0.5, 1), lean = R(0.1, 0.6), yaw = a + R(-1.1, 1.1);
      const bx = px + Math.cos(a) * R(-0.028, 0.028), bz = pz - Math.sin(a) * R(-0.028, 0.028);
      box([bx + Math.sin(yaw) * Math.sin(lean) * h / 2, Math.cos(lean) * h / 2, bz + Math.cos(yaw) * Math.sin(lean) * h / 2], [0.007, h, 0.005], [lean, yaw, 0], P(pal), clamp(g0 + k * 0.05, 0, 0.9), { grows: 'up' });
    }
  };
  // A fern: blades of different lengths fanning up and out from one crown.
  const fern = (px, y, pz, a, h, g0) => {
    const blades = 3 + Math.floor(rnd() * 3);
    for (let k = 0; k < blades; k++) {
      const yaw = a + lerp(-1.25, 1.25, blades > 1 ? k / (blades - 1) : 0.5) + R(-0.2, 0.2), lean = R(0.45, 0.95), len = h * R(0.6, 1.1);
      const mx = Math.sin(yaw) * Math.sin(lean) * len / 2, mz = Math.cos(yaw) * Math.sin(lean) * len / 2;
      box([px + mx, y + Math.cos(lean) * len / 2, pz + mz], [0.019, len, 0.006], [lean, yaw, 0], P(FERN), clamp(g0 + k * 0.04, 0, 0.95), { grows: 'up', heart: true });
    }
  };
  // A troop of toadstools, from a single button to half a dozen of all sizes.
  const toadstools = (spotAt, count, g0) => {
    for (let k = 0; k < count; k++) {
      const at = spotAt(k ? R(-0.05, 0.05) : 0, k ? R(-0.035, 0.035) : 0);
      if (!at) continue;
      const s = R(0.34, 0.92) * (k ? 0.85 : 1);
      out.push({ kind: 'mush', at, size: [s * R(0.85, 1.15), s * R(0.8, 1.3), s], rot: [R(-0.14, 0.14), R(0, 3), R(-0.14, 0.14)], col: mix(CAP[p], 0x8a6a44, R(0, p === WOOD ? 0.18 : 0.4)), g: clamp(g0 + k * R(0.02, 0.07), 0, 0.95) });
    }
  };
  const daisy = (px, y, pz, h, g) => {
    box([px, y + h / 2, pz], [0.005, h, 0.005], [0, 0, 0], FLOWER.stem, g, { grows: 'up' });
    box([px, y + h, pz], [0.02, 0.005, 0.02], [0, R(0, 1.5), 0], FLOWER.white, g + 0.02);
    box([px, y + h + 0.003, pz], [0.009, 0.005, 0.009], [0, 0, 0], FLOWER.eye, g + 0.02);
  };
  const sapling = (px, y, pz, g) => {
    box([px, y + 0.03, pz], [0.01, 0.06, 0.01], [0, 0, 0], 0x6b4a2e, g, { grows: 'up' });
    [[0.046, 0.05], [0.067, 0.036], [0.086, 0.02]].forEach(([h, w], k) => box([px, y + h, pz], [w, 0.021, w], [0, R(0, 1.6), 0], SPROUT[k], g + 0.04 * (k + 1)));
  };
  const rare = k => 0.35 + 0.11 * k;             // when the k-th kind of rarer thing comes in

  if (p !== WOOD) tower(); else deck();

  // Nothing is drawn on a side the camera can't see. The first to come are the first kept.
  const seen = out.filter(o => facing(o.n));
  seen.sort((a, b) => a.g - b.g);
  // never more than a piece can carry: thin the stains first, then the youngest
  let keep = seen;
  if (keep.length > MOST) keep = keep.filter((o, k) => !(o.thin && k % 2));
  if (keep.length > MOST) keep = keep.slice(0, MOST);
  // how close you have to come to see it: 0 the heart of a patch, from anywhere; 1 its edges, and what
  // stands up out of it; 2 the finest things
  for (const o of keep) { o.g = clamp(o.g, 0.02, 0.97); o.tier = o.thin || o.kind === 'snail' ? 2 : o.heart ? 0 : 1; }
  return { items: keep, wet };

  // ---- on a tower ----------------------------------------------------------------------------------
  function tower() {
    const F = towerFaces(S), G = 0.027;
    const open = k => !(blocked >> k & 1);
    const each = (list, y0, y1, kindAt) => {
      for (const f of list) {
        if (!facing(f.n)) continue;
        for (let y = y0 + G * 0.4; y < y1; y += G) for (let u = -f.half + G * 0.5; u < f.half; u += G) {
          const j1 = hash(Math.round(u * 400), Math.round(y * 400), f.k, i) - 0.5, j2 = hash(Math.round(y * 400), f.k, Math.round(u * 400), i) - 0.5;
          const uu = clamp(u + j1 * G * 0.8, -f.half, f.half), yy = clamp(y + j2 * G * 0.8, y0 + 0.004, y1);
          const kind = kindAt(f, uu, yy);
          if (kind < -0.5) continue;
          const at = f.at(uu, yy, 0.003);
          const before = out.length;
          tuft(at, turn => f.rot(turn), need(at, kind, f.n), 0);
          for (let q = before; q < out.length; q++) out[q].n = f.n;
        }
      }
    };
    // the base: thickest at its foot, where the damp stays; nothing where a wall leaves it
    each(F.base, 0, S.ledge, (f, u, y) => (open(f.k) ? 0.16 * clamp(1 - y / 0.12, 0, 1) - 0.05 + 0.05 * clamp((y - S.ledge + 0.03) / 0.03, 0, 1) : -1));
    // the middle tier, drier, a little in the angle above the ledge
    each(F.mid, S.ledge, 0.36 * S.K, (f, u, y) => (open(f.k) || open((f.k + 1) % 6) ? 0.1 * clamp(1 - (y - S.ledge) / 0.05, 0, 1) - 0.09 : -1));
    // the roof: along the eaves and in the lee of a ridge, and never up by the finial
    for (const f of F.roof) for (let v = 0.3; v < 0.99; v += 0.085) {
      const half = f.half(v);
      for (let u = -half + 0.014; u < half; u += 0.03) {
        const j = hash(Math.round(u * 500), Math.round(v * 100), f.k, i) - 0.5, uu = clamp(u + j * 0.02, -half, half), vv = clamp(v + ((j * 7.7) % 1) * 0.05, 0.28, 0.985);
        const at = f.at(uu, vv, 0.003);
        tuft(at, () => f.rot(), need(at, -0.1 + 0.09 * clamp((vv - 0.72) / 0.25, 0, 1) + 0.05 * clamp(1 - (half - Math.abs(uu)) / 0.03, 0, 1)), 0, { w: 0.032, stain: false, flat: true });
      }
    }
    // the crack round its foot
    for (const f of F.base) if (open(f.k) && facing(f.n)) for (let u = -f.half; u < f.half; u += 0.03) {
      const at = f.at(u, 0.005, 0.012 + 0.012 * hash(Math.round(u * 300), f.k, i, 5));
      at[1] = 0.006;
      const before = out.length;
      tuft(at, t => [0, t * 1.5, 0], need(at, 0.1, f.n), 0, { stain: false, flat: true });
      for (let q = before; q < out.length; q++) out[q].n = f.n;
    }

    const faces = F.base.filter(f => facing(f.n)), tones = LICHEN[p];
    // lichen: on dry towers, a few rounds of all sizes on the roof and the upper stones
    const spores = Math.floor(R(0, 1) + dry * 3.4 + (has('lichen') ? 2 : 0));
    for (let s = 0; s < spores; s++) {
      die(10 + s);
      const tone = P(tones), rad = R(0.02, 0.056) * (has('lichen') ? 1.25 : 1), start = R(0.04, 0.75), where = rnd();
      if (where < 0.5) {
        const f = P(F.roof), v0 = R(0.45, 0.88), u0 = R(-0.8, 0.8) * f.half(v0);
        crust((u, v) => (v > 0.26 && v < 0.97 && Math.abs(u) < f.half(v) ? [f.at(u, v, 0.0035), f.rot(), true] : [null]), u0, v0, rad, start, 1 / f.eave, tone);
      } else {
        const f = where < 0.75 ? P(F.mid) : P(F.base), ok = open(f.k) && (where >= 0.75 || open((f.k + 1) % 6));
        const y0 = R(f.y0 + 0.05, f.y1 - 0.01), u0 = R(-0.8, 0.8) * f.half, before = out.length;
        if (ok) crust((u, y) => (y > f.y0 + 0.004 && y < f.y1 && Math.abs(u) < f.half ? [f.at(u, y, 0.003), f.rot(0), false] : [null]), u0, y0, rad, start, 1, tone);
        for (let q = before; q < out.length; q++) out[q].n = f.n;
      }
    }
    // what belongs to one side goes with it when a wall is built there
    const own = (f, make) => { const before = out.length; make(); for (let q = before; q < out.length; q++) out[q].n = f.n; if (!open(f.k)) out.length = before; };
    die(1);
    // grass at its feet
    for (let c = Math.floor(R(0.2, 3.4)); c > 0; c--) { const f = P(faces), [gx, , gz] = f.at(R(-0.9, 0.9) * f.half, 0.005, 0.014); own(f, () => grass(gx, gz, Math.atan2(f.n[0], f.n[1]), 2 + Math.floor(rnd() * 5), R(0.035, 0.085))); }
    // a creeper, rooted at the foot of a face, on perhaps a third of the damp towers
    die(2);
    if (rnd() < clamp(wet * 1.15 - 0.3, 0, 0.6)) creeper(F, P(faces));
    // ferns on the ledge or at the foot
    const ledgeAt = (f, u) => f.at(u, S.ledge, -0.02);
    die(3);
    for (let c = Math.floor(R(0, 1) + wet * 1.9 - 0.5); c > 0; c--) {
      const f = P(faces), a = Math.atan2(f.n[0], f.n[1]), low = rnd() < 0.45, q = low ? f.at(R(-0.7, 0.7) * f.half, 0.004, 0.016) : ledgeAt(f, R(-0.8, 0.8) * f.half);
      own(f, () => fern(q[0], q[1], q[2], a, R(0.035, 0.075), R(0.25, 0.75)));
    }
    die(4);
    if (rnd() < wet * 0.75) { const f = P(faces), u0 = R(-0.7, 0.7) * f.half, low = rnd() < 0.4; own(f, () => toadstools((du) => (low ? f.at(u0 + du, 0, 0.022) : ledgeAt(f, clamp(u0 + du, -f.half, f.half))), 1 + Math.floor(rnd() * rnd() * 6), R(0.35, 0.8))); }

    // the rarer things
    die(5);
    if (has('stonecrop')) {
      const f = P(faces), a = Math.atan2(f.n[0], f.n[1]), u0 = R(-0.6, 0.6) * f.half;
      own(f, () => { for (let k = 0; k < 9; k++) { const q = ledgeAt(f, u0 + R(-0.034, 0.034)), y = q[1] + R(0.004, 0.012), fl = k > 3; box([q[0], y + (fl ? 0.008 : 0), q[2]], fl ? [0.012, 0.005, 0.012] : [R(0.02, 0.04), 0.01, R(0.016, 0.026)], [0, a + R(-0.6, 0.6), 0], fl ? FLOWER.yellow : mix(0x6f8f3a, 0x86a64c, rnd()), rare(1) + k * 0.02); } });
    }
    if (has('snail')) { const f = P(faces); own(f, () => out.push({ kind: 'snail', on: 'wall', a: Math.atan2(f.n[0], f.n[1]), along: R(-0.09, 0.09), y0: 0.03, y1: 0.18, g: rare(2) })); }
    if (has('houseleek')) {
      const f = P(F.roof), v = 0.78, u = R(-0.5, 0.5) * f.half(v), [cx, cy, cz] = f.at(u, v, 0.008), n = 5 + Math.floor(rnd() * 3), s = R(0.85, 1.25);
      for (let j = 0; j < n; j++) { const b = (j / n) * 6.283; box([cx + Math.sin(b) * 0.012 * s, cy, cz + Math.cos(b) * 0.012 * s], [0.012 * s, 0.009, 0.027 * s], [f.slope * 0.8, b, 0], LEEK[j % 2], rare(3)); }
      box([cx, cy + 0.006, cz], [0.016 * s, 0.012, 0.016 * s], [f.slope * 0.8, f.a, 0], LEEK[2], rare(3) + 0.03);
    }
    if (has('sapling')) { const f = P(faces), q = ledgeAt(f, R(-0.6, 0.6) * f.half); own(f, () => sapling(q[0], q[1], q[2], rare(4))); }
  }

  // A creeper finds its own way up: it climbs, wanders, now and then forks, goes round a corner, steps in
  // over the ledge, and gives up at the roof or where a wall is in its way. Leaves come behind the tip,
  // big ones first; the youngest are small and pale.
  function creeper(F, from) {
    const w = 2 * from.half, step = 0.021;
    const place = (s, y) => {
      // s runs round the tower's foot, one face after another
      const k = ((Math.floor(s / w) % 6) + 6) % 6, u = s - Math.floor(s / w) * w - w / 2;
      if (blocked >> k & 1) return null;
      if (y <= S.ledge) { const f = F.base[k]; return { f, at: o => f.at(u, y, o) }; }
      const th = k * SIXTH + Math.atan2(u, F.apo(S.ledge)), kk = ((Math.round((th - Math.PI / 6) / SIXTH) % 6) + 6) % 6, f = F.mid[kk];
      const um = Math.tan(th - (kk * SIXTH + Math.PI / 6)) * (Math.cos(Math.PI / 6) * 0.3 * S.K);
      return Math.abs(um) > f.half * 1.05 || !Number.isFinite(um) ? null : { f, at: o => f.at(um, y, o) };
    };
    const shoots = [{ s: from.k * w + w / 2 + R(-0.7, 0.7) * from.half, y: 0.004, dir: R(-0.5, 0.5), left: 13 + Math.floor(rnd() * 15), g: R(0.12, 0.4), size: R(0.024, 0.034), side: 1 }];
    let forks = 0, made = 0;
    while (shoots.length && made < 58) {
      const v = shoots.shift(), all = v.left;
      while (v.left-- > 0 && made < 58) {
        v.dir = clamp(v.dir * 0.86 + R(-0.42, 0.42), -1.35, 1.35);
        const s = v.s + Math.sin(v.dir) * step, y = v.y + Math.cos(v.dir) * step;
        if (y > 0.365 * S.K) break;
        const q = place((v.s + s) / 2, (v.y + y) / 2);
        if (!q) break;
        box(q.at(0.002), [0.0065, step * 1.25, 0.005], q.f.rot(-v.dir), STEM, v.g, { n: q.f.n, thin: true });
        made++;
        if (rnd() < 0.82) {
          const young = 1 - v.left / all, sz = v.size * lerp(1.1, 0.55, young) * R(0.8, 1.15), lf = place(s + v.side * 0.013 * Math.cos(v.dir), y - v.side * 0.013 * Math.sin(v.dir));
          if (lf) { box(lf.at(0.0055 + 0.003 * rnd()), [sz, sz * R(0.75, 1), 0.006], lf.f.rot(v.side * R(0.3, 0.9) - v.dir * 0.5), mix(mix(0x3f6330, 0x5c863a, rnd()), 0x8fb152, young * young), v.g + 0.05, { n: lf.f.n, heart: young < 0.6 }); made++; }
          v.side = -v.side;
        }
        if (forks < 3 && v.left > 5 && rnd() < 0.11) { forks++; shoots.push({ s, y, dir: v.dir + (rnd() < 0.5 ? -1 : 1) * R(0.6, 1.1), left: Math.floor(v.left * R(0.4, 0.8)), g: v.g + 0.06, size: v.size * 0.85, side: -v.side }); }
        v.s = s; v.y = y; v.g += R(0.016, 0.034);
      }
    }
  }

  // ---- on a deck -----------------------------------------------------------------------------------
  function deck() {
    const G = 0.028, A = S.deckA, PLANK = 0.125, top = S.deckTop;
    const along = [0.5, SQ3 / 2], across = [SQ3 / 2, -0.5];       // how the boards lie (timber.js)
    const inside = (px, pz) => { let m = 0; for (let k = 0; k < 6; k++) { const a = k * SIXTH; m = Math.max(m, Math.abs(px * Math.sin(a) + pz * Math.cos(a))); } return A - m; };   // in from the nearest side
    // the boards: moss starts in the seams between them and round the edge, and keeps off the middle,
    // where feet go; a patch runs along the grain
    for (let a = -0.42; a <= 0.42; a += G) for (let b = -0.42; b <= 0.42; b += G * 1.15) {
      const j1 = hash(Math.round(a * 400), Math.round(b * 400), i, 1) - 0.5, j2 = hash(Math.round(b * 400), i, Math.round(a * 400), 2) - 0.5;
      const aa = a + j1 * G * 0.9, bb = b + j2 * G * 0.9, px = across[0] * aa + along[0] * bb, pz = across[1] * aa + along[1] * bb;
      const e = inside(px, pz);
      if (e < 0.012 || tooClose(px, pz)) continue;
      const seam = Math.abs(aa - Math.round(aa / PLANK) * PLANK), mid = Math.hypot(px, pz);
      const kind = -0.1 + 0.11 * clamp(1 - seam / 0.026, 0, 1) + 0.09 * clamp(1 - e / 0.09, 0, 1) - 0.14 * clamp(1 - mid / 0.2, 0, 1);
      // good ground lies in streaks down the boards
      const g = need([across[0] * aa + along[0] * bb * 0.62, top, across[1] * aa + along[1] * bb * 0.62], kind);
      tuft([px, top + 0.003, pz], t => [0, -SIXTH + t * 0.35, 0], g, 0, { w: seam < 0.02 ? 0.04 : 0.032, flat: true });
    }
    // the beam round the boards, the side of the deck itself
    const sideBlocked = k => blocked >> k & 1;
    for (let k = 0; k < 6; k++) {
      const a = k * SIXTH, n = [Math.sin(a), Math.cos(a)];
      if (sideBlocked(k) || !facing(n)) continue;
      const half = A / SQ3;
      for (let u = -half; u <= half; u += G) for (const y of [S.frame.bot + 0.018, S.frame.bot + 0.045, S.frame.top - 0.012]) {
        const j = hash(Math.round(u * 400), k, Math.round(y * 400), i) - 0.5, uu = clamp(u + j * G, -half, half), r = S.frame.out + 0.003;
        const at = [n[0] * r + n[1] * uu, y, n[1] * r - n[0] * uu], before = out.length;
        tuft(at, t => [0, a, t], need(at, -0.07 + 0.05 * clamp((y - S.frame.bot) / 0.09, 0, 1), n), 0, { w: 0.028 });
        for (let q = before; q < out.length; q++) out[q].n = n;
      }
    }
    // the stilts, from the foot up, and the ground about them
    const stilts = [];
    for (let k = 0; k < 6; k++) {
      const a = k * SIXTH, ox = Math.cos(a), oz = Math.sin(a), W = S.stilt.w / 2;
      const either = [Math.atan2(Math.cos(a + Math.PI / 6), Math.sin(a + Math.PI / 6)), Math.atan2(Math.cos(a - Math.PI / 6), Math.sin(a - Math.PI / 6))].map(t => ((Math.round(t / SIXTH) % 6) + 6) % 6);
      const under = either.every(sideBlocked);                    // floored over: out of sight
      stilts.push({ k, a, ox, oz, under });
      if (under) continue;
      for (const [nx, nz, rx] of [[ox, oz, 1], [-oz, ox, 0], [oz, -ox, 0]]) {
        const n = [nx, nz];
        if (!facing(n)) continue;
        const yaw = Math.atan2(nx, nz);
        for (let y = 0.012; y < S.frame.bot - 0.02; y += 0.025) for (const u of [-0.013, 0.013]) {
          const j = hash(k, Math.round(y * 400), Math.round(u * 900) + rx, i) - 0.5;
          const cx = ox * S.stilt.r + nx * (W + 0.003) + nz * (u + j * 0.01), cz = oz * S.stilt.r + nz * (W + 0.003) - nx * (u + j * 0.01), at = [cx, y + j * 0.012, cz], before = out.length;
          tuft(at, t => [0, yaw, t * 0.5], need(at, 0.17 * clamp(1 - y / 0.13, 0, 1) - 0.07, n), 0, { w: 0.03, stain: false });
          for (let q = before; q < out.length; q++) out[q].n = n;
        }
      }
      for (let q = 0; q < 5; q++) {
        const t = q / 5 * 6.283 + k, r = 0.045 + 0.016 * hash(q, k, i, 9), at = [ox * S.stilt.r + Math.cos(t) * r, 0.006, oz * S.stilt.r + Math.sin(t) * r];
        tuft(at, tt => [0, tt * 2, 0], need(at, 0.08), 0, { w: 0.03, stain: false, flat: true });
      }
    }
    // lichen on dry boards: a few pale rounds
    const rotTop = [0, -SIXTH, 0];
    for (let s = Math.floor(R(0, 1) + dry * 2.2); s > 0; s--) {
      die(10 + s);
      const t = R(0, 6.283), r = R(0.13, 0.33), u0 = Math.cos(t) * r, v0 = Math.sin(t) * r;
      crust((u, v) => (inside(u, v) > 0.012 && !tooClose(u, v) ? [[u, top + 0.003, v], rotTop, true] : [null]), u0, v0, R(0.02, 0.05), R(0.04, 0.75), 1, P(LICHEN[p]));
    }
    // somewhere near the edge of the boards, clear of the lantern
    const rim = (r0 = 0.24, r1 = 0.33) => { for (let t = 0; t < 14; t++) { const a = R(0, 6.283), r = R(r0, r1), px = Math.cos(a) * r, pz = Math.sin(a) * r; if (inside(px, pz) > 0.03 && !tooClose(px, pz, 0.03)) return [px, pz, Math.atan2(px, pz)]; } return null; };
    const front = stilts.filter(q => q.ox * view.x + q.oz * view.z > -0.2);
    const by = (q, make) => { const before = out.length; make(q); if (q.under) out.length = before; };
    // grass at the feet of the stilts, and now and then a blade or two up between the boards
    die(1);
    for (let c = Math.floor(R(0.2, 3.2)); c > 0; c--) { const q = P(front), t = R(-1, 1); by(q, () => grass(q.ox * (S.stilt.r + 0.04) - q.oz * t * 0.05, q.oz * (S.stilt.r + 0.04) + q.ox * t * 0.05, Math.atan2(q.ox, q.oz), 2 + Math.floor(rnd() * 4), R(0.03, 0.08))); }
    die(2);
    if (rnd() < 0.3 * wet + 0.08) {
      const k = P([-2, -1, 1, 2]) * PLANK, b0 = R(-0.18, 0.18), g0 = R(0.3, 0.7);
      for (let q = 1 + Math.floor(rnd() * 3); q > 0; q--) { const b = b0 + R(-0.03, 0.03), px = across[0] * k + along[0] * b, pz = across[1] * k + along[1] * b, h = R(0.02, 0.05), lean = R(0, 0.5), yaw = R(0, 6.28); if (inside(px, pz) > 0.02 && !tooClose(px, pz)) box([px + Math.sin(yaw) * Math.sin(lean) * h / 2, top + Math.cos(lean) * h / 2, pz + Math.cos(yaw) * Math.sin(lean) * h / 2], [0.007, h, 0.005], [lean, yaw, 0], P(GRASS), g0, { grows: 'up' }); }
    }
    // toadstools on the damp boards, ferns in a corner of them or under the edge
    die(3);
    if (rnd() < wet * 0.95) { const q = rim(0.2, 0.32); if (q) toadstools((du, dv) => { const px = q[0] + du, pz = q[1] + dv; return inside(px, pz) > 0.015 && !tooClose(px, pz) ? [px, top, pz] : null; }, 1 + Math.floor(rnd() * rnd() * 7), R(0.25, 0.75)); }
    die(4);
    if (rnd() < wet * 0.7) {
      if (rnd() < 0.5) { const q = rim(0.29, 0.35); if (q) fern(q[0], top, q[1], q[2], R(0.032, 0.06), R(0.3, 0.75)); }
      else { const q = P(front); by(q, () => fern(q.ox * (S.stilt.r + 0.035), 0.004, q.oz * (S.stilt.r + 0.035), Math.atan2(q.ox, q.oz), R(0.045, 0.085), R(0.25, 0.7))); }
    }
    // brackets of fungus on a stilt, one above another (or pale foxfire, which glows after dark)
    const fox = has('foxfire');
    die(5);
    if (rnd() < 0.18 + 0.35 * wet || fox) {
      const q = P(front), a = Math.atan2(q.ox, q.oz) + R(-0.5, 0.5); let y = R(0.06, 0.14);
      for (let c = 1 + Math.floor(rnd() * 4); c > 0 && y < S.frame.bot - 0.02; c--) { const w = R(0.026, 0.056); if (!q.under) box([q.ox * (S.stilt.r + 0.036), y, q.oz * (S.stilt.r + 0.036)], [w, R(0.009, 0.014), w * 0.6], [0, a + R(-0.3, 0.3), 0], P(fox ? FOXFIRE : FUNGUS), fox ? rare(3) : R(0.3, 0.8), { glow: fox }); y += R(0.032, 0.07); }
    }
    // bindweed twining up a stilt and over the edge of the boards, in white flower
    die(6);
    if (rnd() < clamp(wet * 0.75 - 0.22, 0, 0.35)) by(P(front), q => {
      const turn = rnd() < 0.5 ? 1 : -1, end = R(0.45, 1.25) * S.frame.bot; let t = R(0, 6.28), y = 0.008, g = R(0.1, 0.35);
      const cx = q.ox * S.stilt.r, cz = q.oz * S.stilt.r, W = S.stilt.w / 2;
      const round = th => { const c = Math.cos(th), s = Math.sin(th), m = (W + 0.004) / Math.max(Math.abs(c), Math.abs(s)); const lx = c * m, lz = s * m; return [cx + q.ox * lx - q.oz * lz, cz + q.oz * lx + q.ox * lz]; };
      for (let k = 0; k < 34 && y < Math.min(end, S.frame.bot); k++) {
        const [px, pz] = round(t), sz = R(0.016, 0.028);
        box([px, y, pz], [sz, sz, sz * 0.55], [0, t * -1, R(-0.6, 0.6)], mix(0x4d7a34, 0x86ad4c, k / 34 + R(-0.15, 0.15)), g);
        if (rnd() < 0.11) box([px + (px - cx) * 0.35, y + 0.006, pz + (pz - cz) * 0.35], [0.018, 0.018, 0.014], [0, -t, 0.4], FLOWER.white, g + 0.12);
        t += turn * R(0.55, 0.95); y += R(0.006, 0.014); g += 0.018;
      }
      if (end > S.frame.bot) for (let k = 0; k < 6; k++) { const r = lerp(S.stilt.r + 0.045, 0.3, k / 5), s = R(-0.02, 0.02), yy = r > 0.4 ? S.frame.top - 0.02 : top + 0.006, px = q.ox * r - q.oz * s, pz = q.oz * r + q.ox * s; if (tooClose(px, pz)) break; box([px, yy, pz], [R(0.018, 0.028), 0.008, R(0.016, 0.026)], [0, R(0, 3), 0], mix(0x5c8a3a, 0x93b957, rnd()), g + k * 0.03); }
    });

    // the rarer things
    die(7);
    if (has('daisies')) { const q = rim(0.22, 0.3); if (q) for (let c = 3 + Math.floor(rnd() * 5); c > 0; c--) { const px = q[0] + R(-0.06, 0.06), pz = q[1] + R(-0.05, 0.05); if (inside(px, pz) > 0.015 && !tooClose(px, pz)) daisy(px, top, pz, R(0.016, 0.036), rare(0) + c * 0.02); } }
    if (has('snail')) { const q = front.filter(o => !o.under).sort((a, b) => b.ox * view.x + b.oz * view.z - a.ox * view.x - a.oz * view.z)[0]; if (q) out.push({ kind: 'snail', on: 'stilt', ox: q.ox, oz: q.oz, y0: 0.13, y1: 0.24, g: rare(1) }); }
    if (has('dandelion')) {
      // a dandelion gone to seed: a move close by and the clock blows away
      const q = rim(0.24, 0.31), ry = R(0, 3), h = R(0.055, 0.08);
      if (q) {
        for (let k = 0; k < 3; k++) box([q[0], top + 0.003, q[1]], [R(0.036, 0.05), 0.004, 0.012], [0, ry + k * 1.05, 0], k % 2 ? 0x6f9a3e : 0x5e8a34, rare(1));
        box([q[0], top + h / 2, q[1]], [0.005, h, 0.005], [0, 0, 0], FLOWER.stem, rare(2), { grows: 'up' });
        box([q[0], top + h + 0.006, q[1]], [0.03, 0.03, 0.03], [0, 0.4, 0], FLOWER.seed, rare(2) + 0.03, { puff: true });
      }
    }
    if (has('sapling')) { const q = rim(0.25, 0.31); if (q) sapling(q[0], top, q[1], rare(4)); }
  }
}

function norm(x, z) { const d = Math.hypot(x, z) || 1; return [x / d, z / d]; }
