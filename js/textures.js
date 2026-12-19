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

// Top of a basalt column: a hexagon (vertices left and right) with a lit upper rim and a shaded lower rim.
export function basaltTopTexture(seed = 3) {
  return canvasTexture(16, 16, (g, w, h) => {
    const r = rng(seed);
    const P = PALETTE.stone;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w - 0.5, v = (y + 0.5) / h - 0.5;   // v grows downwards (towards the camera)
      // hex with vertices at ±u: flats face up/down and the four diagonals
      const d = Math.max(Math.abs(v) * 1.1547, Math.abs(u * 0.866 + v * 0.5) * 1.1547, Math.abs(u * 0.866 - v * 0.5) * 1.1547);
      let k = 2 + (r() < 0.32 ? (r() < 0.5 ? -1 : 1) : 0);
      if (d > 0.40) k = v < 0.02 ? 4 : 0;            // rim: light at the back, dark at the front
      else if (d > 0.33) k = v < 0 ? 3 : 1;
      px(g, x, y, P[Math.max(0, Math.min(4, k))]);
    }
    // a crack or two
    let x = 4 + Math.floor(r() * 8), y = 4 + Math.floor(r() * 4);
    for (let i = 0; i < 5; i++) { px(g, x, y, PALETTE.crack); x += r() < 0.5 ? 1 : 0; y += 1; }
    // moss specks near the rim
    for (let i = 0; i < 3; i++) px(g, 3 + Math.floor(r() * 10), 11 + Math.floor(r() * 2), PALETTE.moss[Math.floor(r() * 3)]);
  });
}

// Side of a basalt column: vertical joints. Repeats; v is in world units.
export function basaltSideTexture(seed = 5) {
  return canvasTexture(16, 16, (g, w, h) => {
    const r = rng(seed), P = PALETTE.side;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let k = 1 + (r() < 0.25 ? 1 : 0) + (r() < 0.08 ? 1 : 0);
      if (x % 8 === 0) k = 0;              // joint between facets
      if (x % 8 === 1) k = 3;
      if (y % 11 === 0 && x % 8 > 1 && r() < 0.6) k = 0;  // horizontal cracks
      px(g, x, y, P[k]);
    }
  }, { repeat: true });
}

// Cut stone for walls and parapets.
export function masonryTexture(seed = 9, palette = PALETTE.slate) {
  return canvasTexture(16, 16, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = palette[0]; g.fillRect(0, 0, w, h);
    const rows = [0, 5, 10, 16];
    for (let i = 0; i < 3; i++) {
      const y0 = rows[i], y1 = rows[i + 1] - 1;
      let x = i % 2 ? -3 : 0;
      while (x < w) {
        const bw = 5 + Math.floor(r() * 4);
        const tone = 2 + Math.floor(r() * 2);
        g.fillStyle = palette[tone]; g.fillRect(x + 1, y0, bw - 1, y1 - y0);
        g.fillStyle = palette[4]; g.fillRect(x + 1, y0, bw - 1, 1);
        g.fillStyle = palette[1]; g.fillRect(x + 1, y1 - 1, bw - 1, 1);
        x += bw;
      }
    }
  }, { repeat: true });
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
