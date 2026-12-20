// Geometry kit: board layout maths, a few primitive builders, and merging of painted parts
// into single meshes (one draw call per prop).

import THREE from './three.js';

export const SQ3 = Math.sqrt(3);
export const HEX_R = 1 / SQ3;          // circumradius of a cell (neighbours are 1 apart)

// Where things are on the board. Cell (r, c) sits at c·u + r·v around the centre, with
// u = (√3/2, -1/2) and v = (√3/2, 1/2) on the ground plane (x right, z towards the camera).
export class Layout {
  constructor(n) { this.n = n; this.half = (n - 1) / 2; }
  pos(r, c) { const a = c - this.half, b = r - this.half; return { x: (a + b) * SQ3 / 2, z: (b - a) / 2 }; }
  posOf(i) { return this.pos(Math.floor(i / this.n), i % this.n); }
  // Fractional lattice coordinates of a ground point.
  lattice(x, z) { const s = x / SQ3; return { c: s - z + this.half, r: s + z + this.half }; }
  // Lattice coordinates (fractional r, c) to world.
  toWorld(r, c) { return this.pos(r, c); }
  // Nearest cell to a ground point, or -1 if it's off the board.
  cellAt(x, z) {
    const { c, r } = this.lattice(x, z);
    let q = c, rr = r, s = -q - rr;
    let rq = Math.round(q), r2 = Math.round(rr), rs = Math.round(s);
    const dq = Math.abs(rq - q), dr = Math.abs(r2 - rr), ds = Math.abs(rs - s);
    if (dq > dr && dq > ds) rq = -r2 - rs; else if (dr > ds) r2 = -rq - rs;
    if (rq < 0 || r2 < 0 || rq >= this.n || r2 >= this.n) return -1;
    return r2 * this.n + rq;
  }
  // Unit vector on the ground from cell centre a to cell centre b.
  dir(a, b) { const p = this.posOf(a), q = this.posOf(b); const dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz) || 1; return { x: dx / l, z: dz / l }; }
}

// A hexagonal prism with vertices at ±x, top at y = 0, reaching down to y = -h.
// Group 0 is the top (planar uv), group 1 the sides (uv in world units, for repeating textures).
export function hexPrism(R, h, sideTexelsPerUnit = 1) {
  const pos = [], nor = [], uv = [];
  const ang = k => (k * Math.PI) / 3;
  const P = k => [Math.cos(ang(k)) * R, Math.sin(ang(k)) * R];
  for (let k = 0; k < 6; k++) {           // top fan (counter-clockwise seen from above)
    const [x1, z1] = P(k), [x2, z2] = P(k + 1);
    pos.push(0, 0, 0, x2, 0, z2, x1, 0, z1);
    for (let i = 0; i < 3; i++) nor.push(0, 1, 0);
    uv.push(0.5, 0.5, x2 / (2 * R) + 0.5, z2 / (2 * R) + 0.5, x1 / (2 * R) + 0.5, z1 / (2 * R) + 0.5);
  }
  const topCount = pos.length / 3;
  const side = 2 * R * Math.sin(Math.PI / 6) * 2 * sideTexelsPerUnit; // edge length = R
  for (let k = 0; k < 6; k++) {
    const [x1, z1] = P(k), [x2, z2] = P(k + 1);
    const nx = Math.cos(ang(k) + Math.PI / 6), nz = Math.sin(ang(k) + Math.PI / 6);
    const u0 = k * side * 0.5, u1 = u0 + side * 0.5, v0 = 0, v1 = h * sideTexelsPerUnit;
    pos.push(x1, 0, z1, x2, 0, z2, x2, -h, z2, x1, 0, z1, x2, -h, z2, x1, -h, z1);
    for (let i = 0; i < 6; i++) nor.push(nx, 0, nz);
    uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.addGroup(0, topCount, 0);
  g.addGroup(topCount, pos.length / 3 - topCount, 1);
  return g;
}

// ---- Painted parts --------------------------------------------------------------------------------

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();

// Bake a transform and a flat colour into a primitive; returns a non-indexed geometry.
export function part(geometry, { color = 0xffffff, at = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], jitter = 0, seed = 1 } = {}) {
  let g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  _e.set(rot[0], rot[1], rot[2]);
  _q.setFromEuler(_e);
  _s.set(...(Array.isArray(scale) ? scale : [scale, scale, scale]));
  _p.set(at[0], at[1], at[2]);
  _m.compose(_p, _q, _s);
  g.applyMatrix4(_m);
  if (jitter) {
    // nudge shared corners the same way so the shape stays closed
    const a = g.attributes.position;
    const h = (x, y, z) => { const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed * 19.3) * 43758.5453; return v - Math.floor(v) - 0.5; };
    for (let i = 0; i < a.count; i++) {
      const x = a.getX(i), y = a.getY(i), z = a.getZ(i);
      a.setXYZ(i, x + h(x, y, z) * jitter, y + h(y, z, x) * jitter, z + h(z, x, y) * jitter);
    }
  }
  g.computeVertexNormals();
  const c = new THREE.Color(color);
  const cols = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < cols.length; i += 3) { cols[i] = c.r; cols[i + 1] = c.g; cols[i + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  return g;
}

// Concatenate non-indexed geometries that share position/normal/color/uv.
export function merge(parts) {
  let n = 0;
  for (const p of parts) n += p.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  let o = 0;
  for (const p of parts) {
    const c = p.attributes.position.count;
    pos.set(p.attributes.position.array, o * 3);
    nor.set(p.attributes.normal.array, o * 3);
    col.set(p.attributes.color.array, o * 3);
    if (p.attributes.uv) uv.set(p.attributes.uv.array, o * 2);
    o += c;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

// A flat-coloured convex slab from an outline (x, z pairs, either winding), y0 to y1, ready for merge().
// The outline is turned clockwise as seen from above (x right, z towards the viewer), so that the top
// and every side face outwards.
export function slab(poly, y0, y1, top, side = top) {
  let area = 0;
  for (let i = 0; i < poly.length; i++) { const [ax, az] = poly[i], [bx, bz] = poly[(i + 1) % poly.length]; area += ax * bz - bx * az; }
  const P = area > 0 ? poly.slice().reverse() : poly;
  const pos = [], col = [];
  const cTop = new THREE.Color(top), cSide = new THREE.Color(side);
  const push = (c, ...v) => { for (let i = 0; i < v.length; i += 3) { pos.push(v[i], v[i + 1], v[i + 2]); col.push(c.r, c.g, c.b); } };
  for (let i = 1; i + 1 < P.length; i++) {
    const [ax, az] = P[0], [bx, bz] = P[i], [cx, cz] = P[i + 1];
    push(cTop, ax, y1, az, bx, y1, bz, cx, y1, cz);
  }
  for (let i = 0; i < P.length; i++) {
    const [ax, az] = P[i], [bx, bz] = P[(i + 1) % P.length];
    push(cSide, ax, y1, az, ax, y0, az, bx, y0, bz, ax, y1, az, bx, y0, bz, bx, y1, bz);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  g.computeVertexNormals();
  return g;
}

// Keep the part of a convex outline where nx·x + nz·z <= c.
export function clip(poly, nx, nz, c) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const da = nx * a[0] + nz * a[1] - c, db = nx * b[0] + nz * b[1] - c;
    if (da <= 0) out.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}

// Area and centroid of an outline.
export function centroid(poly) {
  let a = 0, x = 0, z = 0;
  for (let i = 0; i < poly.length; i++) {
    const [ax, az] = poly[i], [bx, bz] = poly[(i + 1) % poly.length], w = ax * bz - bx * az;
    a += w; x += (ax + bx) * w; z += (az + bz) * w;
  }
  return a ? { area: Math.abs(a / 2), x: x / (3 * a), z: z / (3 * a) } : { area: 0, x: poly[0][0], z: poly[0][1] };
}

// Primitive shortcuts (all unit-ish, positioned by part()).
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cyl = (rt, rb, h, seg = 6) => new THREE.CylinderGeometry(rt, rb, h, seg);
export const cone = (r, h, seg = 6) => new THREE.ConeGeometry(r, h, seg);
export const ico = (r, detail = 0) => new THREE.IcosahedronGeometry(r, detail);
export const dodeca = r => new THREE.DodecahedronGeometry(r, 0);

// ---- Noise ----------------------------------------------------------------------------------------

function hash2(x, y, seed) {
  const s = Math.sin(x * 127.1 + y * 311.7 + seed * 53.3) * 43758.5453123;
  return s - Math.floor(s);
}
export function noise2(x, y, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed), c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, seed = 0, oct = 4) {
  let s = 0, amp = 0.5, f = 1, tot = 0;
  for (let i = 0; i < oct; i++) { s += amp * noise2(x * f, y * f, seed + i * 17); tot += amp; amp *= 0.5; f *= 2.03; }
  return s / tot;
}
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
