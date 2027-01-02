// The keeper of the cabin on the far bank: an old frontier hand in a moss-green coat, who lives there
// and keeps half an eye on the game.
//   • Indoors, they are seen through the window (window-seat.js) as often as not: at the table with a pipe or
//     a mug or a bit of whittling, dozing of a night, looking out over the sill, sweeping up. The rest of the
//     time they are somewhere further in. A finished game, a stage of Training cleared for the first time or
//     a rare sight brings them to the table, to put it down in the notebook (book.js); and there it lies
//     open until it has been read. The rest of the time it is shut.
//   • Knock (tap the cabin) and after a moment the door creaks open and out they come to see who it
//     was: a look up and down the bank, a shrug, and back inside. Knock again soon after and they come
//     out with their hands on their hips and look straight at you; a third time, the door opens a
//     crack and shuts again. After that they let it knock until the joke has worn off, unless you
//     knock the old "shave and a haircut": nobody can leave that hanging, and from behind the door
//     come the two bits.
//   • Now and then, unasked, they step out to sweep the step, to sit on it with a pipe, or to fetch a
//     log for the stove; after dark they come out with a lantern to look at the stars. When the game
//     gets tense (a side one move from crossing) they may come out to watch it, arms folded.
//   • When a game is won they come out onto the step and clap.
//   • Tap them while they are out and they wave.
//   • They are also the coach (coach-face.js). When the coach has something to say and they are out, they
//     turn your way and say it with their hands; now and then they step out on purpose, and stay to watch.
// They never go further than a few steps from the door, so they stay well clear of the board, and they
// move at an old person's pace. With reduced motion they sit in the window, still.

import THREE from './three.js';
import { part, merge, box, lerp, clamp } from './geo.js';
import { CABIN_DOOR, CHIMNEY } from './props.js';
import { FRONT, END, WINDOWS, FLOOR, BOOK_Y } from './window-seat.js';

const LOOK = {
  coat: 0x6f8a48, coatDark: 0x58703a, trim: 0x3c4a26, skin: 0xefc29a, beard: 0xeeebe4, brow: 0xd6d1c8,
  hat: 0x8f6e48, band: 0x4a3422, legs: 0x6a5640, boots: 0x2a1a10, pipe: 0x3a2618,
};
const SCALE = 1.12, HIP = 0.18;
const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = list => list[Math.floor(Math.random() * list.length)];
const u01 = v => { const k = clamp(v, 0, 1); return k * k * (3 - 2 * k); };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const Y = new THREE.Vector3(0, 1, 0);
const _lp = new THREE.Vector3();
// How it is knocked: [when, how hard]. Politely; again; firmly; and then with a tune to it.
const RAPS = [
  [[0, 0.8], [0.19, 0.7], [0.38, 0.85]],
  [[0, 0.85], [0.15, 0.8], [0.3, 0.85], [0.55, 1]],
  [[0, 1], [0.14, 0.95], [0.28, 1], [0.42, 0.95], [0.56, 1.05]],
];
const Q = 0.235;                                                          // one beat
const SHAVE = [[0, 1], [Q, 0.75], [Q * 1.5, 0.75], [Q * 2, 0.95], [Q * 3, 0.95]], BITS = [[0, 1], [Q, 1]];
// How they stand to say something, by the coach's mood, and for how long.
const SAYING = { plain: ['tell', 2.2], think: ['tell', 1.6], nod: ['nod', 1.6], glad: ['clap', 1.9], proud: ['wave', 2.2], oops: ['shrug', 1.6], wince: ['shake', 1.6] };
const SOFTLY = [[0, 0.6], [0.2, 0.6]];                                    // they are out already: only for show

function keeperParts() {
  const L = LOOK, g = {};
  g.leg = merge([
    part(box(0.085, 0.15, 0.095), { color: L.legs, at: [0, -0.075, 0] }),
    part(box(0.095, 0.05, 0.12), { color: L.boots, at: [0, -0.16, 0.012] }),
  ]);
  g.torso = merge([
    part(box(0.22, 0.21, 0.14), { color: L.coat, at: [0, 0.105, 0] }),
    part(box(0.235, 0.09, 0.15), { color: L.coatDark, at: [0, -0.025, 0] }),       // the skirts of the coat
    part(box(0.03, 0.29, 0.01), { color: L.trim, at: [0, 0.065, 0.073] }),
    part(box(0.02, 0.02, 0.012), { color: 0xc9a65a, at: [0, 0.15, 0.078] }),
    part(box(0.02, 0.02, 0.012), { color: 0xc9a65a, at: [0, 0.08, 0.078] }),
    part(box(0.225, 0.035, 0.145), { color: L.trim, at: [0, 0.045, 0] }),           // the belt
  ]);
  g.arm = merge([
    part(box(0.07, 0.16, 0.08), { color: L.coat, at: [0, -0.07, 0] }),
    part(box(0.075, 0.03, 0.085), { color: L.coatDark, at: [0, -0.14, 0] }),
    part(box(0.065, 0.045, 0.07), { color: L.skin, at: [0, -0.17, 0] }),
  ]);
  g.head = merge([
    part(box(0.17, 0.16, 0.16), { color: L.skin, at: [0, 0.08, 0] }),
    part(box(0.18, 0.05, 0.17), { color: L.beard, at: [0, 0.135, -0.01] }),         // white hair under the hat
    part(box(0.178, 0.09, 0.05), { color: L.beard, at: [0, 0.03, 0.066] }),          // the beard: full, and long
    part(box(0.14, 0.08, 0.05), { color: L.beard, at: [0, -0.04, 0.07] }),
    part(box(0.08, 0.06, 0.045), { color: L.beard, at: [0, -0.1, 0.068] }),
    part(box(0.1, 0.022, 0.012), { color: 0xdcd7ce, at: [0, 0.062, 0.093] }),          // the moustache
    part(box(0.03, 0.03, 0.01), { color: 0x1a0f08, at: [-0.04, 0.1, 0.081] }),
    part(box(0.03, 0.03, 0.01), { color: 0x1a0f08, at: [0.04, 0.1, 0.081] }),
    part(box(0.055, 0.022, 0.012), { color: L.brow, at: [-0.04, 0.126, 0.082] }),
    part(box(0.055, 0.022, 0.012), { color: L.brow, at: [0.04, 0.126, 0.082] }),
    part(box(0.035, 0.035, 0.03), { color: 0xe0a070, at: [0, 0.08, 0.09] }),
    // the hat: a felt hat, not much wider than the head, with a dented crown
    part(box(0.24, 0.02, 0.23), { color: L.hat, at: [0, 0.168, -0.005] }),
    part(box(0.155, 0.075, 0.145), { color: L.hat, at: [0, 0.213, -0.01] }),
    part(box(0.16, 0.022, 0.15), { color: L.band, at: [0, 0.188, -0.01] }),
    part(box(0.05, 0.016, 0.13), { color: 0x765a3a, at: [0, 0.252, -0.01] }),
    // the pipe, out of the corner of the beard
    part(box(0.018, 0.018, 0.07), { color: L.pipe, at: [0.045, 0.035, 0.115] }),
    part(box(0.034, 0.04, 0.034), { color: L.pipe, at: [0.045, 0.052, 0.15] }),
  ]);
  // things they carry, held in the right hand (the hand is at y = -0.17 in the arm's frame)
  g.broom = merge([                  // held at the hand, the handle running down and forward to the head
    part(box(0.026, 0.66, 0.026), { color: 0x9a7048, at: [0, -0.24, 0.1], rot: [-0.5, 0, 0] }),
    part(box(0.16, 0.13, 0.05), { color: 0xd9bc6a, at: [0, -0.55, 0.27], rot: [-0.5, 0, 0] }),
    part(box(0.165, 0.03, 0.055), { color: 0x7a5a2e, at: [0, -0.49, 0.24], rot: [-0.5, 0, 0] }),
  ]);
  g.lantern = merge([
    part(box(0.012, 0.05, 0.012), { color: 0x2b2622, at: [0, -0.2, 0.02] }),
    part(box(0.07, 0.014, 0.07), { color: 0x2b2622, at: [0, -0.23, 0.02] }),
    part(box(0.08, 0.016, 0.08), { color: 0x2b2622, at: [0, -0.33, 0.02] }),
    ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b]) => part(box(0.01, 0.09, 0.01), { color: 0x2b2622, at: [a * 0.03, -0.28, 0.02 + b * 0.03] })),
  ]);
  g.quill = merge([                  // held at the hand, the nib down to the page, the feather up and back
    part(box(0.012, 0.012, 0.09), { color: 0xe8dcc0, at: [0, -0.19, 0.0] }),
    part(box(0.02, 0.05, 0.17), { color: 0xffffff, at: [0, -0.18, 0.125], rot: [0.2, 0, 0] }),
    part(box(0.014, 0.014, 0.03), { color: 0x23262e, at: [0, -0.193, -0.055] }),
  ]);
  g.cup = merge([
    part(box(0.062, 0.07, 0.062), { color: 0xcfc8b8, at: [0, -0.2, 0.035] }),
    part(box(0.046, 0.006, 0.046), { color: 0x4a2f1c, at: [0, -0.166, 0.035] }),
  ]);
  g.knife = merge([                  // and the bit of wood it is taken to, both held in front of them
    part(box(0.03, 0.03, 0.13), { color: 0xd3a86e, at: [-0.06, -0.2, 0.02], rot: [0, 0.5, 0] }),
    part(box(0.014, 0.03, 0.09), { color: 0xb9c2c8, at: [0.01, -0.21, 0.05] }),
  ]);
  g.flame = part(box(0.06, 0.085, 0.06), { color: 0xffffff, at: [0, -0.28, 0.02] });
  g.log = merge([
    part(box(0.085, 0.085, 0.32), { color: 0x4a2f1c, at: [0, 0, 0] }),
    part(box(0.07, 0.07, 0.005), { color: 0xc8955a, at: [0, 0, 0.161] }),
    part(box(0.07, 0.07, 0.005), { color: 0xc8955a, at: [0, 0, -0.161] }),
  ]);
  return g;
}

export class Keeper {
  constructor(stage) {
    this.stage = stage; this.world = stage.world; this.fx = stage.fx;
    const g = keeperParts();
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    this.glowMat = new THREE.MeshBasicMaterial({ color: 0xffc46a });
    const mesh = (geo, m = mat) => { const o = new THREE.Mesh(geo, m); o.castShadow = true; o.receiveShadow = true; return o; };
    const root = this.root = new THREE.Group();
    root.name = 'keeper';
    root.scale.setScalar(SCALE);
    const body = this.body = new THREE.Group();
    root.add(body);
    this.legL = new THREE.Group(); this.legL.position.set(-0.055, HIP, 0); this.legL.add(mesh(g.leg));
    this.legR = new THREE.Group(); this.legR.position.set(0.055, HIP, 0); this.legR.add(mesh(g.leg));
    this.torso = mesh(g.torso); this.torso.position.y = HIP;
    this.armL = new THREE.Group(); this.armL.position.set(-0.15, HIP + 0.185, 0); this.armL.add(mesh(g.arm));
    this.armR = new THREE.Group(); this.armR.position.set(0.15, HIP + 0.185, 0); this.armR.add(mesh(g.arm));
    this.head = new THREE.Group(); this.head.position.set(0, HIP + 0.2, 0); this.head.add(mesh(g.head));
    body.add(this.legL, this.legR, this.torso, this.armL, this.armR, this.head);
    this.items = {
      broom: mesh(g.broom), lantern: mesh(g.lantern), log: mesh(g.log), quill: mesh(g.quill), cup: mesh(g.cup), knife: mesh(g.knife),
    };
    this.items.lantern.add(new THREE.Mesh(g.flame, this.glowMat));
    this.armR.add(this.items.broom, this.items.lantern, this.items.quill, this.items.cup, this.items.knife);
    this.items.log.position.set(0, HIP + 0.13, 0.13);
    body.add(this.items.log);
    for (const o of Object.values(this.items)) o.visible = false;
    root.visible = false;
    stage.scene.add(root);
    // The lantern's light. It stays in the scene, dark until the lantern is carried out: a fixed
    // number of lights means no shader ever has to be rebuilt mid-game.
    this.lamp = new THREE.PointLight(0xffb060, 0, 2.2, 2);
    this.lamp.castShadow = false;
    stage.scene.add(this.lamp);
    this.lampOn = 0;

    this.x = 0; this.y = 0; this.z = 0; this.yaw = 0; this.goal = 0;
    this.door = 0; this.doorGoal = 0; this.doorSpeed = 2.6;
    this.queue = []; this.step = null; this.t = 0; this.clock = 0; this.gait = 0;
    this.out = false; this.posing = 'idle'; this.poseT = 0;
    this.knocks = 0; this.lastKnock = -1e9;
    this.jolts = null; this.timers = [];
    this.next = rand(150, 300);
    // indoors: whether they sit in the window, at what and for how long, and what they mean to do after that
    this.home = { at: false, doing: 'pipe', t: 0, time: 6, plan: [], say: null, a: {} };
    this.answering = false;            // out there because somebody knocked
    this.toNote = false;               // something to be put down in the notebook
    this.unread = false;               // something in it that the player hasn't read
    this.lent = false;                 // the player has the notebook
    this.stool = 0;
  }

  soon(t, fn) { this.timers.push({ at: this.clock + t, fn }); }
  sound(name, opts) { const s = this.stage.board && this.stage.board.sound; if (s) s(name, opts); }

  // A new board means a new cabin: back indoors, door shut.
  place() {
    this.queue = []; this.step = null; this.out = false;
    this.root.visible = false;
    for (const o of Object.values(this.items)) o.visible = false;
    this.door = this.doorGoal = 0;
    this.knocks = 0; this.lastKnock = -1e9;
    this.jolts = null; this.timers = [];
    this.next = rand(150, 300);
    this.lampOn = 0; this.lamp.intensity = 0;
    const c = this.world.cabin;
    this.cabin = c ? { x: c.position.x, y: c.position.y, z: c.position.z, rot: c.rotation.y } : null;
    this.hinge = this.world.cabinDoor || null;
    if (this.hinge) this.hinge.rotation.y = 0;
    if (!this.cabin) return;
    const spot = (lx, lz) => { const v = new THREE.Vector3(lx, 0, lz).applyAxisAngle(Y, this.cabin.rot); return { x: this.cabin.x + v.x, z: this.cabin.z + v.z }; };
    this.spots = {
      in: spot(-0.35, 0.5), door: spot(-0.35, 1.08), step: spot(-0.35, 1.3), perch: spot(-0.35, 1.38), front: spot(-0.3, 1.75),
      pile: this.world.firewood ? { ...this.world.firewood } : null,
    };
    // at each window: the stool, where to stand and look out, and the way there from further in
    this.at = new Map(WINDOWS.map(w => [w, { seat: spot(w.seat.x, w.seat.z), stand: spot(w.stand.x, w.stand.z), way: w.way.map(p => spot(p.x, p.z)) }]));
    this.floorY = this.cabin.y + FLOOR;
    this.onFloor = new Set([...this.at.values()].flatMap(a => [a.seat, a.stand, ...a.way]));
    // the step and the doorway are on the cabin's footing; elsewhere they stand on the ground
    this.stepY = this.cabin.y + 0.29;
    this.onStep = new Set([this.spots.in, this.spots.door, this.spots.step, this.spots.perch]);
    // only go as far as is well clear of the board, as the camera sees it from either turn
    const clear = p => p && this.world.clearOfBoard(p.x, this.world.heightAt(p.x, p.z), p.z, 0.8, 0.25, 0.75);
    // beside the log pile, on the side towards the door, so they don't stand in it
    if (this.spots.pile) this.spots.pileSide = this.toward(this.spots.pile, this.spots.front, 0.68);
    for (const k of ['front', 'pileSide']) if (!clear(this.spots[k])) this.spots[k] = null;
    if (!this.spots.front) this.spots.pileSide = null;
    const L = this.stage.board.layout, n = this.stage.n, a = L.pos(0, 0), b = L.pos(n - 1, n - 1);
    this.boardMid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    this.tense = false;
    this.win = this.lookingIn();
    this.home.at = false; this.home.say = null; this.home.plan = [];
    if (this.stage.reduced || Math.random() < 0.6) this.sitDown(this.sitting()); else this.elsewhere(rand(4, 14));
    this.arrange(1);
  }

  toward(a, b, d) { const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1; return { x: a.x + (dx / l) * d, z: a.z + (dz / l) * d }; }
  groundY(p) { return this.onStep.has(p) ? this.stepY : this.onFloor.has(p) ? this.floorY : this.world.heightAt(p.x, p.z); }
  outYaw() { return this.cabin ? this.cabin.rot : 0; }
  cameraYaw() { return this.stage.camYaw ?? this.stage.yaw ?? 0; }
  // Out, or on the way; not just moving about indoors.
  busy() { return this.out || (!this.indoor && (this.queue.length > 0 || !!this.step)); }
  night() { return (this.world.nightness || 0) > 0.45; }

  // ---- indoors -------------------------------------------------------------------------------------

  // The window that the camera can see in at, as it stands.
  lookingIn() { return Math.abs(Math.sin(this.cameraYaw())) > 0.7 ? END : FRONT; }

  // Onto the stool at once, to one thing and then another.
  sitDown(plan, from = {}) {
    const h = this.home, p = this.at.get(this.win).seat;
    this.x = p.x; this.z = p.z; this.y = this.floorY;
    this.yaw = this.goal = this.outYaw() + this.win.facing;
    this.root.visible = true; this.out = false; this.indoor = false;
    h.at = true; h.say = null; h.a = from; h.plan = plan.slice(1); this.stool = 1;
    this.busyAt(plan[0]);
    this.pose('seated', 0.016, null);
    this.root.position.set(this.x, this.y, this.z);
    this.root.rotation.y = this.yaw;
  }
  // A while in the window: a few of the things that an old man does there.
  sitting() {
    const plan = [];
    for (let i = 1 + Math.floor(Math.random() * 2.4); i > 0; i--) plan.push(pick(['pipe', 'pipe', 'sip', 'whittle', 'look'].filter(d => d !== plan[plan.length - 1])));
    if (this.night() && Math.random() < 0.4) plan.push('doze');
    return plan;
  }

  busyAt(doing, time) {
    const h = this.home;
    h.doing = doing; h.t = 0; h.dip = rand(3, 5);
    h.time = time ?? ({ write: rand(13, 19), read: rand(4, 6), pipe: rand(14, 26), sip: rand(6, 9), whittle: rand(14, 24), look: rand(3, 6), doze: rand(25, 45) }[doing] || 5);
    for (const [k, o] of Object.entries(this.items)) o.visible = k === { write: 'quill', sip: 'cup', whittle: 'knife' }[doing];
  }

  // Further in, where nobody can see: for how long.
  elsewhere(time) {
    const h = this.home;
    h.at = false; h.say = null; h.plan = []; h.t = 0; h.time = time;
    this.root.visible = false; this.out = false; this.indoor = false;
    for (const o of Object.values(this.items)) o.visible = false;
  }

  // What next?
  pass(dt) {
    const h = this.home;
    h.t += dt;
    if (h.say && (h.say.t += dt) > h.say.time) { h.say = null; this.busyAt(h.doing, Math.max(3, h.time - h.t)); }
    if (this.toNote && h.at && h.doing !== 'write' && h.t > 1.2 && !h.say) { h.plan = []; this.busyAt('write'); return; }
    if (h.t < (this.toNote && !h.at ? Math.min(h.time, 1.6) : h.time)) return;
    if (!h.at) { this.turnUp(); return; }
    if (h.doing === 'write') { this.toNote = false; this.busyAt('read'); return; }       // blot it, and read it over
    if (h.plan.length) { this.busyAt(h.plan.shift()); return; }
    this.go([...this.leave(), { do: 'elsewhere' }]);
  }

  // Into view: to write, if there is something to; to sit a while; to look out; or to sweep up.
  turnUp() {
    const r = Math.random();
    if (this.toNote) this.go(this.come(['write']));
    else if (r < 0.45) this.go(this.come(this.sitting()));
    else if (r < 0.8) this.go([...this.stand(), { do: 'pose', pose: 'gaze', time: rand(9, 18) }, ...this.leave(), { do: 'elsewhere' }]);
    else this.go([...this.stand('broom'), { do: 'pose', pose: 'sweep', time: rand(5, 8) }, ...this.leave(), { do: 'elsewhere' }]);
  }
  go(steps) { this.queue = steps; this.step = null; this.indoor = true; }

  // The ways to the stool and to the sill, and back in from either.
  come(plan) {
    const p = this.at.get(this.win);
    return [{ do: 'appear', at: p.way[0], inside: true }, { do: 'walk', path: [p.way[1], p.seat], speed: 0.5, stool: 1 }, { do: 'face', yaw: this.outYaw() + this.win.facing }, { do: 'sitdown', time: 0.6, plan }];
  }
  // At the window on their feet: to look out of it, or, with a broom, with their back to it and the room before them.
  stand(item = null) {
    const p = this.at.get(this.win), yaw = this.outYaw() + this.win.out + (item ? Math.PI : 0);
    return [{ do: 'appear', at: p.way[0], inside: true, item }, { do: 'walk', path: [p.way[1], p.stand], speed: 0.5 }, { do: 'face', yaw }];
  }
  leave() {
    if (!this.root.visible || this.out) return this.home.at || !this.root.visible ? [] : [{ do: 'vanish' }];
    const p = this.at.get(this.win);
    return [...(this.home.at ? [{ do: 'rise', time: 0.55 }] : []), { do: 'walk', path: [p.way[1], p.way[0]], speed: 0.6 }, { do: 'vanish' }];
  }

  // The stool is drawn up and pushed in, the mug is on the table when it isn't in their hand, and the notebook
  // is shut, or open: while they are at it, and until what is in it has been read.
  arrange(dt) {
    const room = this.world.room, w = this.lookingIn();
    if (!room) return;
    if (w !== this.win) {                               // the camera has gone round: there they are, at the other window
      this.win = w;
      if (this.home.at) { const { doing, plan, t, time } = this.home; this.sitDown([doing, ...plan]); this.home.time = Math.max(2, time - t); }
      else if (this.indoor) this.elsewhere(rand(1, 3)), this.queue = [], this.step = null;
    }
    const goal = this.home.at || (this.step && this.step.stool) ? 1 : 0, k = this.stool + (goal - this.stool) * Math.min(1, dt * 5);
    this.stool = k;
    const under = (1 - k) * 0.2, end = w === END;
    room.stool.position.set(w.seat.x + (end ? 0 : under), FLOOR, w.seat.z - (end ? under : 0));
    room.mug.position.set(w.mug.x, BOOK_Y - 0.02, w.mug.z);
    room.mug.visible = !this.items.cup.visible;
    const open = (this.unread && !this.toNote) || (this.home.at && (this.home.doing === 'write' || this.home.doing === 'read'));
    room.open.visible = open && !this.lent; room.book.visible = !open && !this.lent;
    for (const o of [room.open, room.book]) { o.position.set(w.book.x, BOOK_Y, w.book.z); o.rotation.y = end ? Math.PI / 2 : 0; }
  }

  // Something happened over on the board: a look up from what they are at.
  notice() {
    const h = this.home;
    if (!h.at || this.stage.reduced || this.step || h.say || h.doing === 'write' || h.doing === 'look' || Math.random() < 0.5) return;
    h.plan.unshift(h.doing === 'doze' ? 'pipe' : h.doing);
    this.busyAt('look', rand(1.4, 2.4));
  }

  // There is something to put down in the notebook. It waits till they are in.
  jot() { this.toNote = !this.stage.reduced; }

  // Where the window is on the screen, for a tap on it (taps.js), and whether one at (px, py) is meant for it.
  windowSpot() {
    const c = this.world.cabin, w = this.lookingIn(), u = (w.from + w.to) / 2, y = (w.sill + w.top) / 2;
    return c ? c.localToWorld(w === END ? _lp.set(1.2, y, u) : _lp.set(u, y, 0.95)) : null;
  }
  windowAt() { const p = this.windowSpot(); return p ? this.stage.toScreen(p.x, p.y, p.z) : null; }
  onWindow(px, py) {
    const q = this.windowAt();
    return !!q && Math.hypot(q.x - px, q.y - py) <= Math.max(20, 0.42 / this.stage.view.s);
  }

  // ---- what they do --------------------------------------------------------------------------------

  // Out through the door (with the lantern after dark), a list of things to do, and back in.
  visit(things, { lantern = this.night(), quick = false, firm = false } = {}) {
    const s = this.spots;
    const up = this.leave();
    this.indoor = this.answering = false;
    this.queue = [
      { do: 'wait', time: up.length ? rand(0.25, 0.45) : quick ? rand(0.4, 0.7) : rand(0.9, 1.5) },
      ...up,
      ...(up.length ? [{ do: 'wait', time: quick ? 0.15 : 0.35 }] : []),
      { do: 'door', open: 1, speed: quick ? 3.4 : 2.2, sound: 'creak' },
      { do: 'appear', at: s.in, item: lantern ? 'lantern' : null },
      { do: 'walk', path: [s.door, s.step], speed: quick ? 0.55 : 0.4 },
      ...things,
      { do: 'face', yaw: this.outYaw() + Math.PI },
      { do: 'walk', path: [s.door, s.in], speed: quick ? 0.55 : 0.42 },
      { do: 'vanish' },
      { do: 'door', open: 0, speed: firm ? 5 : 2.4, sound: firm ? 'door-shut' : 'door-close' },
      { do: 'elsewhere' },
    ];
    this.step = null;
  }

  // Someone knocked: the cabin was tapped.
  knock() {
    if (!this.cabin || !this.hinge) return false;
    const now = this.clock;
    if (now - this.lastKnock > 45) this.knocks = 0;
    // one knock at a time: a hand still on the door is not another hand
    if (this.jolts && now < this.jolts[this.jolts.length - 1][0] + 0.12) return true;
    const waiting = !this.busy(), tune = waiting && this.knocks >= 3;
    const raps = this.out ? SOFTLY : tune ? SHAVE : RAPS[waiting ? this.knocks : Math.floor(Math.random() * 2)];
    const cab = this.cabin, pan = this.stage.fauna.pan(cab.x, cab.y ?? 0, cab.z);
    this.sound('knock', { at: raps, pan });
    this.thud(this.knocks, raps);
    this.lastKnock = now;
    if (tune) {
      const back = Q * 5;                                    // on the beat: two bits, from the other side of the door
      this.soon(back, () => { this.sound('knock', { at: BITS, inside: true, pan }); if (!this.stage.reduced) this.jolts = BITS.map(([d]) => [this.clock + d, 0.4]); });
    }
    if (this.stage.reduced) return true;
    if (this.out) {                                         // already out: they turn and look your way
      this.answering = true;
      if (this.step && this.step.do !== 'walk') this.queue.unshift({ do: 'face', yaw: this.cameraYaw() }, { do: 'pose', pose: 'look', time: 1.4 }), this.step = null;
      return true;
    }
    if (this.busy()) return true;                           // on their way already
    this.knocks++;
    const cam = () => ({ do: 'face', yaw: this.cameraYaw() });
    if (this.knocks === 1) {
      this.visit([{ do: 'pose', pose: 'look', time: 2.6 }, cam(), { do: 'pose', pose: 'shrug', time: 1.5 }, { do: 'pose', pose: 'idle', time: 0.5 }]);
      this.answering = true;
    } else if (this.knocks === 2) {
      this.visit([cam(), { do: 'pose', pose: 'hips', time: 1.8 }, { do: 'pose', pose: 'shake', time: 1.4 }], { quick: true, firm: true });
      this.answering = true;
    } else if (this.knocks === 3) {
      const up = this.leave();
      this.indoor = false;
      this.queue = [
        { do: 'wait', time: up.length ? 0.5 : rand(1.2, 1.8) },
        ...up,
        { do: 'wait', time: 0.4 },
        { do: 'door', open: 0.32, speed: 1.6, sound: 'creak' },
        { do: 'appear', at: this.spots.in },
        { do: 'face', yaw: this.outYaw() },
        { do: 'wait', time: 1.3 },
        { do: 'vanish' },
        { do: 'door', open: 0, speed: 5, sound: 'door-shut' },
        { do: 'elsewhere' },
      ];
      this.step = null;
    }
    return true;
  }

  // The knock lands: the door rattles in its frame with each rap and the cabin gives a little jolt on
  // its footing; dust puffs off the step and sifts down from the lintel, bits of moss drop off the eaves
  // (more, the harder they knock), a puff of soot is shaken out of the chimney, and now and then a bird
  // that was sitting on the roof takes off. All before anyone has come to the door.
  thud(firm, raps = RAPS[0]) {
    const cab = this.world.cabin, fx = this.stage.fx;
    if (this.stage.reduced || !cab) return;
    this.jolts = raps.map(([d, v]) => [this.clock + d, v]);
    cab.updateMatrixWorld(true);
    const at = (x, y, z) => cab.localToWorld(_lp.set(x, y, z)).clone();
    for (let i = 0; i < 7 + 3 * Math.min(firm, 2); i++) {
      const p = at(-0.35 + rand(-0.27, 0.27), 1.12, 1.04 + rand(0, 0.06));
      fx.emit(p.x, p.y, p.z, { vx: rand(-0.04, 0.04), vy: rand(-0.12, 0), vz: rand(-0.01, 0.06), color: pick([0xcdb894, 0xb9a27a, 0xe0d2b4]), size: 1, life: rand(1.2, 2), gravity: 0.35, drag: 1.2 });
    }
    for (const [d] of raps) for (let i = 0; i < 3; i++) {
      const p = at(-0.35 + rand(-0.25, 0.25), 0.3, 1.3 + rand(0, 0.15));
      this.soon(d, () => fx.emit(p.x, p.y, p.z, { vx: rand(-0.12, 0.12), vy: rand(0.06, 0.16), vz: rand(0.04, 0.16), color: pick([0xd8c8a8, 0xc8b490]), size: 2, life: rand(0.8, 1.2), alpha: 0.55, drag: 1.6, shrink: -1.2 }));
    }
    for (let r = 0; r < 2 + Math.min(firm, 2); r++) {
      const p = at(CHIMNEY.x + rand(-0.08, 0.08), CHIMNEY.y, CHIMNEY.z);
      this.soon(0.1 + r * 0.17, () => fx.emit(p.x, p.y, p.z, { vx: rand(0.1, 0.25), vy: rand(0.5, 0.8), vz: rand(-0.08, 0.08), color: pick([0x7a746c, 0x6c665f, 0x8a847c]), size: 3, life: 2.4, alpha: 0.75, shrink: -2 }));
    }
    for (let i = 0; i < 2 + 3 * Math.min(firm, 2); i++) {
      const p = at(-0.35 + rand(-0.6, 0.35), 1.6, 1.12);
      fx.emit(p.x, p.y, p.z, { vx: rand(-0.05, 0.05), vy: rand(0, 0.1), vz: rand(0.02, 0.1), color: pick([0x4e6b34, 0x6b4a2a, 0x5f7a3a]), size: 1, life: rand(1, 1.5), gravity: 2.2, drag: 0.5 });
    }
    const night = this.night();
    if (!this.out && Math.random() < (night ? 0.18 : 0.35) && this.clock - (this.flushed || -99) > 20) {
      this.flushed = this.clock;
      this.stage.fauna.flushBird(at(rand(-0.7, 0.7), 2.5, rand(-0.1, 0.1)), 1 + Math.floor(Math.random() * 2), 0.25);
    }
  }

  // A game was won: out onto the step to clap.
  celebrate() {
    if (!this.cabin || this.stage.reduced || Math.random() < 0.3) return;     // most games, not every one
    if (this.out) { this.queue.unshift({ do: 'face', yaw: this.cameraYaw() }, { do: 'pose', pose: 'clap', time: 3.2 }); this.step = null; return; }
    if (this.busy()) return;
    this.visit([{ do: 'face', yaw: this.cameraYaw() }, { do: 'pose', pose: 'clap', time: 3.6 }, { do: 'pose', pose: 'idle', time: 0.6 }], { quick: true });
    this.queue[0].time = 1.4;
  }

  // The coach has spoken. Out already, they turn to you and show what they make of it; indoors, they come out to
  // say it the first time, and after that only every few minutes, and stay a while to watch.
  speak(mood) {
    if (!this.cabin || this.stage.reduced) return;
    const [pose, time] = SAYING[mood] || SAYING.plain, say = [{ do: 'face', yaw: this.cameraYaw() }, { do: 'pose', pose, time }];
    if (this.out) { this.aside(say); return; }
    if (this.busy()) return;
    if (this.clock < (this.nextSay || 0)) {               // from the window, then, if they are there or near it
      const h = this.home, gaze = { do: 'pose', pose: 'gaze', time: rand(6, 10) };
      if (h.at) { if (!this.step) { h.say = { pose, time, t: 0 }; for (const o of Object.values(this.items)) o.visible = false; } }
      else if (!this.indoor && !this.toNote && Math.random() < 0.5) this.go([...this.stand(), ...say, gaze, ...this.leave(), { do: 'elsewhere' }]);
      else if (this.step && this.step.pose === 'gaze') this.queue.unshift(...say, gaze), this.step = null;
      return;
    }
    this.nextSay = this.clock + rand(170, 280);
    this.visit([...say, { do: 'face', at: this.boardMid }, { do: 'pose', pose: 'fold', time: rand(14, 22) }, { do: 'pose', pose: 'idle', time: 0.5 }], { quick: true });
  }

  // Someone new to be shown round: out onto the step to wave, and there to stay for as long as it takes.
  greet() {
    if (!this.cabin || this.stage.reduced) return;
    const wave = [{ do: 'face', yaw: this.cameraYaw() }, { do: 'pose', pose: 'wave', time: 2.6 }];
    if (this.out) { this.aside(wave); return; }
    this.visit([...wave, { do: 'face', at: this.boardMid }, { do: 'pose', pose: 'fold', time: 80 }, { do: 'pose', pose: 'idle', time: 0.5 }], { quick: true });
  }

  // Break off for a moment to do these things, then go back to what they were at; not while they are walking.
  aside(things) {
    if (!this.step || this.step.do !== 'pose' || things.some(t => t.pose === this.step.pose)) return false;
    const left = this.step.time - this.t;
    this.queue.unshift(...things);
    if (left > 0.6 && !Object.values(SAYING).some(([pose]) => pose === this.step.pose)) this.queue.splice(things.length, 0, { ...this.step, time: left });
    this.step = null;
    return true;
  }

  // Something to do of their own accord, as suits the hour.
  routine() {
    const s = this.spots, night = this.night();
    const options = [];
    if (night) {
      if (s.front) options.push({ w: 3, go: () => this.visit([{ do: 'walk', path: [s.front], speed: 0.33 }, { do: 'face', yaw: this.outYaw() + rand(-0.8, 0.8) }, { do: 'pose', pose: 'stars', time: rand(12, 18) }, { do: 'pose', pose: 'idle', time: 0.8 }, { do: 'walk', path: [s.step], speed: 0.36 }], { lantern: true }) });
      options.push({ w: 2, go: () => this.sitOut(true) });
    } else {
      options.push({ w: 3, go: () => this.visit([{ do: 'item', item: 'broom' }, { do: 'face', yaw: this.outYaw() + 0.9 }, { do: 'pose', pose: 'sweep', time: rand(6, 9) }, { do: 'item', item: null }]) });
      options.push({ w: 3, go: () => this.sitOut(false) });
      if (s.pileSide) options.push({ w: 2, go: () => this.visit([{ do: 'walk', path: [s.front, s.pileSide], speed: 0.36 }, { do: 'face', at: s.pile }, { do: 'pose', pose: 'stoop', time: 1.1 }, { do: 'item', item: 'log' }, { do: 'pose', pose: 'carry', time: 0.4 }, { do: 'walk', path: [s.front, s.step], speed: 0.32, carry: true }], { lantern: false }) });
    }
    let r = Math.random() * options.reduce((a, o) => a + o.w, 0);
    for (const o of options) { r -= o.w; if (r <= 0) { o.go(); return; } }
  }

  // Out to sit on the edge of the step a while with the pipe.
  sitOut(lantern) {
    this.visit([{ do: 'walk', path: [this.spots.perch], speed: 0.3 }, { do: 'face', yaw: this.outYaw() }, { do: 'pose', pose: 'sit', time: rand(12, 20) }, { do: 'pose', pose: 'idle', time: 0.5 }, { do: 'walk', path: [this.spots.step], speed: 0.3 }], { lantern });
  }

  // A side is one move from crossing: now and then they come out onto the step to watch, arms folded.
  tension(on) {
    const was = this.tense;
    this.tense = !!on;
    if (!on || was || !this.cabin || this.stage.reduced || this.busy() || Math.random() < 0.45) return;
    this.visit([{ do: 'face', at: this.boardMid }, { do: 'pose', pose: 'fold', time: rand(12, 18) }, { do: 'pose', pose: 'idle', time: 0.5 }], { lantern: false });
  }

  // For a picture (album.js): in a pose of theirs at `t` seconds into it, until the next frame.
  strike(name, t) { const was = this.t; this.t = t; this.pose(name, 0, { do: 'pose', pose: name, time: 2 * t }); this.t = was; }
  // And where two people would stand for one in front of the cabin, either side of the door.
  together() {
    const c = this.cabin, yaw = c.rot, v = new THREE.Vector3();
    return [-0.3, 0.3].map(x => { v.set(-0.1 + x, 0, 1.85).applyAxisAngle(Y, yaw); const p = { x: c.x + v.x, z: c.z + v.z }; return { ...p, y: this.world.heightAt(p.x, p.z), yaw: yaw - x * 0.5 }; });
  }

  // A tap on screen: if it lands on them while they are out, they wave.
  pokeAt(px, py) {
    if (!this.root.visible || !this.out) return false;
    const q = this.stage.toScreen(this.x, this.y + 0.45, this.z);
    const r = Math.max(18, 0.4 / this.stage.view.s);
    if (Math.hypot(q.x - px, q.y - py) > r) return false;
    if (!this.stage.reduced) this.stage.fauna.surprise({ x: this.x, y: this.y + 0.78, z: this.z }, 0.12);
    if (this.step && (this.step.do === 'walk' || this.step.pose === 'wave')) return true;
    if (this.step && this.step.pose === 'stars') this.stage.moment('dark'); else if (this.answering) this.stage.moment('knock');
    this.queue.unshift({ do: 'face', yaw: this.cameraYaw() }, { do: 'pose', pose: 'wave', time: 1.8 });
    if (this.step && this.step.do === 'pose' && this.step.time - this.t > 0.6) this.queue.splice(2, 0, { ...this.step, time: this.step.time - this.t });
    this.step = null;
    return true;
  }

  // ---- per frame -----------------------------------------------------------------------------------

  update(dt) {
    if (!this.cabin) return;
    this.clock += dt;
    this.arrange(dt);
    if (this.stage.reduced && !this.busy()) {
      this.setDoor(0);
      if (!this.home.still) { this.queue = []; this.step = null; this.sitDown(['pipe']); this.home.time = 1e9; this.home.still = true; }
      return;
    }
    if (this.home.still) { this.home.still = false; this.busyAt('pipe'); }
    if (!this.busy()) {
      if (!this.step && !this.queue.length) this.pass(dt);
      this.next -= dt;
      if (this.next <= 0 && !this.toNote) { this.next = rand(160, 320); this.routine(); }
    }
    // the door eases to where it is going
    if (this.door !== this.doorGoal) {
      const d = this.doorGoal - this.door, k = dt * this.doorSpeed;
      this.setDoor(Math.abs(d) <= k ? this.doorGoal : this.door + Math.sign(d) * k);
    }
    if (this.jolts) this.rattle();
    if (this.timers.length) { const due = this.timers.filter(t => t.at <= this.clock); this.timers = this.timers.filter(t => t.at > this.clock); for (const t of due) t.fn(); }
    if (!this.step && this.queue.length) { this.step = this.queue.shift(); this.t = 0; this.start(this.step); }
    const s = this.step;
    let pose = this.home.at ? 'seated' : this.posing, walking = false;
    if (s) {
      this.t += dt;
      if (s.do === 'wait') { if (this.t >= s.time) this.step = null; }
      else if (s.do === 'rise' || s.do === 'sitdown') {
        pose = s.do;
        if (this.t >= s.time) { this.step = null; if (s.do === 'sitdown') this.sitDown(s.plan, { lean: 0.06, hx: 0.13, hy: 0, hz: 0, rx: -1.1, rz: 0, lx: -1.1, lz: 0 }); }
      }
      else if (s.do === 'door') { if (this.door === this.doorGoal) this.step = null; }
      else if (s.do === 'walk') {
        walking = true;
        const p = s.path[s.k];
        const tx = p.x, tz = p.z, dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz);
        if (d > 1e-4) this.goal = Math.atan2(dx, dz);
        const v = s.speed * clamp(Math.cos(wrap(this.goal - this.yaw)), 0.25, 1);
        if (d <= v * dt) { this.x = tx; this.z = tz; s.k++; if (s.k >= s.path.length) this.step = null; }
        else { this.x += (dx / d) * v * dt; this.z += (dz / d) * v * dt; }
        this.y = lerp(this.y, this.groundY(p), Math.min(1, dt * 8));
        this.gait += (v * dt) / 0.16;
        pose = s.carry ? 'carry' : 'walk';
      } else if (s.do === 'face') {
        if (Math.abs(wrap(this.goal - this.yaw)) < 0.05 || this.t > 1.2) this.step = null;
      } else if (s.do === 'pose') {
        pose = s.pose;
        if (this.t >= s.time) { this.step = null; if (s.pose !== 'carry') this.posing = 'idle'; }
      } else this.step = null;
    }
    this.yaw += wrap(this.goal - this.yaw) * Math.min(1, dt * (walking ? 6 : 4));
    this.pose(pose, dt, s);
    this.root.position.set(this.x, this.y, this.z);
    this.root.rotation.y = this.yaw;
    this.lantern(dt);
  }

  // A warm pool of light around them while they carry the lantern, set a little out from their side
  // so it falls on the ground rather than glaring on their coat.
  lantern(dt) {
    const lit = this.out && this.items.lantern.visible;
    this.lampOn = lit ? Math.min(1, this.lampOn + dt * 3) : Math.max(0, this.lampOn - dt * 5);
    if (this.lampOn <= 0) { this.lamp.intensity = 0; return; }
    this.root.updateMatrixWorld(true);
    _lp.set(0, -0.28, 0.02);
    this.items.lantern.localToWorld(_lp);
    const dx = _lp.x - this.x, dz = _lp.z - this.z, d = Math.hypot(dx, dz) || 1;
    this.lamp.position.set(_lp.x + (dx / d) * 0.12, _lp.y - 0.04, _lp.z + (dz / d) * 0.12);
    const t = this.clock, f = 0.9 + Math.sin(t * 11) * 0.06 + Math.sin(t * 17.3) * 0.04;
    this.lamp.intensity = 0.42 * this.lampOn * f;
  }

  start(s) {
    if (s.do === 'door') { this.doorGoal = s.open * CABIN_DOOR.open; this.doorSpeed = s.speed || 2.4; if (s.sound) this.sound(s.sound); }
    else if (s.do === 'rise') { this.home.at = false; this.home.say = null; this.posing = 'idle'; for (const o of Object.values(this.items)) o.visible = false; }
    else if (s.do === 'appear') {
      const p = s.at;
      this.x = p.x; this.z = p.z; this.y = this.groundY(p);
      this.yaw = this.goal = s.yaw ?? this.outYaw();
      this.root.visible = true; this.out = !s.inside;
      for (const [k, o] of Object.entries(this.items)) o.visible = k === s.item;
      this.posing = 'idle';
    } else if (s.do === 'vanish') {
      this.root.visible = false; this.out = false;
      for (const o of Object.values(this.items)) o.visible = false;
    } else if (s.do === 'elsewhere') { this.elsewhere(rand(11, 32)); }
    else if (s.do === 'walk') { s.k = 0; }
    else if (s.do === 'face') { this.goal = s.at ? Math.atan2(s.at.x - this.x, s.at.z - this.z) : s.yaw; }
    else if (s.do === 'item') { for (const [k, o] of Object.entries(this.items)) o.visible = k === s.item; this.posing = s.item === 'log' ? 'carry' : 'idle'; }
    else if (s.do === 'pose') { s.t0 = this.clock; if (s.pose === 'clap') this.claps = 0; }
  }

  setDoor(a) {
    this.door = a;
    if (this.hinge) this.hinge.rotation.y = a;
  }

  // Each rap of a knock: the door shivers in its frame, and the cabin settles a hair on its footing.
  rattle() {
    let off = 0, sq = 0;
    for (const [jt, v] of this.jolts) {
      const u = this.clock - jt;
      if (u < 0 || u > 0.6) continue;
      const e = Math.exp(-u * 18);
      off += 0.11 * v * e * Math.cos(u * 48);
      sq += 0.014 * v * e * Math.cos(u * 30);
    }
    const cab = this.world.cabin, done = this.clock - this.jolts[this.jolts.length - 1][0] > 0.6;
    if (done) { off = sq = 0; this.jolts = null; }
    if (this.hinge) this.hinge.rotation.y = this.door + off;
    if (cab) cab.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5);
  }

  // Limbs from rest, then the pose.
  pose(name, dt, s) {
    const { legL, legR, armL, armR, head, body } = this;
    legL.rotation.set(0, 0, 0); legR.rotation.set(0, 0, 0);
    armL.rotation.set(0, 0, 0); armR.rotation.set(0, 0, 0);
    head.rotation.set(0, 0, 0); body.position.set(0, 0, 0); body.rotation.set(0, 0, 0);
    if (this.torso.rotation.x) this.lean(0);
    const t = this.clock, u = s && s.do === 'pose' ? this.t : 0;
    const holding = this.items.lantern.visible ? 'lantern' : this.items.broom.visible ? 'broom' : null;
    body.rotation.x = 0.06;                      // a little stoop with the years
    if (name === 'seated') { this.poseSeated(dt); return; }
    if (name === 'rise' || name === 'sitdown') {
      const v = Math.min(1, u01(this.t / s.time)), k = name === 'rise' ? 1 - v : v;
      legL.rotation.x = -1.42 * k; legR.rotation.x = -1.36 * k;
      body.position.y = 0.055 * k; body.rotation.x = 0.06 + 0.3 * Math.sin(v * Math.PI);
      armL.rotation.x = armR.rotation.x = -1.1 * k;
      head.rotation.x = 0.1 * k;
    } else if (name === 'walk' || name === 'carry') {
      const ph = this.gait * Math.PI;
      legL.rotation.x = Math.sin(ph) * 0.55; legR.rotation.x = -Math.sin(ph) * 0.55;
      body.position.y = Math.abs(Math.sin(ph)) * 0.018;
      if (name === 'carry') { armL.rotation.x = armR.rotation.x = -1.15; armL.rotation.z = 0.25; armR.rotation.z = -0.25; }
      else { armL.rotation.x = -Math.sin(ph) * 0.4; armR.rotation.x = holding ? -0.35 : Math.sin(ph) * 0.4; }
    } else if (name === 'look') {
      head.rotation.y = Math.sin(u * 2.2) * 0.75;
      head.rotation.x = -0.05;
      armL.rotation.x = -0.1; if (!holding) armR.rotation.x = -0.1;
    } else if (name === 'shrug') {
      const k = Math.min(1, u / 0.35) * (u > s.time - 0.35 ? Math.max(0, (s.time - u) / 0.35) : 1);
      armL.rotation.z = -0.95 * k; armR.rotation.z = holding ? 0 : 0.95 * k;
      armL.rotation.x = -0.7 * k; if (!holding) armR.rotation.x = -0.7 * k;
      head.rotation.z = 0.16 * k; body.position.y = 0.012 * k;
    } else if (name === 'hips') {
      armL.rotation.z = -0.62; armR.rotation.z = holding ? 0 : 0.62;
      armL.rotation.x = 0.25; if (!holding) armR.rotation.x = 0.25;
      body.rotation.x = -0.02; head.rotation.x = 0.06;
    } else if (name === 'shake') {
      armL.rotation.z = -0.62; armR.rotation.z = holding ? 0 : 0.62;
      armL.rotation.x = 0.25; if (!holding) armR.rotation.x = 0.25;
      head.rotation.y = Math.sin(u * 10) * 0.32 * Math.max(0, 1 - u / s.time);
    } else if (name === 'clap') {
      const c = (Math.sin(u * 13) + 1) / 2;
      armL.rotation.x = armR.rotation.x = -1.25;
      armL.rotation.z = -(0.08 + 0.28 * c); armR.rotation.z = 0.08 + 0.28 * c;
      head.rotation.x = -0.12;
      const n = Math.floor((u * 13 + Math.PI / 2) / TAU);
      if (n > (this.claps || 0)) { this.claps = n; if (n <= 8) this.sound('clap'); }
    } else if (name === 'wave') {
      armR.rotation.z = 2.55 + Math.sin(u * 9) * 0.32;
      head.rotation.z = -0.08; head.rotation.x = -0.08;
      if (holding === 'lantern') this.items.lantern.visible = true;
    } else if (name === 'tell' || name === 'nod') {
      // making a point: a hand held out that beats time, and the head with it
      const k = Math.min(1, u / 0.3) * Math.min(1, Math.max(0, (s.time - u) / 0.3)), beat = Math.max(0, Math.sin(u * 7.5));
      head.rotation.x = (0.04 + 0.2 * beat) * k; head.rotation.y = Math.sin(u * 1.7) * 0.1 * k;
      if (name === 'tell') { armL.rotation.x = -(0.85 + 0.25 * beat) * k; armL.rotation.z = -0.3 * k; }
    } else if (name === 'sweep') {
      const w = Math.sin(u * 3.4);
      armR.rotation.x = -0.35 + w * 0.3; armL.rotation.x = -0.6 + w * 0.3;
      armL.rotation.z = 0.4;
      body.rotation.x = 0.12; head.rotation.x = 0.12;
      if (!this.indoor && Math.random() < dt * 3 * Math.abs(w)) this.dust();
    } else if (name === 'sit') {
      const k = Math.min(1, u / 0.6) * Math.min(1, Math.max(0, (s.time - u) / 0.6));
      legL.rotation.x = -1.05 * k; legR.rotation.x = -0.95 * k;
      body.position.y = -0.135 * k;
      body.rotation.x = 0.06 + 0.06 * k;
      armL.rotation.x = -0.45 * k; armR.rotation.x = (holding ? -0.35 : -0.5) * k;
      armL.rotation.z = 0.2 * k;
      head.rotation.x = -0.04 * k; head.rotation.y = Math.sin(u * 0.3) * 0.35 * k;
      if (k > 0.9 && Math.random() < dt * 0.45) this.puff();
    } else if (name === 'fold') {
      armL.rotation.x = -1.3; armL.rotation.z = 0.62;
      armR.rotation.x = -1.2; armR.rotation.z = -0.62;
      head.rotation.y = Math.sin(u * 0.4) * 0.2; head.rotation.x = 0.04;
      body.position.y = Math.sin(t * 1.6) * 0.003;
      if (Math.random() < dt * 0.25) this.puff();
    } else if (name === 'gaze') {
      // leaning on the window sill, following what goes on out there
      const k = Math.min(1, u / 0.5) * Math.min(1, Math.max(0, (s.time - u) / 0.5));
      armL.rotation.x = armR.rotation.x = -1.2 * k; armL.rotation.z = 0.42 * k; armR.rotation.z = -0.42 * k;
      body.position.y = Math.sin(t * 1.6) * 0.003; body.rotation.x = 0.06 + 0.1 * k;
      head.rotation.y = Math.sin(u * 0.33) * 0.4 * k; head.rotation.x = (-0.42 + Math.sin(u * 0.21) * 0.08) * k;
      if (Math.random() < dt * 0.2) this.puff();
    } else if (name === 'stars') {
      // pointing out a star or two with the free hand, the lantern held low at their side
      const p = clamp(Math.sin(u * 0.5 - 0.4) * 1.7, 0, 1) * Math.min(1, u / 0.8);
      armL.rotation.x = -0.1 - 2.45 * p; armL.rotation.z = -0.15 * p;
      armR.rotation.x = -0.22;
      head.rotation.x = -0.55 - 0.1 * p + Math.sin(u * 0.6) * 0.05;
      head.rotation.y = Math.sin(u * 0.35) * 0.4;
      body.rotation.x = -0.06;
    } else if (name === 'stoop') {
      const k = Math.sin(Math.min(1, u / s.time) * Math.PI);
      body.rotation.x = 0.06 + 0.75 * k; armL.rotation.x = armR.rotation.x = -1.1 * k;
      legL.rotation.x = legR.rotation.x = -0.25 * k; body.position.y = -0.03 * k;
    } else {
      // standing: a slow breath, the head turning a little now and then
      body.position.y = Math.sin(t * 1.6) * 0.003;
      head.rotation.y = Math.sin(t * 0.37) * 0.12;
      if (holding) armR.rotation.x = -0.35;
    }
    if (holding === 'lantern' && name !== 'stars' && name !== 'wave' && name !== 'clap') { armR.rotation.x = Math.min(armR.rotation.x, -0.35); armR.rotation.z = 0; }
    // the lantern's flame breathes
    if (this.items.lantern.visible) { const f = 0.85 + Math.sin(t * 11) * 0.08 + Math.sin(t * 17) * 0.05; this.glowMat.color.setRGB(1, 0.77 * f, 0.42 * f); }
  }

  // Sitting at the table: every joint eases to where the moment wants it, so one thing runs into the next.
  poseSeated(dt) {
    const h = this.home, t = this.clock, w = { lean: 0.2, hx: 0.24, hy: 0, hz: 0, rx: -1.15, rz: -0.12, lx: -1.1, lz: 0.22 };
    const say = h.say, what = say ? 'say' : h.doing, u = h.t;
    if (what === 'write') {
      // along the line in small strokes, back to the start of the next; now and then to the inkpot
      const cycle = u % h.dip, dipping = cycle > h.dip - 0.9;
      if (dipping) { w.rz = 0.42; w.rx = -1.3 + Math.sin((cycle - h.dip + 0.9) * 7) * 0.1; w.hy = -0.22; w.hx = 0.2; }
      else {
        const line = (cycle % 1.5) / 1.5, k = line < 0.86 ? line / 0.86 : (1 - line) / 0.14;
        w.rz = 0.1 - 0.42 * k + Math.sin(t * 23) * 0.035; w.rx = -1.2 + Math.sin(t * 17) * 0.05;
        w.hy = 0.1 - 0.16 * k; w.hx = 0.36; w.lean = 0.26;
      }
    } else if (what === 'pipe') {
      // sitting back; a hand to the pipe now and then, and a puff
      const c = u % 7, up = c > 4.6 && c < 6.2;
      w.lean = -0.02; w.hx = 0.02 + Math.sin(u * 0.4) * 0.04; w.hy = Math.sin(u * 0.27) * 0.4; w.rx = up ? -2.05 : -0.75; w.rz = up ? -0.42 : -0.1; w.lx = -0.7; w.lz = 0.1;
    } else if (what === 'sip') {
      const c = (u % 3.4) / 3.4, up = c > 0.45 && c < 0.82;
      w.lean = 0.02; w.rx = up ? -2.1 : -1.05; w.rz = up ? -0.45 : -0.08; w.hx = up ? -0.12 : 0.1; w.lx = -0.8; w.hy = up ? 0 : Math.sin(u * 0.6) * 0.2;
    } else if (what === 'whittle') {
      // short strokes away from them, and a turn of the wood to see how it is coming on
      const c = u % 5, turn = c > 4.1, k = Math.max(0, Math.sin(u * 5.2));
      w.lean = 0.14; w.hx = 0.34; w.lx = -1.2; w.lz = 0.42; w.rx = turn ? -1.45 : -1.05 - 0.3 * k; w.rz = turn ? -0.3 : -0.42 + 0.14 * k; w.hy = turn ? 0.12 : 0;
      if (!turn && k > 0.95 && Math.random() < dt * 4) this.shaving();
    } else if (what === 'look') {
      w.hx = -0.02; w.hy = wrap(Math.atan2(this.boardMid.x - this.x, this.boardMid.z - this.z) - this.yaw) * 0.7; w.hy = clamp(w.hy, -1.1, 1.1); w.lean = 0.12;
    } else if (what === 'doze') {
      w.hx = 0.5 + Math.sin(t * 1.1) * 0.06; w.lean = 0.24 + Math.sin(t * 1.1) * 0.015; w.hz = 0.12; w.rx = -0.8; w.lx = -0.8;
    } else if (what === 'say') {
      const beat = Math.max(0, Math.sin(say.t * 7.5));
      w.hy = clamp(wrap(this.cameraYaw() - this.yaw) * 0.75, -1, 1); w.hx = -0.06 + 0.14 * beat; w.lean = 0.06;
      if (say.pose === 'shake') { w.hy += Math.sin(say.t * 10) * 0.28; }
      else if (say.pose === 'wave') { w.rx = -2.6; w.rz = 0.4 + Math.sin(say.t * 9) * 0.3; }
      else if (say.pose === 'shrug') { w.rx = w.lx = -0.8; w.rz = 0.75; w.lz = -0.75; w.hz = 0.14; }
      else if (say.pose !== 'nod') { w.lx = -1.05 - 0.3 * beat; w.lz = -0.3; }
    } else {
      // reading it over
      w.hx = 0.34; w.hy = Math.sin(u * 1.6) * 0.07; w.rz = 0.05; w.lean = 0.24;
    }
    const a = h.a, k = 1 - Math.exp(-dt * (what === 'write' || what === 'whittle' ? 13 : 6));
    for (const key of Object.keys(w)) a[key] = key in a ? a[key] + (w[key] - a[key]) * k : w[key];
    const { legL, legR, armL, armR, head, body } = this;
    legL.rotation.x = -1.42; legR.rotation.x = -1.36;
    body.position.y = 0.055 + Math.sin(t * 1.5) * 0.002;
    body.rotation.x = 0; this.lean(a.lean);
    armR.rotation.set(a.rx, 0, a.rz); armL.rotation.set(a.lx, 0, a.lz);
    head.rotation.set(a.hx - a.lean * 0.5, a.hy, a.hz);
    if (what === 'pipe' && !h.still && u % 7 > 6.2 && Math.random() < dt * 3) this.puff();
  }
  // From the hips up: the legs stay where they are under the desk.
  lean(a) {
    this.torso.rotation.x = a;
    const up = y => y * Math.cos(a), out = y => y * Math.sin(a);
    this.armL.position.set(-0.15, HIP + up(0.185), out(0.185)); this.armR.position.set(0.15, HIP + up(0.185), out(0.185));
    this.head.position.set(0, HIP + up(0.2), out(0.2));
  }

  // A puff of pipe smoke, and dust off the step.
  puff() {
    const v = new THREE.Vector3(0.045, HIP + 0.2 + 0.07, 0.16).applyAxisAngle(Y, this.yaw).multiplyScalar(SCALE);
    this.fx.emit(this.x + v.x, this.y + v.y + this.body.position.y * SCALE, this.z + v.z, { vx: 0.05, vy: 0.22, vz: -0.02, color: 0xd8d4ce, size: 2, life: 2.4, alpha: 0.6, shrink: -1.5, drag: 0.4 });
  }
  shaving() {
    const v = new THREE.Vector3(0.02, HIP + 0.14, 0.26).applyAxisAngle(Y, this.yaw).multiplyScalar(SCALE);
    this.fx.emit(this.x + v.x, this.y + v.y, this.z + v.z, { vx: (Math.random() - 0.5) * 0.2, vy: 0.12, vz: (Math.random() - 0.5) * 0.2, color: 0xe2c08a, size: 1, life: 0.6, gravity: 1.2, drag: 0.5 });
  }
  dust() {
    const v = new THREE.Vector3(0.15, 0, 0.32).applyAxisAngle(Y, this.yaw).multiplyScalar(SCALE);
    this.fx.emit(this.x + v.x, this.y + 0.03, this.z + v.z, { vx: (Math.random() - 0.5) * 0.25, vy: 0.18 + Math.random() * 0.15, vz: (Math.random() - 0.5) * 0.25, color: Math.random() < 0.5 ? 0xbfa987 : 0xa38e6c, size: 1, life: 0.9, gravity: 0.5, drag: 0.8, alpha: 0.9 });
  }

  // for tests
  state() { return { out: this.out, indoors: this.home.at ? this.home.doing : this.step && this.indoor ? this.step.pose || this.step.do : null, note: this.toNote, step: this.step && (this.step.pose || this.step.do), queue: this.queue.length, door: +this.door.toFixed(2), knocks: this.knocks, x: +this.x.toFixed(2), z: +this.z.toFixed(2), spots: Object.fromEntries(Object.entries(this.spots || {}).map(([k, v]) => [k, !!v])) }; }
}
