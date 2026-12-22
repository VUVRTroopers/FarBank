// Taps on the scenery around the board. None of them is a move and none of them is announced: they are
// small things to find, for players who have time between moves.
//   • a creature: it reacts in its own way (fauna.js), the keeper waves, a builder answers in his own way;
//   • the cabin: someone knocks, and the keeper comes to the door to see who it was (keeper.js);
//   • the water: rings spread, the ducks shy away, sometimes a fish jumps;
//   • the falls: spray and, in daylight, a little rainbow, and now and then a salmon leaps;
//   • a tree or a bush: it shakes, and something may burst out of it;
//   • the reeds: they rustle, and a frog leaps out, or the mother duck leads her brood out;
//   • a fire: it crackles, sparks fly up and it flares a moment;
//   • the grass: crickets hop away by day; at night fireflies drift up out of it;
//   • a cliff face: a few pebbles come loose and tumble down into the river.

import THREE from './three.js';

const rand = (a, b) => a + Math.random() * (b - a);
const pick = list => list[Math.floor(Math.random() * list.length)];
const TAU = Math.PI * 2;
const _o = new THREE.Vector3(), _d = new THREE.Vector3();

export class Taps {
  constructor(stage) {
    this.stage = stage;
    this.ray = new THREE.Raycaster();
    this.ray.layers.enableAll();          // the water and the falls draw on their own layers
    this.last = 0;
  }

  sound(name, opts) { const s = this.stage.board && this.stage.board.sound; if (s) s(name, opts); }

  // A tap at (px, py) CSS px that missed the board's cells. True if something answered it.
  poke(px, py) {
    const st = this.stage;
    if (!st.n || !st.view) return false;
    const now = performance.now();
    if (now - this.last < 120) return false;        // a double tap is one tap
    this.last = now;
    if (st.fauna.pokeAt(px, py)) return true;
    if (st.keeper.pokeAt(px, py)) return true;
    if (this.pokeCast(px, py)) return true;
    const hit = this.cast(px, py);
    if (!hit) return false;
    const { tag, object, point, instanceId, normal } = hit;
    const W = st.world, F = st.fauna;
    switch (tag) {
      case 'cabin': return st.keeper.knock();
      case 'water': F.touchWater(point); return true;
      case 'falls': F.touchFalls(point); return true;
      case 'pine': F.touchTree(W.flora.pines, object, instanceId); return true;
      case 'round': F.touchTree(W.flora.rounds, object, instanceId); return true;
      case 'bush': F.touchBush(instanceId); return true;
      case 'reeds': F.touchReeds(); return true;
      case 'fire': this.stirFire(object.userData.fire); return true;
      case 'ground': return normal && normal.y < 0.55 ? this.pebbles(point, normal) : this.grass(point);
      default: return false;
    }
  }

  // The builders at their camps: a tap near one and he reacts in a way of his own (characters.js). Short
  // with you on the third tap running, he has the other one look over to see what the fuss is.
  pokeCast(px, py) {
    const st = this.stage;
    for (const c of [st.cast.wood, st.cast.stone]) {
      if (!c.root.visible || (c.mode !== 'idle' && c.mode !== 'watch' && c.mode !== 'act')) continue;
      const p = c.root.position, q = st.toScreen(p.x, p.y + 0.4, p.z);
      if (Math.hypot(q.x - px, q.y - py) >= Math.max(18, 0.42 / st.view.s)) continue;
      if (st.reduced) return true;
      const did = c.react({ night: (st.world.nightness || 0) > 0.5 });
      if (did === 'huff' && c.other) c.other.glance(c.root.position);
      return true;
    }
    return false;
  }

  // What is under the point: the nearest solid thing along the camera's line of sight, and what kind of
  // thing it is. Anything of the board's comes first and answers nothing.
  cast(px, py) {
    const st = this.stage, v = st.view, s = v.s;
    st.scene.updateMatrixWorld();          // a board built this very frame has not been drawn yet
    const e = st.camera.matrixWorld.elements;
    const vx = v.x + px * s, vy = v.y + (st.cssH - py) * s;
    _o.set(e[12] + e[0] * vx + e[4] * vy, e[13] + e[1] * vx + e[5] * vy, e[14] + e[2] * vx + e[6] * vy);
    _d.set(-e[8], -e[9], -e[10]).normalize();
    this.ray.set(_o, _d);
    this.ray.far = 400;
    this.ray.camera = st.camera;           // sprites (the board's labels) need it, though they never answer
    const targets = [st.board.root, st.world.root];
    if (st.fauna.reeds && st.fauna.reeds.mesh) targets.push(st.fauna.reeds.mesh);
    const hits = this.ray.intersectObjects(targets, true);
    const shown = o => { for (let f = o; f; f = f.parent) if (!f.visible) return false; return true; };
    for (const h of hits) {
      const o = h.object;
      if (o.isPoints || o.isLine || o.isSprite || !shown(o)) continue;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (m && m.transparent && (m.opacity ?? 1) < 0.7 && !o.userData.tap) continue;     // mist, cloud, glow
      if (m && m.visible === false) continue;
      let tag = null, f = o;
      while (f && !tag) { tag = f.userData.tap || null; if (f === st.board.root) return null; f = f.parent; }
      if (!tag && this.inBoard(o)) return null;
      return tag ? { tag, object: o, point: h.point, instanceId: h.instanceId, normal: h.face ? h.face.normal.clone().transformDirection(o.matrixWorld) : null } : null;
    }
    return null;
  }

  inBoard(o) { for (let f = o; f; f = f.parent) if (f === this.stage.board.root) return true; return false; }

  // The fire crackles, a fountain of sparks goes up, and it flares for a moment.
  stirFire(fire) {
    if (!fire) return;
    this.sound('crackle');
    const fx = this.stage.fx, k = fire.scale * Math.max(1, fire.boost);
    for (let i = 0; i < 16; i++) {
      const a = rand(0, TAU), r = rand(0.1, 0.45);
      fx.emit(fire.x + rand(-0.08, 0.08) * k, fire.y + 0.2 * k, fire.z + rand(-0.08, 0.08) * k, {
        vx: Math.sin(a) * r, vy: rand(1.1, 2.1) * k, vz: Math.cos(a) * r, color: pick([0xffd27a, 0xffb347, 0xff7a2a, 0xfff0c0]),
        size: 1, life: rand(0.7, 1.4), gravity: 0.5, drag: 0.5, flicker: 0.5,
      });
    }
    for (let i = 0; i < 3; i++) fx.emit(fire.x, fire.y + 0.45 * k, fire.z, { vx: rand(-0.05, 0.15), vy: rand(0.3, 0.5), vz: rand(-0.05, 0.05), color: 0x8f8a85, size: 2, life: 2.4, alpha: 0.5, shrink: -2 });
    if (fire.lamp) fire.lamp.flare = Math.min(1.2, (fire.lamp.flare || 0) + 0.8);
  }

  // A few pebbles knocked loose from a cliff face, bouncing down it into the river.
  pebbles(p, normal) {
    const st = this.stage, fx = st.fx;
    if (!st.world.clearOfBoard(p.x, p.y, p.z, 0.2, 0.1, 0.75)) return false;
    this.sound('pebbles');
    const n = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      fx.emit(p.x + normal.x * 0.05 + rand(-0.06, 0.06), p.y + rand(-0.04, 0.06), p.z + normal.z * 0.05 + rand(-0.06, 0.06), {
        vx: normal.x * rand(0.15, 0.4), vy: rand(0.1, 0.5), vz: normal.z * rand(0.15, 0.4), color: pick([0x8d8a82, 0x6e6a62, 0xa39e92]),
        size: 1, life: rand(0.9, 1.4), gravity: 5,
      });
    }
    for (let i = 0; i < 3; i++) fx.emit(p.x + normal.x * 0.04, p.y, p.z + normal.z * 0.04, { vx: normal.x * 0.1 + rand(-0.05, 0.05), vy: rand(0.05, 0.15), vz: normal.z * 0.1 + rand(-0.05, 0.05), color: 0xc8c0b0, size: 1, life: 0.8, alpha: 0.5, drag: 1.5 });
    return true;
  }

  // The grass where it was tapped: crickets spring away by day, fireflies drift up after dark.
  grass(p) {
    const st = this.stage, W = st.world, fx = st.fx;
    const y = W.heightAt(p.x, p.z);
    if (!(y > -0.3) || Math.abs(p.y - y) > 0.25) return false;   // the cliffs and the gorge are no meadow
    if (!W.clearOfBoard(p.x, y, p.z, 0.25, 0.1, 0.75)) return false;
    const night = (W.nightness || 0) > 0.5;
    if (night) {
      const n = 5 + Math.floor(Math.random() * 5);
      for (let i = 0; i < n; i++) {
        const a = rand(0, TAU), r = rand(0.05, 0.4);
        fx.emit(p.x + Math.sin(a) * r, y + rand(0.04, 0.12), p.z + Math.cos(a) * r, {
          vx: rand(-0.12, 0.12), vy: rand(0.06, 0.16), vz: rand(-0.12, 0.12), color: pick([0xe8ff7a, 0xd4f55a, 0xfff2a0]),
          size: 1, life: rand(2.5, 4.5), drag: 0.25, gravity: -0.01, flicker: 0.6,
        });
      }
      return true;
    }
    this.sound('grass');
    const n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), sp = rand(0.35, 0.7);
      fx.emit(p.x + rand(-0.08, 0.08), y + 0.03, p.z + rand(-0.08, 0.08), {
        vx: Math.sin(a) * sp, vy: rand(0.9, 1.3), vz: Math.cos(a) * sp, color: pick([0x7fb24a, 0x96c25a, 0x6a9a3c]),
        size: 1, life: rand(0.5, 0.7), gravity: 3.6,
      });
    }
    for (let i = 0; i < 4; i++) fx.emit(p.x, y + 0.02, p.z, { vx: rand(-0.2, 0.2), vy: rand(0.2, 0.5), vz: rand(-0.2, 0.2), color: pick([0x5c9c41, 0x6fae49, 0x8a7a4a]), size: 1, life: 0.5, gravity: 2.5 });
    return true;
  }
}
