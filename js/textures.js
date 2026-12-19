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

// Top of a basalt column: a hexagon (vertices left and right) with a lit upper rim and a shaded lower rim.
export function basaltTopTexture(seed = 3) {
  const P = PALETTE.stone, r = rng(seed);
  const tone = new Float32Array(256), crack = [], moss = [];
  const c16 = painter(16);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const u = (x + 0.5) / 16 - 0.5, v = (y + 0.5) / 16 - 0.5;   // v grows downwards (towards the camera)
    const d = hexD(u, v);
    let k = 2 + (r() < 0.32 ? (r() < 0.5 ? -1 : 1) : 0);
    tone[y * 16 + x] = k;                                       // the field the finer levels follow
    if (d > 0.40) k = v < 0.02 ? 4 : 0;                         // rim: light at the back, dark at the front
    else if (d > 0.33) k = v < 0 ? 3 : 1;
    c16.set(x, y, P[Math.max(0, Math.min(4, k))]);
  }
  // a crack or two
  let x = 4 + Math.floor(r() * 8), y = 4 + Math.floor(r() * 4);
  for (let i = 0; i < 5; i++) { crack.push([x, y]); c16.set(x, y, PALETTE.crack); x += r() < 0.5 ? 1 : 0; y += 1; }
  // moss specks near the rim
  for (let i = 0; i < 3; i++) {
    const mx = 3 + Math.floor(r() * 10), my = 11 + Math.floor(r() * 2), mc = Math.floor(r() * 3);
    moss.push([mx, my, mc]); c16.set(mx, my, PALETTE.moss[mc]);
  }
  const levels = [64, 32].map(N => basaltTopLevel(N, seed, tone, crack, moss));
  return lodTexture([...levels, c16.done()]);
}

function basaltTopLevel(N, seed, tone, crack, moss) {
  const P = PALETTE.stone, r = rng(seed * 131 + N), s = N / 16, fine = N >= 64;
  const pt = painter(N), k = new Int8Array(N * N);
  const inside = (x, y) => hexD((x + 0.5) / N - 0.5, (y + 0.5) / N - 0.5) <= 0.33;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x + 0.5) / N - 0.5, v = (y + 0.5) / N - 0.5, d = hexD(u, v);
    let t;
    if (d > 0.40) {
      t = v < 0.02 ? 4 : 0;
      if (t === 4 && d > 0.465) t = 3;                          // the arris rounds off at the very edge
      if (r() < (fine ? 0.07 : 0.04)) t += t === 4 ? -1 : 1;    // chips along the rim
    } else if (d > 0.33) {
      t = v < 0 ? 3 : 1;
      if (r() < 0.05) t = 2;
    } else {
      // the coarse level's mottling, broken into grain
      t = Math.round(smoothTone(tone, x, y, N) + (r() - 0.5) * (fine ? 1.15 : 0.95));
      t = Math.max(1, Math.min(3, t));
      if (fine && r() < 0.012) t = 4;                           // glints of feldspar
    }
    k[y * N + x] = t;
  }
  for (let i = 0; i < N * N; i++) pt.set(i % N, (i / N) | 0, P[k[i]]);
  // the crack along the same texels as the coarse one, its far lip catching the light. Up close it is
  // two texels wide (so no row of art pixels misses it on the slanted top) and forks once.
  const w = fine ? 2 : 1;
  const line = (x0, y0, x1, y1, col, lip) => {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= steps; i++) {
      const cx = Math.round(x0 + (x1 - x0) * i / steps), cy = Math.round(y0 + (y1 - y0) * i / steps);
      for (let a = 0; a < w; a++) for (let b = 0; b < w; b++) if (inside(cx + a, cy + b)) pt.set(cx + a, cy + b, col);
      if (lip && inside(cx + w, cy - 1)) pt.set(cx + w, cy - 1, P[3]);
    }
  };
  const at = ([x, y]) => [(x + 0.5) * s - w / 2 + (r() - 0.5) * s * 0.5, (y + 0.5) * s - w / 2];
  let prev = at([crack[0][0], crack[0][1] - 0.5]);
  const pts = [prev];
  for (const c of crack) { const q = at(c); line(prev[0], prev[1], q[0], q[1], PALETTE.crack, true); prev = q; pts.push(q); }
  line(prev[0], prev[1], prev[0] + (r() - 0.5) * s, prev[1] + s * 0.6, PALETTE.crack, true);
  if (fine) {
    const fork = pts[2 + Math.floor(r() * 2)], dir = r() < 0.5 ? -1 : 1;
    line(fork[0], fork[1], fork[0] + dir * s * 2, fork[1] + s * 1.1, P[0], false);
  }
  // moss: each speck grows into a little clump, lit on top and dark underneath, with strays around it
  for (const [mx, my, mc] of moss) {
    const cx = (mx + 0.5) * s, cy = (my + 0.5) * s, rad = s * (0.55 + mc * 0.12);
    for (let y = Math.floor(cy - rad - 1); y <= cy + rad + 1; y++) for (let x = Math.floor(cx - rad - 1); x <= cx + rad + 1; x++) {
      const dd = Math.hypot((x + 0.5 - cx) / rad, (y + 0.5 - cy) / (rad * 0.8));
      if (dd > 1 + (r() - 0.5) * 0.5 || hexD((x + 0.5) / N - 0.5, (y + 0.5) / N - 0.5) > 0.41) continue;   // moss creeps onto the bevel
      const shade = y + 0.5 < cy - rad * 0.3 ? 2 : y + 0.5 > cy + rad * 0.35 ? 0 : 1;
      pt.set(x, y, PALETTE.moss[shade]);
    }
    for (let i = 0; i < (fine ? 4 : 2); i++) {
      const x = Math.round(cx + (r() - 0.5) * s * 3), y = Math.round(cy + (r() - 0.5) * s * 2);
      if (inside(x, y)) pt.set(x, y, PALETTE.moss[Math.floor(r() * 3)]);
    }
  }
  return pt.done();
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
