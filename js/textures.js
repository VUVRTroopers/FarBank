// Small hand-made pixel textures, drawn into canvases at start-up.

import THREE from './three.js';

export const PALETTE = {
  stone: ['#5d584f', '#6f6a5f', '#7f796c', '#8f887a', '#a19a8a'],
  crack: '#454139',
  moss: ['#4f6d32', '#668a3c', '#80a448'],
  side: ['#3f3b35', '#4a453e', '#56514a', '#625d54'],
  wood: ['#5e2c14', '#7a3a1c', '#934726', '#a95830', '#bf6c3c'],
  slate: ['#3b4657', '#4c5a6e', '#5e6e85', '#73849b', '#8a9bb1'],
};

export function rng(seed = 1) {
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

export function canvasTexture(w, h, draw, { repeat = false, srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

const px = (g, x, y, col) => { g.fillStyle = col; g.fillRect(x, y, 1, 1); };

// ---- close-up levels ---------------------------------------------------------------------------
// The board's stone comes with hand-drawn finer versions of each texture (64, 32 and 16 texels a
// side, the 16 being the one the whole board shows). Board.setDetail picks the finest level whose
// texels are no smaller than the screen's art pixels, so zooming in brings out grain, chipped rims,
// hairline cracks and moss without ever shimmering.

// A texture whose levels (finest first, each half the last) are drawn by hand rather than averaged.
export function lodTexture(levels, { repeat = false } = {}) {
  const t = new THREE.Texture(levels[0]);
  t.mipmaps = levels;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestMipmapNearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

// A material that samples its map at a level chosen by the zoom (a shared uniform), not by the GPU.
export function detailMaterial(material, level, key) {
  material.onBeforeCompile = sh => {
    sh.uniforms.detailLevel = level;
    sh.fragmentShader = 'uniform float detailLevel;\n' + sh.fragmentShader.replace('#include <map_fragment>',
      THREE.ShaderChunk.map_fragment.replace('texture2D( map, vMapUv )', 'textureLod( map, vMapUv, detailLevel )'));
  };
  material.customProgramCacheKey = () => 'detail-' + key;
  return material;
}

// An N×N canvas painted a pixel at a time from palette strings.
function painter(N) {
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d'), img = g.createImageData(N, N), d = img.data;
  const rgb = new Map();
  const parse = col => { let v = rgb.get(col); if (!v) { const n = parseInt(col.slice(1), 16); v = [n >> 16, (n >> 8) & 255, n & 255]; rgb.set(col, v); } return v; };
  return {
    N, canvas: c,
    set(x, y, col) {
      if (x < 0 || y < 0 || x >= N || y >= N) return;
      const [r, gg, b] = parse(col), i = (y * N + x) * 4;
      d[i] = r; d[i + 1] = gg; d[i + 2] = b; d[i + 3] = 255;
    },
    done() { g.putImageData(img, 0, 0); return c; },
  };
}

// A coarse 16×16 field of tones, read smoothly at a finer level's pixel (x, y).
function smoothTone(field, x, y, N) {
  const f = 16 / N, gx = Math.max(0, Math.min(15, (x + 0.5) * f - 0.5)), gy = Math.max(0, Math.min(15, (y + 0.5) * f - 0.5));
  const x0 = Math.floor(gx), y0 = Math.floor(gy), x1 = Math.min(15, x0 + 1), y1 = Math.min(15, y0 + 1), tx = gx - x0, ty = gy - y0;
  const at = (a, b) => field[b * 16 + a];
  return (at(x0, y0) * (1 - tx) + at(x1, y0) * tx) * (1 - ty) + (at(x0, y1) * (1 - tx) + at(x1, y1) * tx) * ty;
}

// Hex distance on a basalt top (vertices left and right): 0 in the middle, 0.5 at the rim.
const hexD = (u, v) => Math.max(Math.abs(v) * 1.1547, Math.abs(u * 0.866 + v * 0.5) * 1.1547, Math.abs(u * 0.866 - v * 0.5) * 1.1547);

// ---- the board's tiles ---------------------------------------------------------------------------
// The tops of the board's columns come from an atlas of 64 different stones, each drawn by hand at 64,
// 32 and 16 texels a side like the other close-up textures. Most are plain stone with a little grain.
// A crack, a fringe of moss, a clump of it, lichen, a tuft of grass at the rim, a pebble or a twig turn
// up here and there, three at most on one stone. Pebbles and twigs are too small for the whole board
// and only show up close.
//
// A tile's u runs right and its v down the canvas, both -0.5 to 0.5; v < 0 is the far side.

export const TILE_GRID = 8;                 // the atlas holds 8×8 tiles
const TILE_FAMILIES = [                     // name, how many of the 64, five tones dark to light, cracks
  ['brown', 28, ['#5b4c3e', '#6d5c4b', '#7f6c59', '#917e69', '#a5917b'], '#41352a'],
  ['sand', 18, ['#665c4e', '#7a6f5f', '#8e8372', '#a19684', '#b5aa97'], '#4a4134'],
  ['grey', 18, ['#56554f', '#68675f', '#7a7870', '#8c8a81', '#a09e95'], '#3d3c37'],
];
const LICHEN = ['#77713f', '#8a8346', '#9e9552'];
const MOSS = ['#46572a', '#5a6e32', '#71853d'];   // a fringe's moss, more olive than a clump's
const GRASS = ['#46632a', '#628438', '#84a44a'];
const TWIG = ['#46301f', '#664630', '#866141'];

// What one stone carries, in tile coordinates, for every level to draw alike.
function tileSpec(index) {
  const r = rng(7919 + index * 104729);
  let fam = 0, at = index;
  while (at >= TILE_FAMILIES[fam][1]) at -= TILE_FAMILIES[fam++][1];
  const s = { fam, tone: new Float32Array(256), cracks: [], fringe: null, clumps: [], lichen: [], pebbles: [], twigs: [], tufts: [], chips: [] };
  // grain: calm, mottled or in between, with a soft damp or weathered patch or two
  const speck = [0.14, 0.32, 0.22][Math.floor(r() * 3)];
  for (let i = 0; i < 256; i++) s.tone[i] = 2 + (r() < speck ? (r() < 0.5 ? -1 : 1) : 0);
  for (let b = Math.floor(r() * 3); b > 0; b--) {
    const cx = 3 + r() * 10, cy = 3 + r() * 10, rad = 2 + r() * 2.5, sign = r() < 0.5 ? -0.8 : 0.7;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / rad;
      if (d < 1) s.tone[y * 16 + x] += sign * (1 - d * d);
    }
  }
  const dir = a => [Math.cos(a), Math.sin(a)];
  const rim = (a, d) => { const [x, y] = dir(a), k = d / hexD(x, y); return [x * k, y * k]; };   // a point at hex distance d
  const inner = maxD => { for (;;) { const p = [(r() - 0.5) * 0.8, (r() - 0.5) * 0.7]; if (hexD(...p) < maxD) return p; } };
  // chips out of the rim: wear, not a feature
  for (let c = Math.floor(r() * 3.4); c > 0; c--) s.chips.push({ at: rim(r() * Math.PI * 2, 0.47), size: 0.02 + r() * 0.025 });
  if (r() < 0.22) return s;                 // a plain stone
  const picks = [['crack', 0.5], ['fringe', 0.24], ['tufts', 0.24], ['clumps', 0.2], ['pebbles', 0.18], ['lichen', 0.15], ['twig', 0.12]]
    .filter(([, p]) => r() < p).map(([f]) => f).sort(() => r() - 0.5).slice(0, 3);
  for (const f of picks) {
    if (f === 'crack') {
      for (let k = r() < 0.2 ? 2 : 1; k > 0; k--) {
        const fromRim = r() < 0.7, a = r() * Math.PI * 2;
        let p = fromRim ? rim(a, 0.47) : (([x, y], q) => [x * q, y * q])(dir(a), r() * 0.18);
        let h = fromRim ? a + Math.PI + (r() - 0.5) * 0.9 : r() * Math.PI * 2;
        const pts = [p], steps = 3 + Math.floor(r() * 4);
        for (let i = 0; i < steps; i++) {
          h += (r() - 0.5) * 0.9;
          const q = [p[0] + Math.cos(h) * 0.05, p[1] + Math.sin(h) * 0.05];
          if (hexD(...q) > (fromRim ? 0.45 : 0.31)) break;
          pts.push(p = q);
        }
        let fork = null;
        if (pts.length > 3 && r() < 0.55) {
          const j = 1 + Math.floor(r() * (pts.length - 2)), o = pts[j], hh = Math.atan2(pts[j + 1][1] - o[1], pts[j + 1][0] - o[0]) + (r() < 0.5 ? -1 : 1) * (0.6 + r() * 0.4);
          fork = [o, [o[0] + Math.cos(hh) * 0.04, o[1] + Math.sin(hh) * 0.04], [o[0] + Math.cos(hh + 0.3) * 0.075, o[1] + Math.sin(hh + 0.3) * 0.075]];
        }
        if (pts.length > 1) s.cracks.push({ pts, fork });
      }
    } else if (f === 'fringe') {
      const t0 = -1.1 + r() * 0.9, t1 = t0 + 0.8 + r() * 1.0;
      s.fringe = { e: Math.floor(r() * 6), t0, t1: Math.min(1.15, t1), depth: 0.05 + r() * 0.06, ph: [r() * 6.3, r() * 6.3] };
    } else if (f === 'tufts') {
      for (let k = 1 + Math.floor(r() * 2.5); k > 0; k--) s.tufts.push({ at: rim(r() * Math.PI * 2, 0.45), blades: 2 + Math.floor(r() * 3), seed: Math.floor(r() * 1e6) });
    } else if (f === 'clumps') {
      const a = r() * Math.PI * 2;
      for (let k = 1 + Math.floor(r() * 2.5); k > 0; k--) s.clumps.push({ at: rim(a + (r() - 0.5) * 1.2, 0.22 + r() * 0.12), shade: Math.floor(r() * 3) });
    } else if (f === 'pebbles') {
      const c = inner(0.26);
      for (let k = 1 + Math.floor(r() * 2.5); k > 0; k--) s.pebbles.push({ at: [c[0] + (r() - 0.5) * 0.12, c[1] + (r() - 0.5) * 0.1], rad: 0.011 + r() * 0.011 });
    } else if (f === 'lichen') {
      for (let k = 1 + Math.floor(r() * 1.6); k > 0; k--) s.lichen.push({ at: inner(0.27), rad: 0.03 + r() * 0.028 });
    } else if (f === 'twig') {
      s.twigs.push({ at: inner(0.22), a: r() * Math.PI, len: 0.08 + r() * 0.07, side: r() < 0.5 ? -1 : 1 });
    }
  }
  return s;
}

// One level of a stone, N texels a side, painted at (ox, oy) in the atlas.
function drawTile(pt, ox, oy, N, s, index) {
  const [, , P, crackCol] = TILE_FAMILIES[s.fam];
  const r = rng(index * 977 + N * 131 + 7), sc = N / 16, fine = N >= 64, coarse = N <= 16;
  const set = (x, y, col) => { if (x >= 0 && y >= 0 && x < N && y < N) pt.set(ox + x, oy + y, col); };
  const U = x => (x + 0.5) / N - 0.5;                           // texel → tile coordinates, and back
  const X = u => (u + 0.5) * N - 0.5;
  const top = (x, y) => hexD(U(x), U(y)) <= 0.33;
  const back = v => v < 0.02;
  // stone and rim
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = U(x), v = U(y), d = hexD(u, v);
    let t;
    if (d > 0.40) {                                             // outer bevel: lit at the back, dark at the front
      t = back(v) ? 4 : 0;
      if (!coarse) {
        if (t === 4 && d > 0.465) t = 3;                        // the arris rounds off at the very edge
        if (r() < (fine ? 0.07 : 0.04)) t += t === 4 ? -1 : 1;
      }
    } else if (d > 0.33) {                                      // inner bevel
      t = v < 0 ? 3 : 1;
      if (!coarse && r() < 0.05) t = 2;
    } else if (coarse) {
      t = Math.max(1, Math.min(3, Math.round(s.tone[y * 16 + x])));
    } else {                                                    // the coarse mottling, broken into grain
      t = Math.round(smoothTone(s.tone, x, y, N) + (r() - 0.5) * (fine ? 1.15 : 0.95));
      t = Math.max(1, Math.min(3, t));
      if (fine && r() < 0.012) t = 4;                           // glints of feldspar
    }
    set(x, y, P[t]);
  }
  // chips: the broken face shows paler than the shaded rim and darker than the lit one
  for (const { at: [cu, cv], size } of s.chips) {
    const rad = Math.max(size, coarse ? 0.035 : 0);
    for (let y = Math.floor(X(cv - rad)); y <= X(cv + rad) + 1; y++) for (let x = Math.floor(X(cu - rad)); x <= X(cu + rad) + 1; x++) {
      const du = U(x) - cu, dv = U(y) - cv, dd = Math.hypot(du, dv);
      if (dd > rad || hexD(U(x), U(y)) < 0.40) continue;
      set(x, y, fine && dd > rad - 1.2 / N && hexD(U(x), U(y)) < 0.45 ? crackCol : P[2]);   // up close, its broken edge
    }
  }
  // lichen: crusty rings of ochre
  for (const { at: [cu, cv], rad } of s.lichen) {
    if (coarse) { if (rad > 0.05) set(Math.round(X(cu)), Math.round(X(cv)), LICHEN[0]); continue; }
    for (let y = Math.floor(X(cv - rad)); y <= X(cv + rad) + 1; y++) for (let x = Math.floor(X(cu - rad)); x <= X(cu + rad) + 1; x++) {
      const dd = Math.hypot(U(x) - cu, U(y) - cv) / rad;
      if (dd > 1 + (r() - 0.5) * 0.4 || !top(x, y) || r() < (fine ? 0.18 : 0.3)) continue;
      set(x, y, LICHEN[dd > 0.65 ? (r() < 0.6 ? 2 : 1) : r() < 0.6 ? 0 : 1]);
    }
  }
  // cracks, each with a lit lip on its far side; up close the main line is two texels wide and forks
  const line = (pts, w, col, lip) => {
    const at = [];
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = [X(pts[i - 1][0]) - (w - 1) / 2, X(pts[i - 1][1]) - (w - 1) / 2], [x1, y1] = [X(pts[i][0]) - (w - 1) / 2, X(pts[i][1]) - (w - 1) / 2];
      const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
      for (let k = 0; k <= steps; k++) at.push([Math.round(x0 + (x1 - x0) * k / steps), Math.round(y0 + (y1 - y0) * k / steps)]);
    }
    if (lip) for (const [x, y] of at) if (top(x + w, y - 1)) set(x + w, y - 1, P[3]);
    for (const [x, y] of at) for (let a = 0; a < w; a++) for (let b = 0; b < w; b++) if (hexD(U(x + a), U(y + b)) < 0.47) set(x + a, y + b, col);
  };
  for (const { pts, fork } of s.cracks) {
    if (fine) { const cut = Math.max(2, pts.length - 2); line(pts.slice(0, cut), 2, crackCol, true); line(pts.slice(cut - 1), 1, crackCol, true); }
    else line(pts, 1, crackCol, !coarse);
    if (fork && !coarse) line(fork, 1, fine ? crackCol : P[0], false);
  }
  // a fringe of moss creeping in over one edge
  if (s.fringe) {
    const { e, t0, t1, depth, ph } = s.fringe, a = (e * 60 + 30) * Math.PI / 180, nx = Math.cos(a), ny = Math.sin(a);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = U(x), v = U(y), t = (-u * ny + v * nx) / 0.25, inward = 0.433 - (u * nx + v * ny);
      const ends = Math.min(1, Math.max(0, (t - t0) / 0.35)) * Math.min(1, Math.max(0, (t1 - t) / 0.35));
      const reach = depth * Math.sqrt(ends) * (0.75 + 0.2 * Math.sin(t * 7 + ph[0]) + 0.1 * Math.sin(t * 19 + ph[1]));
      if (inward > reach + (coarse ? 0 : (r() - 0.5) * 0.025) || reach <= 0) continue;
      const d = hexD(u, v);
      let k = d > 0.40 ? (back(v) ? 1 : 0) : inward > reach * 0.55 ? (r() < 0.6 ? 2 : 1) : (r() < 0.75 ? 1 : 2);
      if (!coarse && r() < 0.14) k = 0;
      set(x, y, MOSS[k]);
    }
  }
  // clumps of moss, lit on top and dark underneath, with strays around them
  for (const { at: [cu, cv], shade } of s.clumps) {
    if (coarse) { set(Math.round(X(cu)), Math.round(X(cv)), PALETTE.moss[shade]); continue; }
    const cx = X(cu) + 0.5, cy = X(cv) + 0.5, rad = sc * (0.55 + shade * 0.12);
    for (let y = Math.floor(cy - rad - 1); y <= cy + rad + 1; y++) for (let x = Math.floor(cx - rad - 1); x <= cx + rad + 1; x++) {
      const dd = Math.hypot((x + 0.5 - cx) / rad, (y + 0.5 - cy) / (rad * 0.8));
      if (dd > 1 + (r() - 0.5) * 0.5 || hexD(U(x), U(y)) > 0.41) continue;
      set(x, y, PALETTE.moss[y + 0.5 < cy - rad * 0.3 ? 2 : y + 0.5 > cy + rad * 0.35 ? 0 : 1]);
    }
    for (let i = 0; i < (fine ? 4 : 2); i++) {
      const x = Math.round(cx + (r() - 0.5) * sc * 3), y = Math.round(cy + (r() - 0.5) * sc * 2);
      if (top(x, y)) set(x, y, PALETTE.moss[Math.floor(r() * 3)]);
    }
  }
  // pebbles and twigs, only up close: each casts a texel of shadow towards the front
  if (!coarse) {
    for (const { at: [cu, cv], rad } of s.pebbles) {
      const cx = X(cu), cy = X(cv), R = rad * N;
      if (R < 0.75) { if (rad > 0.016) { set(Math.round(cx), Math.round(cy), P[4]); set(Math.round(cx), Math.round(cy) + 1, crackCol); } continue; }
      for (let y = Math.floor(cy - R); y <= Math.ceil(cy + R) + 1; y++) for (let x = Math.floor(cx - R); x <= Math.ceil(cx + R); x++) {
        const dd = Math.hypot(x - cx, (y - cy) * 1.15);
        if (dd <= R) set(x, y, y < cy ? '#c9c1b2' : P[4]);
        else if (Math.hypot(x - cx, (y - 1 - cy) * 1.15) <= R) set(x, y, crackCol);
      }
    }
    for (const { at: [cu, cv], a, len, side } of s.twigs) {
      if (len * N < 3) continue;
      const end = (t, aa) => [cu + Math.cos(aa) * len * t, cv + Math.sin(aa) * len * t];
      const shadow = pts => line(pts.map(([u, v]) => [u, v + 1 / N]), 1, crackCol, false);
      const stick = [end(-0.5, a), end(0.5, a)], o = end(0.1, a), twigEnd = [o[0] + Math.cos(a + side * 0.8) * len * 0.35, o[1] + Math.sin(a + side * 0.8) * len * 0.35];
      if (fine) { shadow(stick); shadow([o, twigEnd]); }
      line(stick, 1, TWIG[1], false);
      if (fine) { line([o, twigEnd], 1, TWIG[0], false); const m = end(-0.2, a); set(Math.round(X(m[0])), Math.round(X(m[1])), TWIG[2]); }
    }
  }
  // tufts of grass at the rim, blades standing up the canvas
  for (const { at: [cu, cv], blades, seed } of s.tufts) {
    if (coarse) { if (blades >= 3) set(Math.round(X(cu)), Math.round(X(cv)), GRASS[1]); continue; }
    const g = rng(seed), bx = X(cu), by = X(cv);
    for (let b = 0; b < blades; b++) {
      const x0 = Math.round(bx + (g() - 0.5) * 3.2 * sc), y0 = Math.round(by + (g() - 0.3) * sc), h = Math.max(1, Math.round((1.2 + g() * 1.4) * sc * 0.8)), lean = g() < 0.5 ? -1 : 1;
      for (let i = 0; i <= h; i++) set(x0 + (i > h * 0.6 ? lean : 0), y0 - i, GRASS[i === h ? 2 : i > h / 2 ? 1 : 0]);
    }
  }
}

// The atlas: its three levels as one texture, and which of its tiles are brown, sand or grey.
export function tileAtlas() {
  const G = TILE_GRID, levels = [64, 32, 16].map(N => painter(N * G));
  const families = Object.fromEntries(TILE_FAMILIES.map(([name]) => [name, []]));
  for (let i = 0; i < G * G; i++) {
    const s = tileSpec(i);
    families[TILE_FAMILIES[s.fam][0]].push(i);
    // the texture is flipped on upload, so tile i's row counts from the bottom
    const cx = i % G, cy = G - 1 - Math.floor(i / G);
    for (const pt of levels) { const N = pt.N / G; drawTile(pt, cx * N, cy * N, N, s, i); }
  }
  return { texture: lodTexture(levels.map(pt => pt.done())), families };
}

// The tops' material: each column shows its own tile of the atlas, chosen by the instance attribute
// `tile` (the tile, and the column's turn, which is undone here so every stone's lit rim faces the
// same way), at the level the zoom picks. Each tile is read a half-texel in from its edges so its
// neighbours in the atlas never show.
export function tileMaterial(texture, level) {
  const G = TILE_GRID.toFixed(1), material = new THREE.MeshLambertMaterial({ map: texture });
  material.onBeforeCompile = sh => {
    sh.uniforms.detailLevel = level;
    sh.vertexShader = 'attribute vec2 tile;\nvarying vec2 vTileCell;\n' + sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
      { vec2 d = vMapUv - 0.5; float c = cos(tile.y), s = sin(tile.y);
        vMapUv = 0.5 + vec2(c * d.x + s * d.y, s * d.x - c * d.y);   // turned back, and the canvas's top to the far side
        float i = floor(tile.x + 0.5);
        vTileCell = vec2(mod(i, ${G}), floor(i / ${G})); }`);
    sh.fragmentShader = 'uniform float detailLevel;\nvarying vec2 vTileCell;\n' + sh.fragmentShader.replace('#include <map_fragment>',
      `float tileEdge = 0.5 / (16.0 * exp2(2.0 - detailLevel));\n` +
      THREE.ShaderChunk.map_fragment.replace('texture2D( map, vMapUv )',
        `textureLod( map, (vTileCell + clamp(vMapUv, vec2(tileEdge), vec2(1.0 - tileEdge))) / ${G}, detailLevel )`));
  };
  material.customProgramCacheKey = () => 'tiles';
  return material;
}

// Side of a basalt column: vertical joints. Repeats; v is in world units.
export function basaltSideTexture(seed = 5) {
  const P = PALETTE.side, r = rng(seed);
  const tone = new Float32Array(256), cracks = [];
  const c16 = painter(16);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    let k = 1 + (r() < 0.25 ? 1 : 0) + (r() < 0.08 ? 1 : 0);
    tone[y * 16 + x] = k;
    if (x % 8 === 0) k = 0;              // joint between facets
    if (x % 8 === 1) k = 3;
    if (y % 11 === 0 && x % 8 > 1 && r() < 0.6) { k = 0; cracks.push([x, y]); }  // horizontal cracks
    c16.set(x, y, P[k]);
  }
  const level = N => {
    const s = N / 16, pt = painter(N), rr = rng(seed * 131 + N), j = N / 2;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const fx = x % j;
      let k = Math.round(smoothTone(tone, x, y, N) + (rr() - 0.5) * 0.9);
      k = Math.max(1, Math.min(3, k));
      if (fx < s / 2) k = 0;                                    // the joint, thinner up close
      else if (fx < s / 2 + 1) k = 3;                           // and its lit edge
      else if (fx > j - 2 && rr() < 0.5) k = 1;                 // the facet turning away
      pt.set(x, y, P[k]);
    }
    for (const [cx, cy] of cracks) {                            // the cracks, a texel high, wavering
      const y0 = Math.round((cy + 0.5) * s);
      for (let x = cx * s; x < (cx + 1) * s; x++) {
        const y = y0 + (rr() < 0.3 ? (rr() < 0.5 ? -1 : 1) : 0);
        pt.set(x, y, P[0]); pt.set(x, y + 1, P[2]);
      }
    }
    return pt.done();
  };
  return lodTexture([level(64), level(32), c16.done()], { repeat: true });
}

// Cut stone for walls and parapets.
export function masonryTexture(seed = 9, palette = PALETTE.slate) {
  const r = rng(seed), blocks = [];
  const c16 = canvasOf(16, g => {
    g.fillStyle = palette[0]; g.fillRect(0, 0, 16, 16);
    const rows = [0, 5, 10, 16];
    for (let i = 0; i < 3; i++) {
      const y0 = rows[i], y1 = rows[i + 1] - 1;
      let x = i % 2 ? -3 : 0;
      while (x < 16) {
        const bw = 5 + Math.floor(r() * 4);
        const tone = 2 + Math.floor(r() * 2);
        blocks.push({ x, bw, y0, y1, tone });
        g.fillStyle = palette[tone]; g.fillRect(x + 1, y0, bw - 1, y1 - y0);
        g.fillStyle = palette[4]; g.fillRect(x + 1, y0, bw - 1, 1);
        g.fillStyle = palette[1]; g.fillRect(x + 1, y1 - 1, bw - 1, 1);
        x += bw;
      }
    }
  });
  const level = N => {
    const s = N / 16, m = Math.max(1, s / 2), pt = painter(N), rr = rng(seed * 131 + N), fine = N >= 64;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) pt.set(x, y, palette[0]);
    for (const b of blocks) {
      const x0 = Math.max(0, b.x * s + m), x1 = Math.min(N, (b.x + b.bw) * s), y0 = b.y0 * s, y1 = (b.y1 + 1) * s - m;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const corner = (x === x0 || x === x1 - 1) && (y === y0 || y === y1 - 1) && b.x * s + m >= 0 && (b.x + b.bw) * s <= N;
        if (corner && fine) continue;                           // knocked-off corners
        let t = b.tone;
        if (y === y0) t = 4;                                    // lit top edge
        else if (y === y1 - 1) t = 1;                           // shaded foot
        else if (x === x0 && fine) t = Math.min(4, t + 1);      // and a lit left face
        else if (rr() < (fine ? 0.14 : 0.1)) t += rr() < 0.5 ? -1 : 1;   // tooling marks
        pt.set(x, y, palette[Math.max(1, Math.min(4, t))]);
      }
      if (fine && rr() < 0.7) {                                 // a pit or two in the face
        const px0 = x0 + 2 + Math.floor(rr() * Math.max(1, x1 - x0 - 4)), py0 = y0 + 2 + Math.floor(rr() * Math.max(1, y1 - y0 - 4));
        pt.set(px0, py0, palette[1]);
      }
    }
    return pt.done();
  };
  return lodTexture([level(64), level(32), c16], { repeat: true });
}

function canvasOf(N, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = N;
  draw(c.getContext('2d'));
  return c;
}

// Plank grain, for the bank beams and the Woodsman's timber.
export function woodTexture(seed = 11, palette = PALETTE.wood) {
  return canvasTexture(16, 16, (g, w, h) => {
    const r = rng(seed);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const band = Math.floor((y + Math.sin(x * 0.7 + seed) * 0.8) / 4);
      let k = 2 + (band % 2) + (r() < 0.15 ? 1 : 0);
      if ((y + 1) % 4 === 0 && r() < 0.8) k = 1;
      px(g, x, y, palette[Math.min(4, k)]);
    }
    px(g, 3 + Math.floor(r() * 10), 5 + Math.floor(r() * 6), palette[0]);
  }, { repeat: true });
}

// A 4-step light ramp for toon shading.
export function toonRamp(steps = [0.32, 0.55, 0.8, 1.0]) {
  const data = new Uint8Array(steps.length * 4);
  steps.forEach((v, i) => { data.set([v * 255, v * 255, v * 255, 255], i * 4); });
  const t = new THREE.DataTexture(data, steps.length, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

// Draws text with a pixel font onto a canvas texture (coordinates on the board).
export function labelTexture(text, { color = '#f4e6c4', shadow = '#2a1a0e', size = 10 } = {}) {
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  const font = `${size}px "Pixelify Sans", monospace`;
  g.font = font;
  const w = Math.ceil(g.measureText(text).width) + 4, h = size + 4;
  c.width = w; c.height = h;
  g.font = font; g.textBaseline = 'top';
  g.fillStyle = shadow; g.fillText(text, 2, 3);
  g.fillStyle = color; g.fillText(text, 2, 1);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  return { texture: t, w, h };
}
