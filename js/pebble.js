// What a tap on the water does: a pebble goes skipping across it. The first touch is where the tap
// landed; then it hops on away from whoever threw it, lower and quicker each time, ringing up the
// game's scale as it goes, and slips under. One throw in a good many runs on and on.
// The rings are drawn as rings: one fine line of light a pixel wide, spreading, breaking up and gone,
// each a little squat because the camera looks down on the water at a slant. All of them are one draw.

import THREE from './three.js';
import { part, box } from './geo.js';

const TAU = Math.PI * 2, MOST = 48, STONES = 4;
const rand = (a, b) => a + Math.random() * (b - a);
const _m = new THREE.Matrix4(), _none = new THREE.Matrix4().makeScale(0, 0, 0), _c = new THREE.Color();

const VERT = `
varying vec2 vP; varying vec3 vK; varying float vR;
void main() {
  vP = position.xz * 2.0;
  vR = instanceMatrix[0][0] * 0.5;
  vK = instanceColor;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}`;
const FRAG = `
varying vec2 vP; varying vec3 vK; varying float vR;     // vK: strength, seed, how far it has broken up
uniform float px; uniform vec3 light;
void main() {
  float r = length(vP), line = px / max(vR, 0.001);
  float a = 1.0 - smoothstep(line * 0.5, line * 1.1, abs(r - (1.0 - line * 1.2)));
  // a second, fainter ring runs inside the first
  a += 0.5 * (1.0 - smoothstep(line * 0.4, line, abs(r - 0.58))) * step(4.0 * px, vR);
  // as it goes it breaks into arcs
  float t = atan(vP.y, vP.x), gap = 0.5 + 0.5 * sin(t * 3.0 + vK.y * 40.0) * sin(t * 5.0 - vK.y * 23.0);
  a *= smoothstep(vK.z - 0.12, vK.z + 0.12, gap + 0.14);
  if (a * vK.x < 0.02) discard;
  gl_FragColor = vec4(light, a * vK.x);
}`;

export class Pebbles {
  constructor(stage) {
    this.stage = stage;
    const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2);
    this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { px: { value: 0.03 }, light: { value: new THREE.Color(0xeaf6f7) } }, transparent: true, depthWrite: false, fog: false });
    const m = this.rings = new THREE.InstancedMesh(g, this.mat, MOST);
    m.setColorAt(0, _c.setRGB(0, 0, 0));
    m.layers.set(1);                          // the colour pass only: no outline
    m.frustumCulled = false; m.raycast = () => {}; m.count = 0; m.renderOrder = 4;
    stage.scene.add(m);
    this.live = [];                           // rings on the water
    this.stones = [];                         // pebbles in the air
    const stone = part(box(0.052, 0.018, 0.044), { color: 0xffffff });
    this.pool = Array.from({ length: STONES }, () => { const s = new THREE.Mesh(stone, stage.fauna.mat); s.visible = false; s.castShadow = false; s.raycast = () => {}; stage.scene.add(s); return s; });
  }

  clear() { this.live = []; this.stones = []; for (const s of this.pool) s.visible = false; this.rings.count = 0; }

  // A ring on the water at (x, y, z), spreading to about `size` across.
  ring(x, y, z, size = 0.6, { life = 1.5, strength = 0.75, delay = 0 } = {}) {
    if (this.live.length >= MOST) this.live.shift();
    this.live.push({ x, y: y + 0.012, z, size, life, strength, t: -delay, seed: Math.random() });
  }

  sound(name, x, y, z, o = {}) { this.stage.fauna.sound(name, { ...o, tap: true, pan: this.stage.fauna.pan(x, y, z) }); }

  // Throw one at p. True if there is a stone on its way (false: just the one touch).
  throw(p) {
    const st = this.stage, F = st.fauna, y = p.y, from = Math.floor(rand(0, 3));
    this.touch(p.x, y, p.z, 0, from);
    if (st.reduced || this.stones.length >= STONES) return false;
    // how well it was thrown
    const u = Math.random(), want = u < 0.16 ? 1 : u < 0.4 ? 2 : u < 0.66 ? 3 : u < 0.84 ? 4 : u < 0.95 ? 5 : 8;
    // away from the player, by whichever line runs on over open water longest
    const cam = F.cameraDir(), a0 = Math.atan2(-cam.x, -cam.z), wet = F.openWater(y);
    let best = null;
    for (let k = 0; k < 11; k++) {
      const a = a0 + (k ? (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.2 : 0) + rand(-0.08, 0.08), hops = [];
      let x = p.x, z = p.z, d = rand(0.55, 0.75);
      for (let i = 0; i < want; i++) {
        const nx = x + Math.sin(a) * d, nz = z + Math.cos(a) * d;
        if (!wet(nx, nz) || !wet((x + nx) / 2, (z + nz) / 2)) break;
        hops.push({ x0: x, z0: z, x1: nx, z1: nz, d }); x = nx; z = nz; d *= 0.78;
      }
      if (hops.length > (best ? best.length : 0)) best = hops;
      if (best && best.length === want) break;
    }
    if (!best) return false;
    const m = this.pool.find(s => !s.visible);
    if (!m) return false;
    m.visible = true; m.material = F.mat; m.position.set(p.x, y, p.z);
    this.stones.push({ m, hops: best, k: 0, t: 0, y, from, spin: rand(14, 22), yaw: rand(0, TAU) });
    return true;
  }

  // It touches: a ring, a few drops thrown on ahead, and its note.
  touch(x, y, z, k, from, dir = null) {
    const v = 1 / (1 + k * 0.22);
    this.ring(x, y, z, 0.85 * v + 0.15, { strength: 0.85 });
    this.ring(x, y, z, 0.5 * v + 0.1, { delay: 0.16, strength: 0.5 });
    for (let i = 0; i < Math.round(7 * v); i++) {
      const a = dir == null ? rand(0, TAU) : dir + rand(-0.8, 0.8), r = rand(0.15, 0.5) * v;
      this.stage.fx.emit(x, y + 0.02, z, { vx: Math.sin(a) * r, vy: rand(0.7, 1.4) * v, vz: Math.cos(a) * r, color: Math.random() < 0.6 ? 0xf4fbfc : 0xcfe8ee, size: 1, life: rand(0.35, 0.6), gravity: 4.4, alpha: 0.95 });
    }
    this.sound('skip', x, y, z, { k, from });
  }

  update(dt) {
    const st = this.stage;
    for (const s of [...this.stones]) {
      const h = s.hops[s.k], T = 0.16 + 0.24 * h.d;
      s.t += dt;
      const u = Math.min(1, s.t / T);
      s.m.position.set(h.x0 + (h.x1 - h.x0) * u, s.y + 0.02 + 0.3 * h.d * 4 * u * (1 - u), h.z0 + (h.z1 - h.z0) * u);
      s.yaw += dt * s.spin; s.m.rotation.set(0.16, s.yaw, 0); s.m.scale.setScalar(st.fauna.minScale(0.05, 2));
      if (u < 1) continue;
      s.k++; s.t = 0;
      const a = Math.atan2(h.x1 - h.x0, h.z1 - h.z0);
      if (s.k < s.hops.length) { this.touch(h.x1, s.y, h.z1, s.k, s.from, a); st.fauna.stoneNear(h.x1, h.z1); continue; }
      // and under
      this.ring(h.x1, s.y, h.z1, 0.5, { strength: 0.8 }); this.ring(h.x1, s.y, h.z1, 0.32, { delay: 0.22, strength: 0.6 });
      this.sound('sink', h.x1, s.y, h.z1, { from: s.from });
      s.m.visible = false; this.stones.splice(this.stones.indexOf(s), 1);
      st.fauna.stoneNear(h.x1, h.z1, true);
    }
    const m = this.rings;
    let n = 0;
    this.live = this.live.filter(r => (r.t += dt) < r.life);
    for (const r of this.live) {
      if (r.t < 0) continue;
      const u = r.t / r.life, R = r.size * (1 - (1 - u) * (1 - u)) + 0.04;
      m.setMatrixAt(n, _m.makeScale(R, 1, R).setPosition(r.x, r.y, r.z));
      m.setColorAt(n, _c.setRGB(r.strength * (1 - u) ** 0.8, r.seed, 1.1 * u * u));
      n++;
    }
    if (n || m.count) { m.count = n; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
    if (n) {
      this.mat.uniforms.px.value = 1 / (st.board.artCloseness || st.board.closeness || 17);
      this.mat.uniforms.light.value.setHex(0xeaf6f7).multiplyScalar(1 - 0.35 * (st.world.nightness || 0));
    }
  }
}
