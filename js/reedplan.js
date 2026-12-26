// Where the reeds grow, and how a bed of them spreads.
//
// Reeds want still, shallow water with their backs to something: the foot of a cliff, the bank, the damp
// course of the Mason's wall. Over all of that lies a drifting field of good and poor ground, new for every
// game. A bed starts from one root in a good place and spreads as reeds do, by runners: each new shoot comes
// up a hand's breadth from an older one, along the shore more often than out into the water, and only where
// the ground suits it. So a bed is thick and tall at its heart, thins and shortens towards its ends, leaves
// gaps, and never looks planted. About half of a bed is up when a game begins; the rest comes up as the
// board fills. In the calm water off some beds lie a few lily pads.
//
// This file only decides (and can be tested without a screen); reeds.js draws.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;

export const dice = seed => { let s = (Math.imul(seed | 0, 2654435761) >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };

function hash(x, z, seed) {
  let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1103515245); h ^= h >>> 16; h = Math.imul(h, 2246822519);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}
function noise(x, z, seed) {
  const i = Math.floor(x), j = Math.floor(z); let u = x - i, v = z - j;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  return lerp(lerp(hash(i, j, seed), hash(i + 1, j, seed), u), lerp(hash(i, j + 1, seed), hash(i + 1, j + 1, seed), u), v);
}

// The water, as the plan sees it: a grid with, for each point, how far it is from the shore (0: not water),
// whether a reed may stand there (2: a tall one), and whether the player can see it there.
export class Shallows {
  constructor({ nx, nz, X0, Z0, step }) {
    Object.assign(this, { nx, nz, X0, Z0, step });
    this.shore = new Float32Array(nx * nz);
    this.open = new Uint8Array(nx * nz);
    this.view = new Uint8Array(nx * nz);
    this.wall = new Uint8Array(nx * nz);        // by the foot of the Mason's wall: reeds will do there, but like a cliff or a bank better
  }
  at(x, z) { const i = Math.round((x - this.X0) / this.step), j = Math.round((z - this.Z0) / this.step); return i < 0 || j < 0 || i >= this.nx || j >= this.nz ? -1 : j * this.nx + i; }
  x(k) { return this.X0 + (k % this.nx) * this.step; }
  z(k) { return this.Z0 + Math.floor(k / this.nx) * this.step; }
  // How far from the shore, smoothly between grid points.
  depth(x, z) {
    const fx = (x - this.X0) / this.step, fz = (z - this.Z0) / this.step, i = Math.floor(fx), j = Math.floor(fz), s = this.shore, n = this.nx;
    if (i < 0 || j < 0 || i >= n - 1 || j >= this.nz - 1) return 0;
    const u = fx - i, v = fz - j, k = j * n + i;
    return lerp(lerp(s[k], s[k + 1], u), lerp(s[k + n], s[k + n + 1], u), v);
  }
  // Is there open water in view just off the shore at (x, z), for what lives here to come out onto?
  front(x, z) { const a = this.along(x, z), at = s => { const k = this.at(x - Math.sin(a) * s, z + Math.cos(a) * s); return k >= 0 && this.view[k] && this.shore[k] > 0.25; }; return at(0.42) || at(-0.42); }
  // Which way the shore runs past (x, z): the angle along it.
  along(x, z) { const e = this.step, gx = this.depth(x + e, z) - this.depth(x - e, z), gz = this.depth(x, z + e) - this.depth(x, z - e); return Math.atan2(gx, -gz); }
}

export const REACH = 0.62;                 // how far out from the shore a reed will stand
const HOME = ['ducks', 'frogs', 'vole', 'warbler', 'frogs', 'dragonflies'];

export class ReedPlan {
  constructor(water, seed) { this.water = water; this.seed = seed | 0; this.rnd = dice(this.seed + 77); this.beds = []; for (let i = 0; i < 4; i++) this.rnd(); }

  // How good the ground is at (x, z), 0..1: drifts a pace or two across, with ragged edges.
  ground(x, z) { return clamp((0.62 * noise(x / 1.5, z / 1.5, this.seed + 3) + 0.38 * noise(x / 0.42, z / 0.42, this.seed + 5) - 0.5) * 2.1 + 0.5, 0, 1); }
  // And for a reed, how good the spot: the ground, in the shallows by the shore.
  suits(x, z) {
    const k = this.water.at(x, z);
    if (k < 0 || !this.water.open[k]) return 0;
    const d = this.water.depth(x, z);
    return clamp((d - 0.03) / 0.06, 0, 1) * clamp((REACH - d) / 0.3, 0, 1) * (0.25 + 0.75 * this.ground(x, z));
  }

  // How many beds the shore in view has room for: a few, never a fringe all the way round.
  room() {
    const w = this.water; let edge = 0;
    for (let k = 0; k < w.view.length; k++) if (w.view[k] && w.open[k] && w.shore[k] < w.step * 1.45) edge++;
    return edge ? clamp(Math.round((edge * w.step) / 2.6), 2, 6) : 0;
  }

  // Start new beds until there are `want` in view (or no good place is left). Returns the new ones.
  grow(want) {
    const w = this.water, rnd = this.rnd, made = [], spots = [];
    for (let k = 0; k < w.view.length; k++) if (w.view[k] && w.open[k] && w.shore[k] <= 0.36 && w.front(w.x(k), w.z(k))) { const s = this.suits(w.x(k), w.z(k)) * (w.wall[k] ? 0.5 : 1); if (s > 0.12) spots.push([w.x(k), w.z(k), s]); }
    let seen = this.beds.filter(b => { const k = w.at(b.x, b.z); return k >= 0 && w.view[k]; }).length;
    for (; seen < want && spots.length; seen++) {
      // the best of a handful of throws: good ground, and away from the beds there are
      let best = null, bs = 0;
      for (let t = 0; t < 26; t++) {
        const [x, z, s] = spots[Math.floor(rnd() * spots.length)];
        let gap = 9; for (const b of this.beds) gap = Math.min(gap, Math.hypot(b.x - x, b.z - z));
        if (gap < 1.5) continue;
        const v = s * (0.35 + 0.65 * clamp(gap / 6, 0, 1)) * (0.7 + 0.3 * rnd());
        if (v > bs) { bs = v; best = [x, z]; }
      }
      if (!best) break;
      // one good bed, then smaller ones, down to a tuft or two on its own
      const i = this.beds.length, n = i === 0 ? 17 + Math.floor(rnd() * 7) : i % 3 === 0 ? 3 + Math.floor(rnd() * 3) : 8 + Math.floor(rnd() * 7);
      const bed = this.spread(best[0], best[1], n);
      bed.home = HOME[i % HOME.length];
      if (i % 2 === 0 || rnd() < 0.3) bed.pads = this.lilies(bed);
      this.beds.push(bed); made.push(bed);
    }
    return made;
  }

  // A bed of up to n shoots from a root at (x, z).
  spread(x, z, n) {
    const w = this.water, rnd = this.rnd, S = [{ x, z, gen: 0 }];
    for (let t = 0; t < n * 40 && S.length < n; t++) {
      const from = S[Math.floor(Math.sqrt(rnd()) * S.length)];               // mostly from the newer shoots
      const a = rnd() < 0.8 ? w.along(from.x, from.z) + (rnd() < 0.5 ? 0 : Math.PI) + (rnd() - 0.5) * 0.9 : rnd() * TAU;
      const d = 0.13 + rnd() * 0.12, px = from.x + Math.cos(a) * d, pz = from.z + Math.sin(a) * d;
      if (this.suits(px, pz) < 0.12 + rnd() * 0.3) continue;
      if (S.some(s => Math.hypot(s.x - px, s.z - pz) < 0.115)) continue;
      S.push({ x: px, z: pz, gen: from.gen + 1 });
    }
    const far = Math.max(1, ...S.map(s => s.gen));
    S.forEach((s, i) => {
      const d = w.depth(s.x, s.z), age = 1 - s.gen / (far + 1);
      s.tall = clamp(0.5 + 0.42 * age + 0.26 * (this.ground(s.x, s.z) - 0.5) - 0.5 * Math.max(0, d - 0.28) + (rnd() - 0.5) * 0.2, 0.42, 1.12);
      if (w.open[w.at(s.x, s.z)] < 2) s.tall = Math.min(s.tall, 0.58);               // where a tall one would come up before a cell
      s.kind = s.tall < 0.6 ? 'sedge' : rnd() < 0.2 + 0.3 * age ? 'cattail' : 'reed';
      s.turn = rnd() * TAU;
      s.tint = rnd();
      // the older half stands when the game begins; the younger comes up in its turn as the board fills
      const q = S.length > 1 ? i / (S.length - 1) : 0;
      s.birth = q <= 0.5 ? 0 : 0.08 + (q - 0.5) * 1.7;
    });
    // its heart, where a duck would nest: of the first shoots up, the one with most water about it
    const heart = S.filter(s => !s.birth).reduce((a, b) => (w.depth(b.x, b.z) > w.depth(a.x, a.z) ? b : a));
    return { x: heart.x, z: heart.z, r: Math.max(0.16, ...S.map(s => Math.hypot(s.x - heart.x, s.z - heart.z))), shoots: S, pads: [] };
  }

  // Lily pads, a small raft of them just off the bed.
  lilies(bed) {
    const w = this.water, rnd = this.rnd, out = [], want = 4 + Math.floor(rnd() * 4);
    let c = null;
    for (let t = 0; t < 60 && !c; t++) {
      const a = rnd() * TAU, d = 0.25 + rnd() * 0.4, s = bed.shoots[Math.floor(rnd() * bed.shoots.length)], x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d, k = w.at(x, z);
      if (k >= 0 && w.open[k] && w.shore[k] > 0.3 && w.shore[k] < 1.1) c = { x, z };
    }
    if (!c) return out;
    for (let t = 0; t < 90 && out.length < want; t++) {
      const a = rnd() * TAU, d = Math.sqrt(rnd()) * 0.42, r = 0.07 + rnd() * 0.055, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d, k = w.at(x, z);
      if (k < 0 || !w.open[k] || w.shore[k] < 0.16) continue;
      if (out.some(p => Math.hypot(p.x - x, p.z - z) < (p.r + r) * 0.98) || bed.shoots.some(s => Math.hypot(s.x - x, s.z - z) < r + 0.05)) continue;
      out.push({ x, z, r, turn: rnd() * TAU, flower: false, birth: out.length < 3 ? 0 : 0.2 + rnd() * 0.5 });
    }
    if (out.length > 1 && rnd() < 0.6) out.reduce((a, b) => (b.r > a.r ? b : a)).flower = true;
    return out;
  }
}
