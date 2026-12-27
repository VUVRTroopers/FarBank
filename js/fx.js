// Pixel particles: square points drawn at art resolution, so each is a crisp block of pixels. Faded
// particles are blended, not dithered: a dither pattern reads as a grid of holes at this scale.

import THREE from './three.js';

const VERT = /* glsl */`
  attribute vec3 color;
  attribute float size;
  attribute float alpha;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vColor = color;
    vAlpha = alpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = size;
  }
`;
const FRAG = /* glsl */`
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    if (vAlpha < 0.02) discard;
    gl_FragColor = vec4(vColor, vAlpha);
  }
`;

export class Particles {
  constructor(max = 4000) {
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.size = new Float32Array(max);
    this.alpha = new Float32Array(max);
    this.age = new Float32Array(max);
    this.life = new Float32Array(max);
    this.grav = new Float32Array(max);
    this.drag = new Float32Array(max);
    this.a0 = new Float32Array(max);      // starting alpha
    this.shrink = new Float32Array(max);  // size lost over life (pixels)
    this.s0 = new Float32Array(max);
    this.flick = new Float32Array(max);   // flicker amount
    this.used = 0;
    this.cursor = 0;

    const g = this.geometry = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage);
    this.aSize = new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage);
    this.aAlpha = new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.aPos);
    g.setAttribute('color', this.aCol);
    g.setAttribute('size', this.aSize);
    g.setAttribute('alpha', this.aAlpha);
    g.setDrawRange(0, 0);
    const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, depthWrite: false, depthTest: true, transparent: true });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.points.layers.set(1);   // kept out of the outline pass
    this.points.renderOrder = 2;
    this.scale = 1;              // art-pixel size multiplier (bigger pixels → fewer of them)
    this.still = false;          // reduced motion: nothing new is thrown up (the stage lifts it for the falls, fires and smoke)
  }

  // Emit one particle. Colours are THREE.Color or hex.
  emit(x, y, z, { vx = 0, vy = 0, vz = 0, color = 0xffffff, size = 2, life = 1, gravity = 0, drag = 0, alpha = 1, shrink = 0, flicker = 0 } = {}) {
    if (this.still) return;
    let i;
    if (this.used < this.max) i = this.used++;
    else { i = this.cursor; this.cursor = (this.cursor + 1) % this.max; }
    const i3 = i * 3;
    this.pos[i3] = x; this.pos[i3 + 1] = y; this.pos[i3 + 2] = z;
    this.vel[i3] = vx; this.vel[i3 + 1] = vy; this.vel[i3 + 2] = vz;
    const c = typeof color === 'number' ? _c.setHex(color) : color;
    this.col[i3] = c.r; this.col[i3 + 1] = c.g; this.col[i3 + 2] = c.b;
    this.s0[i] = size; this.size[i] = size; this.shrink[i] = shrink;
    this.age[i] = 0; this.life[i] = life;
    this.grav[i] = gravity; this.drag[i] = drag;
    this.a0[i] = alpha; this.alpha[i] = alpha; this.flick[i] = flicker;
  }

  burst(n, x, y, z, fn) { for (let k = 0; k < n; k++) { const o = fn(k); this.emit(x + (o.dx || 0), y + (o.dy || 0), z + (o.dz || 0), o); } }

  update(dt) {
    let live = 0;
    for (let i = 0; i < this.used; i++) {
      if (this.age[i] >= this.life[i]) continue;
      this.age[i] += dt;
      const t = this.age[i] / this.life[i];
      if (t >= 1) { this.alpha[i] = 0; this.size[i] = 0; continue; }
      live++;
      const i3 = i * 3, d = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[i3] *= d; this.vel[i3 + 2] *= d;
      this.vel[i3 + 1] = this.vel[i3 + 1] * d - this.grav[i] * dt;
      this.pos[i3] += this.vel[i3] * dt;
      this.pos[i3 + 1] += this.vel[i3 + 1] * dt;
      this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      const fade = t < 0.15 ? t / 0.15 : 1 - Math.max(0, (t - 0.55) / 0.45);
      const fl = this.flick[i] ? 1 - this.flick[i] * Math.random() : 1;
      this.alpha[i] = this.a0[i] * fade * fl;
      this.size[i] = Math.max(1, Math.round((this.s0[i] - this.shrink[i] * t) * this.scale));
    }
    // Compact the tail so the draw range stays tight.
    while (this.used > 0 && this.age[this.used - 1] >= this.life[this.used - 1]) this.used--;
    if (this.cursor >= this.used) this.cursor = 0;
    this.live = live;
    this.geometry.setDrawRange(0, this.used);
    this.aPos.needsUpdate = this.aCol.needsUpdate = this.aSize.needsUpdate = this.aAlpha.needsUpdate = true;
  }

  clear() { this.used = 0; this.cursor = 0; this.geometry.setDrawRange(0, 0); }
}

const _c = new THREE.Color();
