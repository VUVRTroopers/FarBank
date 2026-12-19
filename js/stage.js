// The stage: one Three.js scene holding the diorama, the board, the particles and the two builders,
// seen through an orthographic camera fitted between the HUD panels and drawn as pixel art.

import THREE from './three.js';
import { PixelRenderer } from './pixel.js';
import { World, CAMERA_ELEVATION, PORTRAIT_YAW } from './world.js';
import { Board3D } from './board.js';
import { Particles } from './fx.js';
import { Cast } from './characters.js';

const DIST = 60;                                   // camera distance from the board centre
export const PIXEL_TARGETS = { chunky: 13, medium: 17, fine: 23 };   // art pixels per cell

export class Stage {
  constructor(canvas, sound) {
    this.canvas = canvas;
    this.pr = new PixelRenderer(canvas);
    this.scene = new THREE.Scene();
    this.fx = new Particles(4000);
    this.scene.add(this.fx.points);
    this.world = new World(this.scene, this.fx);
    this.board = new Board3D(this.scene, this.world, this.fx, (name, opts) => sound && sound.play(name, opts));
    this.cast = new Cast(this.scene, this.world, this.fx);
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 170);
    this.camera.layers.enable(1);
    this.world.setCameraDistance(DIST);
    this.yaw = 0;
    this.yawMode = 'auto';
    this.pxTarget = PIXEL_TARGETS.medium;
    this.insets = { top: 0, right: 0, bottom: 0, left: 0 };
    this.cssW = 1; this.cssH = 1; this.dpr = 1;
    this.s = 0.05;
    this.shake = 0;
    this.reduced = false;
    this.labelsOn = false;
    this.n = 0;
  }

  build(n) {
    this.n = n;
    this.world.build(n);
    this.board.build(n);
    this.setYaw(this.yaw);                         // also places the camera, which layout() only moves on a turn
    this.cast.place();
    this.layout();
  }

  // Size the view and the space the HUD leaves for the board. With `smooth`, the camera eases
  // to its new framing (when a panel opens or closes) instead of jumping.
  fit(cssW, cssH, dpr, insets, smooth = false) {
    this.cssW = Math.max(1, cssW); this.cssH = Math.max(1, cssH); this.dpr = dpr || 1;
    if (insets) this.insets = { ...this.insets, ...insets };
    this.layout(smooth);
  }

  // The board's footprint on screen (view units) when the camera is turned by yaw.
  extent(yaw) {
    const n = this.n, L = this.board.layout;
    const el = CAMERA_ELEVATION, cy = Math.cos(yaw), sy = Math.sin(yaw), se = Math.sin(el), ce = Math.cos(el);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    const corners = [L.pos(0, 0), L.pos(0, n - 1), L.pos(n - 1, n - 1), L.pos(n - 1, 0)];
    for (const p of corners) {
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2, m = 0.98;
        const x = p.x + Math.cos(a) * m, z = p.z + Math.sin(a) * m;
        for (const y of [-0.15, 0.7]) {
          const vx = x * cy - z * sy;
          const vy = y * ce - (x * sy + z * cy) * se;
          x0 = Math.min(x0, vx); x1 = Math.max(x1, vx); y0 = Math.min(y0, vy); y1 = Math.max(y1, vy);
        }
      }
    }
    return { w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
  }

  // Fit the board in the space the HUD leaves, picking whichever camera turn gives bigger cells.
  layout(smooth = false) {
    if (!this.n) return;
    const W = this.cssW, H = this.cssH, dpr = this.dpr, ins = this.insets;
    const availW = Math.max(60, W - ins.left - ins.right), availH = Math.max(60, H - ins.top - ins.bottom);
    const fit = yaw => { const e = this.extent(yaw); return { yaw, e, s: Math.max(e.w / availW, e.h / availH) }; };
    const land = fit(0), tall = fit(PORTRAIT_YAW);
    // Prefer the composed (landscape) view unless turning gives clearly bigger cells. While a panel
    // squeezes the board for a moment (smooth changes), keep the current turn.
    const auto = this.yawMode === 'auto' && tall.s < land.s / 1.18 ? tall : land;
    const pick = smooth && this.view ? (this.yaw === PORTRAIT_YAW ? tall : land) : auto;
    const turned = pick.yaw !== this.yaw;
    if (turned) this.setYaw(pick.yaw);
    const s = pick.s * 1.02;
    // The art-pixel size follows the board's natural fit, so easing the view never changes it.
    const P = Math.max(1, Math.round(dpr / ((smooth && this.view ? this.view.s0 : s) * this.pxTarget)));
    this.pr.setSize(W, H, dpr, P);
    const e = pick.e, cx = ins.left + availW / 2, cy = ins.top + availH / 2;
    const to = { s, x: e.cx - cx * s, y: e.cy - (H - cy) * s, s0: smooth && this.view ? this.view.s0 : s };
    if (smooth && !turned && this.view && !this.reduced) this.viewTween = { from: { ...this.view }, to, t: 0, dur: 0.65 };
    else { this.viewTween = null; this.view = to; }
    this.applyView();
  }

  applyView() {
    const v = this.view, cam = this.camera, P = this.pr.pixel, dpr = this.dpr;
    this.s = v.s;
    cam.left = v.x; cam.right = v.x + (this.pr.artW * P / dpr) * v.s;
    cam.bottom = v.y; cam.top = v.y + (this.pr.artH * P / dpr) * v.s;
    cam.updateProjectionMatrix();
    this.unitsPerArtPixel = v.s * P / dpr;
    if (!this.viewTween) this.board.showLabels(this.labelsOn, this.unitsPerArtPixel);
  }

  setYaw(yaw) {
    this.yaw = yaw;
    const el = CAMERA_ELEVATION;
    this.camera.position.set(DIST * Math.cos(el) * Math.sin(yaw), DIST * Math.sin(el), DIST * Math.cos(el) * Math.cos(yaw));
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateMatrixWorld();
    this.world.yaw = yaw;
    this.board.setYaw(yaw);
  }

  showLabels(on) {
    this.labelsOn = on;
    this.board.showLabels(on, this.unitsPerArtPixel || 0.05);
  }

  // Ground point under a screen position (CSS px from the canvas's top left), on the plane y = h.
  groundAt(px, py, h = 0) {
    const cam = this.camera, s = this.s;
    const vx = cam.left + px * s, vy = cam.bottom + (this.cssH - py) * s;
    const e = cam.matrixWorld.elements;
    const ox = e[12] + e[0] * vx + e[4] * vy, oy = e[13] + e[1] * vx + e[5] * vy, oz = e[14] + e[2] * vx + e[6] * vy;
    const dx = -e[8], dy = -e[9], dz = -e[10];
    const t = (h - oy) / dy;
    return { x: ox + dx * t, z: oz + dz * t };
  }

  cellAt(px, py) {
    if (!this.n) return -1;
    const p = this.groundAt(px, py, 0.03);
    return this.board.layout.cellAt(p.x, p.z);
  }

  // Screen position (CSS px) of a world point.
  toScreen(x, y, z) {
    const cam = this.camera, s = this.s;
    const v = new THREE.Vector3(x, y, z).applyMatrix4(cam.matrixWorldInverse);
    return { x: (v.x - cam.left) / s, y: this.cssH - (v.y - cam.bottom) / s };
  }

  frame(dt, time) {
    if (this.viewTween) {
      const vt = this.viewTween;
      vt.t += dt;
      const k = vt.t >= vt.dur ? 1 : 1 - Math.pow(1 - vt.t / vt.dur, 3);
      const a = vt.from, b = vt.to;
      this.view = k >= 1 ? b : { s: a.s + (b.s - a.s) * k, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, s0: b.s0 };
      if (k >= 1) this.viewTween = null;
      this.applyView();
    }
    this.world.update(dt, this.camera);
    this.board.reduced = this.reduced;
    this.board.update(dt, time);
    this.cast.update(dt, this.reduced, this.yaw);
    this.fx.update(dt);
    const g = this.world.tod.grade;
    this.pr.post.uniforms.grade.value.set(g[0], g[1], g[2]);
    // camera shake, in whole art pixels
    const sh = Math.max(this.board.shake || 0, this.shake);
    this.board.shake = (this.board.shake || 0) * Math.exp(-dt * 14);
    this.shake *= Math.exp(-dt * 14);
    let ox = 0, oy = 0;
    if (sh > 0.02 && !this.reduced) {
      ox = Math.round((Math.random() - 0.5) * sh * 16) / this.pr.artW;
      oy = Math.round((Math.random() - 0.5) * sh * 16) / this.pr.artH;
    }
    this.pr.render(this.scene, this.camera, { offsetX: ox, offsetY: oy });
  }
}
