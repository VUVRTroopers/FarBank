// The two builders, as little blocky figures in the diorama. Between moves they work at their camps
// (the Woodsman splits logs, the Mason dresses stone); whoever is to move stops and looks at the board.
// When a game is won, the winner walks their chain from one goal edge to the other and celebrates.

import THREE from './three.js';
import { part, merge, box, lerp, clamp } from './geo.js';

const LOOK = {
  wood: {
    hat: 0xc8382c, band: 0x8f2219, pom: 0xf1e3c6, skin: 0xf2bd8d, beard: 0x7a4422, brow: 0x55301a,
    shirt: 0xc0392b, stripe: 0x62201b, legs: 0x3e3a54, boots: 0x2a1a10, handle: 0xa87445, metal: 0xc9d2d8,
  },
  stone: {
    hat: 0x3a6db5, band: 0x234a85, pom: 0xece8e0, skin: 0xf2bd8d, beard: 0xe6e2da, brow: 0xb9b3a8,
    shirt: 0x34425e, stripe: 0x222b3d, legs: 0x5f686e, boots: 0x2a1a10, handle: 0x7a5a3a, metal: 0x9aa4ab, apron: 0x8a6a48,
  },
};

const SCALE = 1.2;
const TAU = Math.PI * 2;

function figureParts(kind) {
  const L = LOOK[kind];
  const g = {};
  // Legs hang from the hip pivot.
  const leg = merge([
    part(box(0.085, 0.15, 0.095), { color: L.legs, at: [0, -0.075, 0] }),
    part(box(0.095, 0.05, 0.12), { color: L.boots, at: [0, -0.16, 0.012] }),
  ]);
  g.leg = leg;
  // Torso from the hips up.
  const torso = [
    part(box(0.22, 0.2, 0.13), { color: L.shirt, at: [0, 0.1, 0] }),
    part(box(0.225, 0.035, 0.135), { color: L.stripe, at: [0, 0.03, 0] }),
  ];
  if (kind === 'wood') {
    // plaid: dark bands across and down
    torso.push(part(box(0.225, 0.025, 0.135), { color: L.stripe, at: [0, 0.12, 0] }));
    torso.push(part(box(0.03, 0.2, 0.135), { color: L.stripe, at: [-0.05, 0.1, 0] }));
    torso.push(part(box(0.03, 0.2, 0.135), { color: L.stripe, at: [0.06, 0.1, 0] }));
    // braces
    torso.push(part(box(0.025, 0.2, 0.14), { color: 0x3a2412, at: [-0.075, 0.1, 0] }));
    torso.push(part(box(0.025, 0.2, 0.14), { color: 0x3a2412, at: [0.075, 0.1, 0] }));
  } else {
    torso.push(part(box(0.16, 0.17, 0.02), { color: L.apron, at: [0, 0.075, 0.07] }));
    torso.push(part(box(0.22, 0.04, 0.14), { color: L.stripe, at: [0, 0.19, 0] }));
  }
  g.torso = merge(torso);
  // Arms hang from the shoulder pivot.
  g.arm = merge([
    part(box(0.07, 0.16, 0.08), { color: L.shirt, at: [0, -0.07, 0] }),
    part(box(0.065, 0.045, 0.07), { color: L.skin, at: [0, -0.17, 0] }),
  ]);
  // Head with hat and beard; the face looks along +z.
  const head = [
    part(box(0.17, 0.16, 0.16), { color: L.skin, at: [0, 0.08, 0] }),
    part(box(0.18, 0.06, 0.17), { color: L.band, at: [0, 0.17, 0] }),
    part(box(0.16, 0.06, 0.15), { color: L.hat, at: [0, 0.225, -0.005] }),
    part(box(0.06, 0.05, 0.06), { color: L.pom, at: [0, 0.275, -0.01] }),
    part(box(0.175, 0.085, 0.05), { color: L.beard, at: [0, 0.03, 0.065] }),
    part(box(0.07, 0.04, 0.04), { color: L.beard, at: [0, -0.02, 0.07] }),
    part(box(0.03, 0.03, 0.01), { color: 0x1a0f08, at: [-0.04, 0.105, 0.081] }),
    part(box(0.03, 0.03, 0.01), { color: 0x1a0f08, at: [0.04, 0.105, 0.081] }),
    part(box(0.05, 0.015, 0.01), { color: L.brow, at: [-0.04, 0.13, 0.081] }),
    part(box(0.05, 0.015, 0.01), { color: L.brow, at: [0.04, 0.13, 0.081] }),
    part(box(0.035, 0.035, 0.03), { color: 0xe0a070, at: [0, 0.08, 0.09] }),
  ];
  g.head = merge(head);
  // Tool, held in the right hand: the handle runs on from the fist, angled 30° forward of the arm.
  const D = Math.PI / 6, dy = -Math.sin(D), dz = Math.cos(D);
  const along = (t, w, h, color) => part(box(w, h, 0.04), { color, at: [0, -0.17 + dy * t, dz * t], rot: [D, 0, 0] });
  if (kind === 'wood') {
    g.tool = merge([
      part(box(0.03, 0.03, 0.34), { color: L.handle, at: [0, -0.17 + dy * 0.12, dz * 0.12], rot: [D, 0, 0] }),
      along(0.27, 0.022, 0.11, L.metal),
      along(0.3, 0.024, 0.05, 0x5f686e),
    ]);
  } else {
    g.tool = merge([
      part(box(0.03, 0.03, 0.26), { color: L.handle, at: [0, -0.17 + dy * 0.09, dz * 0.09], rot: [D, 0, 0] }),
      part(box(0.06, 0.12, 0.06), { color: L.metal, at: [0, -0.17 + dy * 0.22, dz * 0.22], rot: [D, 0, 0] }),
    ]);
  }
  return g;
}

export class Character {
  constructor(kind, material) {
    this.kind = kind;
    const g = figureParts(kind);
    const mesh = geo => { const m = new THREE.Mesh(geo, material); m.castShadow = true; m.receiveShadow = true; return m; };
    const root = this.root = new THREE.Group();
    const body = this.body = new THREE.Group();
    root.add(body);
    root.scale.setScalar(SCALE);
    const hipY = 0.18;
    this.legL = new THREE.Group(); this.legL.position.set(-0.055, hipY, 0); this.legL.add(mesh(g.leg));
    this.legR = new THREE.Group(); this.legR.position.set(0.055, hipY, 0); this.legR.add(mesh(g.leg));
    this.torso = mesh(g.torso); this.torso.position.y = hipY;
    this.armL = new THREE.Group(); this.armL.position.set(-0.15, hipY + 0.185, 0); this.armL.add(mesh(g.arm));
    this.armR = new THREE.Group(); this.armR.position.set(0.15, hipY + 0.185, 0); this.armR.add(mesh(g.arm));
    this.tool = mesh(g.tool); this.armR.add(this.tool);
    this.head = new THREE.Group(); this.head.position.set(0, hipY + 0.2, 0); this.head.add(mesh(g.head));
    body.add(this.legL, this.legR, this.torso, this.armL, this.armR, this.head);
    root.visible = false;

    this.mode = 'idle';     // idle | walk | cheer | sulk | watch
    this.t = 0;
    this.phase = Math.random() * 10;
    this.home = null;
    this.facing = 0;
    this.faceTarget = 0;
    this.walk = null;
    this.watching = false;
  }

  // Where the character works between moves: stand at (x, y, z), facing the work at (tx, tz).
  setHome(x, y, z, tx, tz, strike) {
    this.home = { x, y, z, face: Math.atan2(tx - x, tz - z), strike };
    this.goHome();
  }

  goHome() {
    if (!this.home) return;
    const h = this.home;
    this.root.position.set(h.x, h.y, h.z);
    this.facing = this.faceTarget = h.face;
    this.root.rotation.y = h.face;
    this.root.visible = true;
    this.walk = null;
    this.mode = 'idle';
    this.pose();
  }

  // Turn to look at a ground point (or back to work with null).
  watch(point) {
    if (this.mode !== 'idle' && this.mode !== 'watch') return;
    if (point) { this.mode = 'watch'; this.faceTarget = Math.atan2(point.x - this.root.position.x, point.z - this.root.position.z); }
    else { this.mode = 'idle'; this.faceTarget = this.home ? this.home.face : this.faceTarget; }
  }

  // Walk (or hop) through a list of points [x, y, z]; onStep(k) fires on arrival at each point.
  walkPath(points, { per = 0.28, hop = false, onStep, onDone } = {}) {
    this.root.visible = true;
    this.root.position.set(...points[0]);
    this.facing = this.faceTarget = points.length > 1 ? Math.atan2(points[1][0] - points[0][0], points[1][2] - points[0][2]) : this.facing;
    this.root.rotation.y = this.facing;
    this.walk = { points, per, hop, k: 0, t: 0, onStep, onDone };
    this.mode = 'walk';
    onStep && onStep(0);
  }

  cheer() { this.mode = 'cheer'; this.t = 0; this.walk = null; }
  // Tapped while at work: down tools a moment, turn and wave to whoever it was, then back to it.
  wave(time = 1.9) {
    if (this.mode !== 'idle' && this.mode !== 'watch') return false;
    this.mode = 'wave'; this.t = 0; this.waveFor = time;
    return true;
  }
  sulk() { this.mode = 'sulk'; this.t = 0; }

  // Reset limbs, then apply the current pose.
  pose() {
    const { legL, legR, armL, armR, head, body } = this;
    legL.rotation.set(0, 0, 0); legR.rotation.set(0, 0, 0);
    armL.rotation.set(0, 0, 0); armR.rotation.set(0, 0, 0);
    head.rotation.set(0, 0, 0); body.position.set(0, 0, 0); body.rotation.set(0, 0, 0);
    armL.position.x = -0.15;
    this.tool.visible = true;
  }

  update(dt, reduced) {
    this.t += dt;
    const { legL, legR, armL, armR, head, body } = this;
    this.pose();
    const tt = this.t + this.phase;

    if (this.mode === 'walk' && this.walk) {
      const w = this.walk;
      w.t += dt / w.per;
      while (w.t >= 1 && w.k < w.points.length - 1) {
        w.t -= 1; w.k++;
        w.onStep && w.onStep(w.k);
        if (w.k >= w.points.length - 1) break;
      }
      if (w.k >= w.points.length - 1) {
        const last = w.points[w.points.length - 1];
        this.root.position.set(...last);
        const done = w.onDone; this.walk = null; this.mode = 'cheer'; this.t = 0;
        done && done();
      } else {
        const a = w.points[w.k], b = w.points[w.k + 1], s = clamp(w.t, 0, 1);
        const x = lerp(a[0], b[0], s), z = lerp(a[2], b[2], s);
        let y = lerp(a[1], b[1], s);
        if (w.hop) y += Math.sin(s * Math.PI) * 0.28;
        this.root.position.set(x, y, z);
        this.faceTarget = Math.atan2(b[0] - a[0], b[2] - a[2]);
        if (w.hop) {
          const air = Math.sin(s * Math.PI);
          legL.rotation.x = -0.5 * air; legR.rotation.x = 0.4 * air;
          armL.rotation.z = -0.5 - 0.6 * air; armR.rotation.z = 0.5 + 0.6 * air;
          this.tool.visible = false;
        } else {
          const ph = (w.k + s) * Math.PI;
          legL.rotation.x = Math.sin(ph) * 0.7; legR.rotation.x = -Math.sin(ph) * 0.7;
          armL.rotation.x = -Math.sin(ph) * 0.6; armR.rotation.x = Math.sin(ph) * 0.4 - 0.2;
          body.position.y = Math.abs(Math.sin(ph)) * 0.025;
        }
      }
    } else if (this.mode === 'cheer') {
      const jump = reduced ? 0 : Math.max(0, Math.sin(tt * 7.5)) * 0.16;
      body.position.y = jump;
      armL.rotation.z = -2.6 + Math.sin(tt * 15) * 0.25;
      armR.rotation.z = 2.6 - Math.sin(tt * 15) * 0.25;
      armR.rotation.x = 0;
      legL.rotation.x = jump > 0.02 ? -0.35 : 0; legR.rotation.x = jump > 0.02 ? 0.35 : 0;
      head.rotation.x = -0.25;
      this.faceTarget = this.cameraYaw || 0;   // face the camera
    } else if (this.mode === 'sulk') {
      head.rotation.x = 0.45;
      armL.rotation.z = -0.05; armR.rotation.z = 0.05;
      body.rotation.x = 0.12;
      body.position.y = -0.01;
      this.tool.visible = false;
    } else if (this.mode === 'wave') {
      const k = Math.min(1, this.t / 0.25) * Math.min(1, Math.max(0, (this.waveFor - this.t) / 0.25));
      armL.rotation.z = -(0.3 + 2.25 * k) - Math.sin(this.t * 9) * 0.3 * k;
      armR.rotation.x = -0.2;
      head.rotation.x = -0.12 * k;
      body.position.y = Math.sin(this.t * 4) * 0.004;
      this.faceTarget = this.t < this.waveFor - 0.3 ? this.cameraYaw || 0 : this.home ? this.home.face : this.faceTarget;
      if (this.t >= this.waveFor) { this.mode = 'idle'; this.t = 0; }
    } else if (this.mode === 'watch') {
      body.position.y = Math.sin(tt * 2) * 0.004;
      armR.rotation.x = -0.25;
      head.rotation.y = Math.sin(tt * 0.7) * 0.15;
    } else {
      // working: raise the tool, hold, strike, rest
      const cycle = this.kind === 'wood' ? 2.6 : 1.6;
      const u = (tt % cycle) / cycle;
      let a;
      if (this.kind === 'wood') a = u < 0.45 ? lerp(-0.35, -2.9, smooth01(u / 0.45)) : u < 0.55 ? -2.9 : u < 0.6 ? lerp(-2.9, -0.85, (u - 0.55) / 0.05) : lerp(-0.85, -0.35, smooth01((u - 0.6) / 0.4));
      else a = u < 0.4 ? lerp(-0.45, -1.7, smooth01(u / 0.4)) : u < 0.47 ? lerp(-1.7, -0.75, (u - 0.4) / 0.07) : lerp(-0.75, -0.45, (u - 0.47) / 0.53);
      armR.rotation.x = a;
      armL.rotation.x = this.kind === 'wood' ? a * 0.9 : -0.5;
      armL.position.x = this.kind === 'wood' ? -0.11 : -0.15;
      body.rotation.x = this.kind === 'wood' ? (a < -1.5 ? -0.06 : 0.1) : 0.08;
      const struck = this.kind === 'wood' ? (u >= 0.6 && this.lastU < 0.6) : (u >= 0.47 && this.lastU < 0.47);
      this.lastU = u;
      if (struck && this.onStrike && this.home && !reduced) this.onStrike(this.home.strike);
    }

    // turn smoothly toward the target heading
    let d = this.faceTarget - this.facing;
    d = ((d + Math.PI) % TAU + TAU) % TAU - Math.PI;
    this.facing += d * Math.min(1, dt * 10);
    this.root.rotation.y = this.facing;
  }
}

const smooth01 = t => t * t * (3 - 2 * t);

// Both characters, placed in the world.
export class Cast {
  constructor(scene, world, fx) {
    this.scene = scene; this.world = world; this.fx = fx;
    this.material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    this.wood = new Character('wood', this.material);
    this.stone = new Character('stone', this.material);
    scene.add(this.wood.root, this.stone.root);
    this.wood.onStrike = p => this.chips(p, [0xd9a066, 0xb27840, 0xf0cf98]);
    this.stone.onStrike = p => this.chips(p, [0xdcdcdc, 0xb4b4b4, 0xffe9a8]);
  }

  // After the world is built: stand each builder at their workplace.
  place() {
    const w = this.world, S = w.spots;
    if (!S) return;
    const h = (x, z) => w.heightAt(x, z);
    // Woodsman beside the stump at his camp.
    {
      const sx = S.camp.x + 1.2, sz = S.camp.z - 0.6;
      const x = sx - 0.42, z = sz + 0.3;
      this.wood.setHome(x, h(x, z), z, sx, sz, [sx, h(sx, sz) + 0.32, sz]);
    }
    // Mason at his block pile by the quarry.
    {
      const bx = S.quarry.x - 0.2, bz = S.quarry.z - 0.5;
      const x = bx - 0.15, z = bz + 0.62;
      this.stone.setHome(x, h(x, z), z, bx, bz, [bx, h(bx, bz) + 0.35, bz]);
    }
  }

  chips([x, y, z], cols) {
    for (let k = 0; k < 5; k++) {
      const a = Math.random() * TAU;
      this.fx.emit(x, y, z, { vx: Math.cos(a) * 0.7, vy: 0.9 + Math.random() * 0.7, vz: Math.sin(a) * 0.7, color: cols[k % cols.length], size: 1, life: 0.5 + Math.random() * 0.3, gravity: 4 });
    }
  }

  get(kind) { return kind === 'wood' ? this.wood : this.stone; }

  update(dt, reduced, cameraYaw = 0) {
    this.wood.cameraYaw = this.stone.cameraYaw = cameraYaw;
    this.wood.update(dt, reduced);
    this.stone.update(dt, reduced);
  }
}

