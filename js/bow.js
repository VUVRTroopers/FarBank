// A rainbow in the spray at the foot of the upper falls, lit by the same sun as the rest of the gorge.
// It is a soft band of real colour, not a scatter of specks: drawn on an upright sheet that always
// turns to the camera (a rainbow stands opposite whoever is watching it), stretched up so that it is
// round as the camera sees it from above, and so standing clear of the cliff behind the falls rather
// than leaning back into it. Red on the outside, running to violet
// inside, with a faint second bow beyond it (colours the other way round) and a paler sky inside the
// arc, feathered into the mist at both feet and gently streaked by the falling spray.
// The hour sets its look. With the sun low in the morning or the afternoon it is at its brightest; at
// noon, with the sun high, it is fainter; at golden hour it is warm and a little dim; at dusk only the
// faintest rose. After dark there is none, except now and then a moonbow: pale, nearly white, faint.
// Called up by a hand in the falls it is drawn a band at a time, red first, from one foot over to the
// other, as the strings of the falls sound (fauna.js); touched again, its bands tremble like the strings.
// It draws on its own layer, which the outline pass leaves out, writes no depth, and takes no taps.

import THREE from './three.js';
import { clamp, lerp } from './geo.js';
import { CAMERA_ELEVATION } from './world.js';

const SQUASH = Math.cos(CAMERA_ELEVATION);   // how much shorter something upright looks from the camera

const VERT = `
varying vec2 vP;
void main() {
  vP = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAG = `
precision highp float;
varying vec2 vP;           // on the sheet, in world units: x across, y up from the foot of the bow
uniform float squash;      // an upright distance, as the camera sees it
uniform float R;           // radius to the middle of the main bow
uniform float life;        // 0..1: fading in and out
uniform float strength;    // how bright the hour makes it
uniform float pale;        // 0 = full colour .. 1 = near white (a moonbow)
uniform vec3 tint;         // the light it is made of
uniform float time;
uniform float drawn;       // seconds since the drawing began
uniform float gap;         // between one band starting and the next
uniform float shiver;      // seconds since it was last strummed

// Colour across a bow, from its inner edge (t = 0, violet) to its outer (t = 1, red), soft and a little pastel.
vec3 spectrum(float t) {
  vec3 c = vec3(
    smoothstep(0.45, 0.85, t) + smoothstep(0.16, 0.0, t) * 0.5,
    smoothstep(0.15, 0.45, t) * (1.0 - smoothstep(0.62, 0.95, t)),
    1.0 - smoothstep(0.25, 0.6, t));
  return clamp(c, 0.0, 1.0);
}

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

void main() {
  vec2 p = vec2(vP.x, vP.y * squash);          // as the camera sees it
  float r = length(p) / R, over = 1.0 - atan(p.y, p.x) / 3.14159265;     // over: 0 at the left foot .. 1 at the right
  if (p.y < 0.0 || r > 1.55) discard;
  // strummed: standing waves along it, still at the feet, every band a little out of step with the next
  r += 0.045 * exp(-shiver * 2.6) * sin(over * 15.708) * sin(shiver * 34.0 - r * 22.0);
  const float W = 0.085;                        // half the main bow's width, as a share of R
  // the main bow, and the second one beyond it, wider, fainter, colours reversed
  float t1 = clamp((r - (1.0 - W)) / (2.0 * W), 0.0, 1.0);
  float b1 = exp(-pow((r - 1.0) / (W * 0.8), 2.0));
  float r2 = 1.33, W2 = 0.11;
  float t2 = clamp(1.0 - (r - (r2 - W2)) / (2.0 * W2), 0.0, 1.0);
  float b2 = exp(-pow((r - r2) / (W2 * 0.8), 2.0)) * 0.26;
  // each band runs over from the left, its leading edge the brightest
  float go1 = (drawn - (1.0 - t1) * 6.0 * gap) / 0.6 - over, go2 = (drawn - 7.0 * gap) / 1.2 - over;
  b1 *= smoothstep(0.0, 0.06, go1) * (1.0 + 1.1 * exp(-max(go1, 0.0) * 9.0));
  b2 *= smoothstep(0.0, 0.3, go2);
  // inside the bow the sky is a little brighter
  float glow = (1.0 - smoothstep(0.55, 1.0 - W * 0.6, r)) * smoothstep(0.15, 0.6, r) * 0.07;
  vec3 col = spectrum(t1) * b1 + spectrum(t2) * b2 + vec3(0.85, 0.9, 1.0) * glow;
  col = mix(col, vec3(dot(col, vec3(0.35, 0.4, 0.25))) * 1.2, pale);
  col = mix(col, vec3(b1 + b2 + glow) * 0.9, 0.18);   // a touch of white: it is made of mist
  // the feet dissolve into the spray, and the falling spray streaks it a little
  float h = p.y / R;
  float feet = smoothstep(0.02, 0.42, h);
  float ang = atan(p.y, p.x);
  float streak = 0.72 + 0.28 * noise(vec2(ang * 9.0, h * 2.5 + time * 1.3)) + 0.12 * noise(vec2(ang * 23.0, h * 6.0 + time * 2.6)) - 0.06;
  vec3 c = col * tint * (strength * life * feet * streak);
  gl_FragColor = vec4(c, 1.0);
}`;

export class Bow {
  constructor(stage) {
    this.stage = stage;
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG,
      uniforms: {
        R: { value: 1 }, squash: { value: SQUASH }, life: { value: 0 }, strength: { value: 0.7 }, pale: { value: 0 },
        tint: { value: new THREE.Color(1, 1, 1) }, time: { value: 0 }, drawn: { value: 99 }, gap: { value: 0.1 }, shiver: { value: 99 },
      },
      transparent: true, depthWrite: false, depthTest: true, fog: false,
      // a screen blend: it lightens what is behind it, never past white, so it stays soft over foam
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.mat);
    this.mesh.layers.set(1);                   // the colour pass only: no outline, no crease
    this.mesh.frustumCulled = false;
    this.mesh.raycast = () => {};             // taps go through it to the falls
    this.mesh.visible = false;
    this.mesh.renderOrder = 5;
    stage.scene.add(this.mesh);
    this.t = 0; this.T = 0; this.hold = 0; this.at = null; this.night = false; this.byHand = false;
    this.gap = 0.1;                            // the time from one string to the next
  }

  get showing() { return this.mesh.visible; }

  // Hang a bow of radius about `r` over the water at `at` ({x, y, z}: the middle of its foot). True if
  // one shows (by night, only now and then, as a moonbow). `byHand`: drawn a band at a time.
  show(at, r = 1.25, byHand = false) {
    const w = this.stage.world;
    const night = (w.nightness || 0) > 0.9;
    if (night && Math.random() > 0.3) return false;
    if (this.showing && this.t < this.T - 2) { this.hold = Math.max(this.hold, this.t + 4); return true; }   // tapped again: it lingers
    this.at = at; this.R = r; this.night = night; this.byHand = byHand && !this.stage.reduced;
    this.t = 0; this.hold = 5.5; this.T = this.hold + 2.6;
    this.mesh.visible = true;
    this.mat.uniforms.shiver.value = 99;
    this.place();
    return true;
  }

  strum() { this.mat.uniforms.shiver.value = 0; }

  // Drops thrown off the ends of the bands as they are drawn over.
  spray(dt) {
    const u = this.mat.uniforms, fx = this.stage.fx, yaw = this.mesh.rotation.y, cx = Math.cos(yaw), cz = -Math.sin(yaw);
    for (let i = 0; i < 7; i++) {
      const over = (u.drawn.value - i * this.gap) / 0.6;
      if (over < 0.12 || over > 0.88 || Math.random() > dt * 26) continue;
      const a = Math.PI * (1 - over), r = this.R * (1 + 0.085 * (1 - (2 * (i + 0.5)) / 7)), x = Math.cos(a) * r, y = Math.sin(a) * r / SQUASH, v = 0.5;
      fx.emit(this.at.x + cx * x, this.at.y + y, this.at.z + cz * x, { vx: cx * Math.sin(a) * v, vy: -Math.cos(a) * v * 0.6 + 0.2, vz: cz * Math.sin(a) * v, color: this.night ? 0xe6ecf5 : DROPS[i], size: 1, life: 0.55, gravity: 1.6, alpha: 0.9 });
    }
  }

  // Stand the sheet upright at the foot point, turned to the camera: its own coordinates run across and
  // up from the foot of the bow, in world units, which is what the shader draws by.
  place() {
    const R = this.R, ext = R * 1.6;
    this.mesh.geometry.dispose();
    const g = new THREE.PlaneGeometry(ext * 2, ext / SQUASH, 1, 1);
    g.translate(0, ext / SQUASH / 2, 0);
    this.mesh.geometry = g;
    this.mesh.position.set(this.at.x, this.at.y, this.at.z);
    this.turn();
    this.mat.uniforms.R.value = R;
  }
  turn() { const st = this.stage; this.mesh.rotation.set(0, st.camYaw ?? st.yaw ?? 0, 0); }

  update(dt) {
    if (!this.mesh.visible) return;
    this.t += dt;
    const u = this.mat.uniforms, t = this.t;
    if (t >= this.T) { this.mesh.visible = false; return; }
    u.drawn.value = this.byHand ? t : 99; u.gap.value = this.gap; u.shiver.value += dt;
    if (this.byHand && t < 1.6) this.spray(dt);
    const fadeIn = clamp(t / (this.byHand ? 0.15 : 1.4), 0, 1), fadeOut = clamp((this.hold + 2.6 - t) / 2.6, 0, 1);
    this.T = this.hold + 2.6;
    u.life.value = fadeIn * fadeIn * (3 - 2 * fadeIn) * fadeOut * fadeOut * (3 - 2 * fadeOut);
    u.time.value += dt;
    this.turn();
    // the light it is made of, from the hour
    const w = this.stage.world, tod = w.tod, night = w.nightness || 0;
    const s = tod.sun, elev = s[1] / Math.hypot(s[0], s[1], s[2]);
    if (this.night) {
      u.tint.value.setHex(tod.sunColor).lerp(WHITE, 0.6);
      u.strength.value = 0.32;
      u.pale.value = 0.85;
    } else {
      u.tint.value.setHex(tod.sunColor).lerp(WHITE, lerp(0.35, 0.1, night));
      u.strength.value = (tod.sunI / 2.9) * (1.25 - 0.7 * elev) * (1 - 0.55 * night);
      u.pale.value = 0.1 + 0.5 * night;
    }
  }

  hide() { this.mesh.visible = false; this.t = this.T = 0; }
}

export const BOW_SQUASH = SQUASH;

const WHITE = new THREE.Color(1, 1, 1);
const DROPS = [0xffb0a4, 0xffcf9a, 0xfff0a8, 0xc2f0b4, 0xa8ecee, 0xb0c8ff, 0xd8bcff];
