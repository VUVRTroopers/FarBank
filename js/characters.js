// The two builders, as little blocky figures in the diorama. Between moves they work at their camps
// (the Woodsman splits logs, the Mason dresses stone); whoever is to move stops and looks at the board.
// When a game is won, the winner walks their chain from one goal edge to the other and celebrates.
// Tapped, each answers in his own way (see ACTS): more than once in a while and he gets a little short
// with you; keep at it and he sits down for a break.

import THREE from './three.js';
import { part, merge, box, lerp, clamp } from './geo.js';

const LOOK = {
  wood: {
    hat: 0xc8382c, band: 0x8f2219, pom: 0xf1e3c6, skin: 0xf2bd8d, beard: 0x7a4422, brow: 0x55301a, nose: 0xe0a070,
    shirt: 0xc0392b, stripe: 0x62201b, legs: 0x3e3a54, boots: 0x2a1a10, handle: 0xa87445, metal: 0xc9d2d8,
  },
  stone: {
    hat: 0x3a6db5, band: 0x234a85, pom: 0xf1e3c6, skin: 0xe6ad7c, beard: 0x626a76, brow: 0x474d58, nose: 0xcf8856, moustache: 0xb6bec8,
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
    part(box(0.175, 0.085, 0.05), { color: L.beard, at: [0, 0.03, 0.065] }),
    // the Woodsman's beard comes to a point; the Mason's is short and square, under a great moustache
    ...(kind === 'wood'
      ? [part(box(0.07, 0.04, 0.04), { color: L.beard, at: [0, -0.02, 0.07] })]
      : [part(box(0.12, 0.022, 0.024), { color: L.moustache, at: [0, 0.056, 0.084] }), ...[-0.055, 0.055].map(x => part(box(0.024, 0.034, 0.024), { color: L.moustache, at: [x, 0.034, 0.084] }))]),
    part(box(0.03, 0.03, 0.01), { color: 0x1a0f08, at: [-0.04, 0.105, 0.081] }),
    part(box(0.03, 0.03, 0.01), { color: 0x1a0f08, at: [0.04, 0.105, 0.081] }),
    part(box(0.05, 0.015, 0.01), { color: L.brow, at: [-0.04, 0.13, 0.081] }),
    part(box(0.05, 0.015, 0.01), { color: L.brow, at: [0.04, 0.13, 0.081] }),
    part(box(0.035, 0.035, 0.03), { color: L.nose, at: [0, 0.08, 0.09] }),
  ];
  g.head = merge(head);
  // the cap, apart from the head so that it can be raised: about a pivot at the band
  g.hat = merge([
    part(box(0.18, 0.06, 0.17), { color: L.band, at: [0, 0, 0] }),
    part(box(0.16, 0.06, 0.15), { color: L.hat, at: [0, 0.055, -0.005] }),
    part(box(0.06, 0.05, 0.06), { color: L.pom, at: [0, 0.105, -0.01] }),
  ]);
  // what he has on a break, in the right hand: a pipe (the bowl up) or a tin mug
  g.prop = kind === 'wood'
    ? merge([part(box(0.016, 0.016, 0.08), { color: 0x3a2412, at: [0, -0.19, 0.05] }), part(box(0.03, 0.04, 0.03), { color: 0x5a3a1e, at: [0, -0.175, 0.095] })])
    : merge([part(box(0.05, 0.055, 0.05), { color: 0x8b98a6, at: [0, -0.2, 0.04] }), part(box(0.046, 0.006, 0.046), { color: 0x4a2e18, at: [0, -0.172, 0.04] }), part(box(0.012, 0.03, 0.02), { color: 0x6e7a88, at: [0.03, -0.2, 0.04] })]);
  // the Mason's: a small dressed stone, for the left hand, centred so that it can be turned over
  if (kind === 'stone') g.piece = merge([
    part(box(0.075, 0.06, 0.06), { color: 0x9aa8bc, at: [0, 0, 0] }),
    part(box(0.077, 0.012, 0.062), { color: 0xb9c4d4, at: [0, 0.027, 0] }),
    part(box(0.012, 0.062, 0.062), { color: 0x7d8aa0, at: [0.034, 0, 0] }),
  ]);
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
    this.hat = new THREE.Group(); this.hat.position.set(0, 0.17, 0); this.hat.add(mesh(g.hat)); this.head.add(this.hat);
    this.prop = mesh(g.prop); this.prop.visible = false; this.armR.add(this.prop);
    this.piece = new THREE.Group(); this.piece.position.set(0, -0.22, 0.03); this.piece.visible = false; this.armL.add(this.piece);
    if (g.piece) this.piece.add(mesh(g.piece));
    body.add(this.legL, this.legR, this.torso, this.armL, this.armR, this.head);
    root.visible = false;

    this.mode = 'idle';     // idle | walk | cheer | sulk | watch | act
    this.t = 0;
    this.act = null; this.after = null;              // the reaction under way, and what to go back to after it
    this.clock = 0; this.streak = 0; this.calm = -99; this.lastAct = null;
    this.fx = null; this.sound = null; this.other = null;   // set by the Cast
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
    this.act = this.after = null;
    this.pose();
  }

  // Turn to look at a ground point (or back to work with null).
  watch(point) {
    if (this.mode === 'act') { this.after = point ? { face: Math.atan2(point.x - this.root.position.x, point.z - this.root.position.z) } : null; return; }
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

  // In the middle of a stride, a hop, or one of his ways (ACTS), for a picture (album.js). It lasts until the next frame.
  strike(name, t = 0.6) {
    const { legL, legR, armL, armR, body } = this;
    this.pose();
    if (name === 'walk') { legL.rotation.x = 0.65; legR.rotation.x = -0.65; armL.rotation.x = -0.55; armR.rotation.x = 0.2; body.position.y = 0.022; }
    else if (name === 'hop') { legL.rotation.x = -0.5; legR.rotation.x = 0.4; armL.rotation.z = -1.1; armR.rotation.z = 1.1; this.tool.visible = false; }
    else ACTS[name].pose(this, t, 1, t);
  }

  cheer() { this.mode = 'cheer'; this.t = 0; this.walk = null; }
  // Tapped while at work: down tools a moment, turn and wave to whoever it was, then back to it.
  wave() { return this.start('wave'); }

  // Tapped: a reaction of his own. While he studies the board, only a raised finger (one moment); at
  // work, one of his several (a stretch, after dark), never the same twice running; tapped again soon
  // after, he gets short with you, and after that he sits down for a break. Returns what he did, or
  // null if he is busy with something else (walking a won chain, cheering).
  react({ night = false } = {}) {
    if (this.mode === 'act') return 'busy';
    if (this.mode !== 'idle' && this.mode !== 'watch') return null;
    this.streak = this.clock - this.calm < 9 ? this.streak + 1 : 1;
    let name;
    if (this.streak >= 4) { name = 'rest'; this.streak = 0; }
    else if (this.streak === 3) name = 'huff';
    else if (this.mode === 'watch') name = 'moment';                    // thinking, if you please
    else {
      const pool = this.kind === 'wood' ? ['wave', 'tip', 'showoff', 'wipe'] : ['wave', 'tip', 'show', 'dust'];
      if (night) pool.push('stretch', 'stretch');
      const left = pool.filter(a => a !== this.lastAct);
      name = left[Math.floor(Math.random() * left.length)];
    }
    this.lastAct = name;
    return this.start(name) && name;
  }

  // The other one, looking over to see what the fuss is, and having a quiet laugh at it.
  glance(at) {
    if (this.mode !== 'idle' && this.mode !== 'watch') return false;
    this.glanceAt = Math.atan2(at.x - this.root.position.x, at.z - this.root.position.z);
    return this.start('glance');
  }

  start(name) {
    const a = ACTS[name];
    if (!a || (this.mode !== 'idle' && this.mode !== 'watch')) return false;
    this.after = this.mode === 'watch' ? { face: this.faceTarget } : null;
    this.mode = 'act'; this.t = 0;
    this.act = { name, a, T: a.T, fired: 0 };
    return true;
  }

  // A point on the figure (in its own units: feet at 0, facing +z) in the world.
  at(x, y, z) { this.root.updateMatrixWorld(true); return this.root.localToWorld(_v.set(x, y, z)).clone(); }
  puff(x, y, z, opts) { if (!this.fx) return; const p = this.at(x, y, z); this.fx.emit(p.x, p.y, p.z, opts); }
  say(name, opts) { if (this.sound) this.sound(name, opts); }
  sulk() { this.mode = 'sulk'; this.t = 0; }

  // Reset limbs, then apply the current pose.
  pose() {
    const { legL, legR, armL, armR, head, body } = this;
    legL.rotation.set(0, 0, 0); legR.rotation.set(0, 0, 0);
    armL.rotation.set(0, 0, 0); armR.rotation.set(0, 0, 0);
    head.rotation.set(0, 0, 0); body.position.set(0, 0, 0); body.rotation.set(0, 0, 0);
    armL.position.x = -0.15;
    this.tool.visible = true;
    this.hat.position.set(0, 0.17, 0); this.hat.rotation.set(0, 0, 0);
    this.prop.visible = false;
    this.piece.visible = false; this.piece.rotation.set(0, 0, 0);
  }

  update(dt, reduced) {
    this.t += dt; this.clock += dt;
    const { legL, legR, armL, armR, head, body } = this;
    this.pose();
    const tt = reduced ? 0 : this.t + this.phase;      // reduced motion: he holds the pose, tool at rest
    if (reduced && this.act) this.t = this.act.T;       // whatever he was in the middle of is over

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
    } else if (this.mode === 'act' && this.act) {
      const A = this.act, a = A.a, t = this.t, T = A.T;
      const k = Math.min(1, t / (a.ease || 0.25)) * clamp((T - t) / (a.ease || 0.25), 0, 1);
      // which way he faces: the camera (whoever tapped), his work, or back to what he was at, near the end
      const back = this.after ? this.after.face : this.home ? this.home.face : this.faceTarget;
      const want = a.face === 'work' ? (this.home ? this.home.face : this.faceTarget) : a.face === 'glance' ? this.glanceAt : a.face === 'camera' ? this.cameraYaw || 0 : a.face(this, t);
      this.faceTarget = t < T - 0.35 ? want : back;
      a.pose(this, t, k, tt);
      if (a.events) while (A.fired < a.events.length && t >= a.events[A.fired][0]) { if (!reduced) a.events[A.fired][1](this); A.fired++; }
      if (t >= T) {
        this.mode = this.after ? 'watch' : 'idle'; this.t = 0; this.act = null;
        if (this.after) this.faceTarget = this.after.face;
        this.after = null; this.calm = this.clock;
      }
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
    this.facing += d * (reduced ? 1 : Math.min(1, dt * 10));
    this.root.rotation.y = this.facing;
  }
}

const smooth01 = t => t * t * (3 - 2 * t);
const step = (a, b, t) => smooth01(clamp((t - a) / (b - a), 0, 1));   // 0 before a, 1 after b, eased between
const bump = (a, b, c, d, t) => step(a, b, t) * (1 - step(c, d, t));   // up from a to b, down again from c to d
const _v = new THREE.Vector3();

// The reactions. Each has a length T, which way he faces, how to pose him at time t (k eases in and out
// over the first and last quarter second), and things that happen on the way (a sound, chips, a puff).
// Arms hang from the shoulder: rotation.x below zero swings an arm forward and up (-π straight up);
// rotation.z swings it out to the side (the left arm with z below zero, the right with z above).
const ACTS = {
  // turns and waves
  wave: {
    T: 1.9, face: 'camera',
    pose(c, t, k) {
      c.armL.rotation.z = -(0.3 + 2.25 * k) - Math.sin(t * 9) * 0.3 * k;
      c.armR.rotation.x = -0.2;
      c.head.rotation.x = -0.12 * k;
      c.body.position.y = Math.sin(t * 4) * 0.004;
    },
  },
  // raises his cap and nods
  tip: {
    T: 1.8, face: 'camera',
    pose(c, t, k) {
      const reach = bump(0.05, 0.4, 1.25, 1.6, t), lift = bump(0.35, 0.6, 1.0, 1.3, t);
      c.armL.rotation.x = -2.75 * reach; c.armL.rotation.z = 0.32 * reach;
      c.armR.rotation.x = -0.2 * k;
      c.hat.position.y = 0.17 + 0.1 * lift; c.hat.position.z = 0.03 * lift; c.hat.rotation.x = 0.5 * lift;
      c.head.rotation.x = 0.22 * bump(0.55, 0.75, 0.85, 1.1, t) - 0.06 * k;
    },
  },
  // the Woodsman: turns back to the block, a mighty swing, the log flies apart, then he stands proud
  showoff: {
    T: 2.8, face: (c, t) => (t < 1.35 ? (c.home ? c.home.face : c.faceTarget) : c.cameraYaw || 0),
    pose(c, t, k) {
      const a = t < 0.75 ? lerp(-0.35, -3.1, smooth01(t / 0.75)) : t < 0.83 ? lerp(-3.1, -0.65, (t - 0.75) / 0.08) : lerp(-0.65, -0.25, step(0.9, 1.4, t));
      const proud = step(1.4, 1.75, t) * k;
      c.armR.rotation.x = a * (1 - proud) + 0.1 * proud; c.armR.rotation.z = 0.5 * proud;
      c.armL.rotation.x = (t < 1.4 ? a * 0.9 : 0) * (1 - proud); c.armL.position.x = -0.11 - 0.04 * proud; c.armL.rotation.z = -0.5 * proud;
      c.body.rotation.x = (t < 0.75 ? -0.1 * smooth01(t / 0.75) : t < 1.1 ? 0.15 : 0.15 * (1 - step(1.1, 1.5, t))) - 0.07 * proud;
      c.head.rotation.x = -0.14 * proud;
      c.body.position.y = proud * Math.max(0, Math.sin((t - 1.75) * 5)) * 0.008;
    },
    events: [[0.81, c => {
      const p = c.home && c.home.strike;
      if (!p || !c.fx) return;
      c.say('chop');
      for (let i = 0; i < 12; i++) { const a = Math.random() * TAU; c.fx.emit(p[0], p[1], p[2], { vx: Math.cos(a) * 0.9, vy: 1 + Math.random() * 0.9, vz: Math.sin(a) * 0.9, color: [0xd9a066, 0xb27840, 0xf0cf98][i % 3], size: 1, life: 0.6 + Math.random() * 0.3, gravity: 4 }); }
      // the two halves of the log, tumbling off either side of the block
      for (const s of [-1, 1]) { const a = c.facing + Math.PI / 2; c.fx.emit(p[0], p[1] + 0.02, p[2], { vx: Math.sin(a) * s * 0.55, vy: 0.9, vz: Math.cos(a) * s * 0.55, color: 0xc89462, size: 3, life: 0.45, gravity: 5 }); }
    }]],
  },
  // the Woodsman: wipes his brow, flicks the sweat off, leans on his axe and blows out his cheeks
  wipe: {
    T: 2.5, face: 'camera',
    pose(c, t, k) {
      const up = bump(0.05, 0.35, 1.3, 1.6, t), sweep = Math.sin(clamp((t - 0.35) / 0.95, 0, 1) * Math.PI * 2);
      c.armL.rotation.x = -2.85 * up; c.armL.rotation.z = (0.12 + 0.32 * sweep) * up;
      const lean = step(1.4, 1.75, t) * k;
      c.armR.rotation.x = -0.2 * k - 0.4 * lean;
      c.body.rotation.z = 0.06 * lean; c.body.position.y = -0.006 * lean;
      c.head.rotation.x = -0.08 * up - 0.16 * lean * (0.6 + 0.4 * Math.sin(t * 3));
    },
    events: [[1.35, c => c.puff(-0.22, 0.6, 0.12, { vx: -0.5, vy: 0.6, vz: 0.1, color: 0xbfe4ff, size: 1, life: 0.5, gravity: 3.5 })]],
  },
  // the Mason: brings out a small stone he has just dressed and holds it up for you to see, turns it over
  // with a critical eye, blows the dust off it, and nods: it will do
  show: {
    T: 3.2, face: 'camera',
    pose(c, t, k) {
      const up = bump(0.1, 0.55, 2.55, 3.0, t);
      c.piece.visible = t > 0.12 && t < 3.05;
      c.armL.rotation.x = -1.95 * up; c.armL.rotation.z = 0.42 * up;
      c.piece.rotation.y = 1.9 * step(0.7, 1.5, t); c.piece.rotation.x = 0.5 * bump(0.7, 1.1, 1.2, 1.5, t);
      c.armR.rotation.x = -0.2 * k;
      const look = bump(0.5, 0.8, 1.55, 1.75, t), blow = bump(1.65, 1.8, 2.0, 2.15, t), nod = bump(2.2, 2.32, 2.36, 2.5, t);
      c.head.rotation.z = 0.14 * look * Math.sin((t - 0.5) * 3); c.head.rotation.x = 0.12 * look + 0.18 * blow + 0.22 * nod;
      c.body.rotation.x = 0.06 * blow;
    },
    events: [[1.8, c => {
      if (!c.fx) return;
      c.piece.updateMatrixWorld(true);
      const p = c.piece.localToWorld(_v.set(0, 0.02, 0));
      for (let i = 0; i < 4; i++) c.fx.emit(p.x, p.y, p.z, { vx: (Math.random() - 0.5) * 0.2 + Math.sin(c.facing) * 0.15, vy: 0.08 + Math.random() * 0.08, vz: (Math.random() - 0.5) * 0.2 + Math.cos(c.facing) * 0.15, color: 0xdcd6ca, size: 1, life: 1, alpha: 0.6, drag: 1.4, shrink: -1 });
    }]],
  },
  // the Mason: dusts off his hands and apron, in little clouds of stone dust
  dust: {
    T: 2.1, face: 'camera',
    pose(c, t, k) {
      const slap = Math.sin(t * 13) * bump(0.3, 0.45, 1.5, 1.7, t);
      c.armL.rotation.x = -0.55 * k; c.armR.rotation.x = -0.55 * k;
      c.armL.rotation.z = 0.25 * k + 0.12 * slap; c.armR.rotation.z = -0.25 * k + 0.12 * slap;
      c.body.rotation.x = 0.1 * k; c.head.rotation.x = 0.2 * k;
    },
    events: [0.5, 0.95, 1.4].map(at => [at, c => {
      c.say('clap');
      for (let i = 0; i < 3; i++) c.puff((Math.random() - 0.5) * 0.12, 0.2 + Math.random() * 0.08, 0.13, { vx: (Math.random() - 0.5) * 0.25, vy: 0.12 + Math.random() * 0.1, vz: 0.12, color: 0xd8d2c6, size: 2, life: 1.1, alpha: 0.5, drag: 1.2, shrink: -1.5 });
    }]),
  },
  // after dark: a long stretch and a yawn
  stretch: {
    T: 2.6, face: 'camera', ease: 0.4,
    pose(c, t, k) {
      const up = bump(0.1, 0.6, 1.5, 2.1, t);
      c.armL.rotation.z = -2.8 * up; c.armR.rotation.z = 2.8 * up; c.armR.rotation.x = -0.2 * (1 - up) * k;
      c.head.rotation.x = -0.38 * up;
      c.body.position.y = 0.014 * up; c.body.rotation.x = -0.08 * up;
      c.head.rotation.z = 0.1 * bump(1.8, 2.0, 2.2, 2.5, t);
      c.tool.visible = up < 0.3;
    },
  },
  // tapped a third time: the Woodsman, hands on hips, shakes his head and taps his foot; the Mason
  // wags a finger at you
  huff: {
    T: 2.3, face: 'camera',
    pose(c, t, k) {
      if (c.kind === 'wood') {
        c.armL.rotation.z = -0.55 * k; c.armL.rotation.x = 0.15 * k; c.armR.rotation.z = 0.55 * k; c.armR.rotation.x = 0.15 * k;
        c.armL.position.x = -0.13;
        c.head.rotation.y = Math.sin(t * 9) * 0.32 * k;
        c.legR.rotation.x = -Math.max(0, Math.sin(t * 8)) * 0.25 * k;
        c.body.rotation.x = -0.05 * k;
      } else {
        c.armL.rotation.x = -1.75 * k; c.armL.rotation.z = Math.sin(t * 11) * 0.28 * k;
        c.armR.rotation.z = 0.5 * k; c.armR.rotation.x = 0.12 * k;
        c.head.rotation.z = 0.12 * k; c.head.rotation.x = 0.1 * k;
      }
    },
  },
  // the other one, looking over at the fuss with a quiet laugh
  glance: {
    T: 3.2, face: 'glance',
    pose(c, t, k) {
      c.armR.rotation.x = -0.25 * k;
      c.body.position.y = Math.abs(Math.sin(t * 14)) * 0.006 * bump(0.4, 0.5, 2.6, 2.8, t);
      c.head.rotation.x = -0.12 * k; c.head.rotation.z = 0.08 * k;
    },
  },
  // tapped a fourth time: he gives up on work, sits down where he is and has a break: the Woodsman a
  // pipe, the Mason a mug of tea
  rest: {
    T: 8, face: 'camera', ease: 0.6,
    pose(c, t, k) {
      c.tool.visible = k < 0.5; c.prop.visible = k >= 0.5;
      c.body.position.y = -0.155 * k;
      c.legL.rotation.x = -1.45 * k; c.legR.rotation.x = -1.4 * k;
      c.legL.rotation.z = 0.08 * k; c.legR.rotation.z = -0.08 * k;
      c.armL.rotation.x = -0.95 * k;
      const sip = c.kind === 'wood' ? bump(0, 0.3, 0.7, 1.0, (t - 1.2) % 2.3) * step(1.2, 1.3, t) : bump(0, 0.35, 0.9, 1.2, (t - 1.6) % 2.8) * step(1.6, 1.7, t);
      const s2 = sip * (t < 7.2 ? 1 : 0);
      c.armR.rotation.x = (-1.05 - 0.8 * s2) * k; c.armR.rotation.z = -0.55 * s2 * k;
      c.head.rotation.x = (-0.05 - 0.12 * sip) * k;
      c.body.rotation.x = -0.04 * k;
    },
    events: [
      ...[2.25, 4.55, 6.85].map(at => [at, c => {   // the Woodsman draws on his pipe and lets out a puff
        if (c.kind !== 'wood') return;
        for (let i = 0; i < 3; i++) c.puff(0, 0.27, 0.11, { vx: 0.03 + Math.random() * 0.04, vy: 0.16 + i * 0.04, vz: 0.05, color: 0xd8d4cc, size: 2, life: 2.4, alpha: 0.42, drag: 0.6, shrink: -1.5 });
      }]),
      ...[1.2, 1.9, 2.6, 3.3, 4.0, 4.7, 5.4, 6.1, 6.8].map(at => [at, c => {   // steam off the Mason's tea
        if (c.kind !== 'stone') return;
        const p = c.prop.parent ? (c.prop.parent.updateMatrixWorld(true), c.prop.parent.localToWorld(_v.set(0, -0.15, 0.04))) : null;
        if (p && c.fx) c.fx.emit(p.x, p.y + 0.02, p.z, { vx: 0.01, vy: 0.1, vz: 0, color: 0xf2f0ea, size: 1, life: 1.6, alpha: 0.4, drag: 0.4, shrink: -1 });
      }]),
    ],
  },
  // studying the board, his move: a raised finger, one moment, and back to it
  moment: {
    T: 1.5, face: 'camera',
    pose(c, t, k) {
      const up = bump(0.1, 0.35, 1.0, 1.3, t);
      c.armL.rotation.x = -2.0 * up; c.armL.rotation.z = 0.2 * up;
      c.armR.rotation.x = -0.25;
      c.head.rotation.x = 0.06 * k;
    },
  },
};

// Both characters, placed in the world.
export class Cast {
  constructor(scene, world, fx) {
    this.scene = scene; this.world = world; this.fx = fx;
    this.material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    this.wood = new Character('wood', this.material);
    this.stone = new Character('stone', this.material);
    scene.add(this.wood.root, this.stone.root);
    for (const c of [this.wood, this.stone]) { c.fx = fx; c.sound = (n, o) => this.sound && this.sound(n, o); }
    this.wood.other = this.stone; this.stone.other = this.wood;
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

