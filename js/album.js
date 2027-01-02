// The photos inside the cover of the old man's notebook. There are six to be had, each of the people of the
// gorge, and each taken when the player has brought something about. The game takes them itself, through a
// camera of its own down among them, so they show this player's board, at that hour of the day.
//
// Whoever sees such a moment coming says so with `take(id)`; the picture is taken when it looks its best, while
// the game goes on. The notebook keeps it (notebook.js), and nothing is said about it but for a click.

import THREE from './three.js';
import { safely } from './safely.js';

export const PHOTO_W = 192, PHOTO_H = 144;
const AWAY = 60;                          // as far off as the game's own camera stands, so that the haze is the same
const REACH = 6;                          // what stands nearer to the camera than this, from the one in the picture, is left out
// Which way round them to stand, off the way they face: three-quarters on, then whatever gives a clear view.
const TURNS = [0.5, -0.5, 0.8, -0.8, 0.2, -0.2, 1.1, -1.1, 1.45, -1.45];
const rad = d => d * Math.PI / 180;

// Each photo: who is in it, when to take it (`now`), when it is too late (`over`), how high the camera is, how
// much it takes in, and where its middle is above their feet. `pose` stands them as they ought to be, for the
// one picture only: everybody is put in their pose again for the next frame.
const SHOTS = {
  // the winner on the way home over what was built
  home: {
    who: (st, d) => [d.hero], el: 22, wide: 4.6, up: 0.42,
    now: (st, { hero, still }) => still || (hero.mode === 'walk' && hero.walk && hero.walk.t > 0.35 && hero.walk.t < 0.75),
    over: (st, { hero, still }) => !still && hero.mode !== 'walk',
    pose: (st, { hero, still }) => { if (still) { hero.root.position.set(...still.at); hero.root.rotation.y = still.yaw; hero.strike(hero.kind === 'wood' ? 'walk' : 'hop'); } },
  },
  // the old man at his door, to see who it is
  knock: {
    who: st => [st.keeper], el: 20, wide: 3.3, up: 0.44,
    now: st => { const s = st.keeper.step; return !!s && s.pose === 'wave' && st.keeper.t > 0.5; },
    over: st => !st.keeper.out,
  },
  // had enough of being tapped: sitting down with his pipe
  woodsman: {
    who: st => [st.cast.wood], el: 21, wide: 3.1, up: 0.34,
    now: st => doing(st.cast.wood, 'rest') > 1.9, over: st => !doing(st.cast.wood, 'rest'),
  },
  // and the other one, caught laughing at him
  mason: {
    who: st => [st.cast.stone], el: 21, wide: 3.1, up: 0.42,
    now: () => true, over: () => false,
    pose: st => st.cast.stone.strike('glance', 1),
  },
  // out with the lantern, showing somebody the stars
  dark: {
    who: st => [st.keeper], el: 16, wide: 3.4, up: 0.55,
    now: () => true, over: () => false,
    pose: st => st.keeper.strike('stars', 3),
  },
  // both builders in front of the cabin, waving
  two: {
    who: st => [st.cast.wood, st.cast.stone], el: 18, wide: 3.2, up: 0.42,
    now: () => true, over: () => false,
    pose: st => {
      const spots = st.keeper.together();
      [st.cast.wood, st.cast.stone].forEach((c, i) => {
        const at = spots[i];
        c.root.position.set(at.x, at.y, at.z); c.root.rotation.y = at.yaw; c.root.visible = true;
        c.strike('wave', i ? 0.45 : 0.75);
      });
      st.keeper.root.visible = false;                          // he isn't in this one
    },
  },
};
// How long he has been at it, if he is.
const doing = (c, name) => (c.mode === 'act' && c.act && c.act.name === name ? c.t || 0.001 : 0);

export class Album {
  // `has(id)`: is it in the book already; `keep(id, url)`: put it there.
  constructor({ stage, has, keep }) {
    Object.assign(this, { stage, has, keep });
    this.due = new Map();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 170);
    this.camera.layers.enable(1);
    this.ray = new THREE.Raycaster();
    this.ray.layers.set(0);
  }

  take(id, about = {}) { if (SHOTS[id] && !this.due.has(id) && !this.has(id)) this.due.set(id, { ...about, t: 0 }); }

  // After every frame: is it the moment?
  step(dt) {
    for (const [id, d] of this.due) {
      const s = SHOTS[id];
      d.t += dt;
      if (d.t > 15 || s.over(this.stage, d)) this.due.delete(id);
      else if (s.now(this.stage, d)) { this.due.delete(id); safely('A photo', () => this.shoot(id, d).catch(() => { /* not this time */ })); }
    }
  }

  async shoot(id, about = {}) {
    const url = await this.picture(id, about);
    if (url && !this.has(id)) this.keep(id, url);
  }

  // Take it: everybody in their places, the marks off the board, one picture, and all as it was.
  async picture(id, about = {}) {
    const st = this.stage, s = SHOTS[id], people = s.who(st, about);
    const was = [st.cast.wood, st.cast.stone, st.keeper].map(c => ({ c, at: c.root.position.clone(), yaw: c.root.rotation.y, seen: c.root.visible }));
    const cabin = st.world.cabin;
    let back = null, film;
    try {
      if (s.pose) s.pose(st, about);
      st.scene.updateMatrixWorld();
      this.aim(people.map(c => c.root), s);
      back = st.board.plain(this.camera, people[0].root.position, PHOTO_W / s.wide);
      if (this.view.roof) cabin.visible = false;
      film = st.pr.snap(st.scene, this.camera, PHOTO_W, PHOTO_H);
    } finally {
      if (back) back();
      cabin.visible = true;
      for (const { c, at, yaw, seen } of was) { c.root.position.copy(at); c.root.rotation.y = yaw; c.root.visible = seen; }
    }
    return print(await film);
  }

  // Stand the camera where nothing is in the way.
  aim(who, s) {
    const mid = new THREE.Vector3(), d = new THREE.Vector3(), side = new THREE.Vector3(), from = new THREE.Vector3(), cam = this.camera;
    for (const r of who) mid.add(r.position);
    mid.divideScalar(who.length);
    const yaw = who[0].rotation.y, feet = mid.y;
    mid.y += s.up;
    const others = [this.stage.board.root, this.stage.world.root, this.stage.cast.wood.root, this.stage.cast.stone.root, this.stage.keeper.root].filter(r => !who.includes(r));
    let best = null;
    for (const [more, turn] of [0, 9, 18].flatMap(more => TURNS.map(turn => [more, turn]))) {
      const el = rad(s.el + more), a = yaw + turn;
      d.set(Math.cos(el) * Math.sin(a), Math.sin(el), Math.cos(el) * Math.cos(a)); side.set(Math.cos(a), 0, -Math.sin(a));
      let hidden = more / 90;
      for (const r of who) for (const [x, y] of [[0, 0.62], [0, 0.3], [-0.16, 0.42], [0.16, 0.42], [0, 0.1]]) {
        from.copy(r.position).addScaledVector(side, x); from.y += y; from.addScaledVector(d, REACH);
        if (this.blocked(from, d, others)) hidden++;
      }
      if (!best || hidden < best.hidden) best = { hidden, d: d.clone(), a, el, turn };
      if (hidden < 1) break;
    }
    this.view = { ...best, feet };
    from.copy(this.stage.world.cabin.position).sub(mid); side.set(Math.cos(best.a), 0, -Math.sin(best.a));
    this.view.roof = from.dot(best.d) > 1.5 && Math.abs(from.dot(side)) < s.wide / 2 + 1.2;       // the cabin would be across a corner of it
    const w = s.wide / 2, h = (w * PHOTO_H) / PHOTO_W;
    cam.left = -w; cam.right = w; cam.top = h; cam.bottom = -h; cam.near = AWAY - REACH; cam.far = 170;
    cam.position.copy(mid).addScaledVector(best.d, AWAY);
    cam.lookAt(mid);
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
  blocked(from, d, others) {
    this.ray.set(from, d.clone().negate());
    this.ray.far = REACH - 0.2;
    return this.ray.intersectObjects(others, true).some(({ object: o }) => {
      if (o.isPoints || o.isSprite || o.isLine) return false;
      for (let f = o; f; f = f.parent) if (!f.visible) return false;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      return !(m && (m.visible === false || (m.transparent && (m.opacity ?? 1) < 0.7)));
    });
  }
}

// Pixels to something the browser can keep.
function print(px) {
  const c = document.createElement('canvas');
  c.width = PHOTO_W; c.height = PHOTO_H;
  const g = c.getContext('2d');
  g.putImageData(new ImageData(px, PHOTO_W, PHOTO_H), 0, 0);
  return c.toDataURL('image/png');
}
