// The stage: one Three.js scene holding the diorama, the board, the particles and the two builders,
// seen through an orthographic camera fitted between the HUD panels and drawn as pixel art.

import THREE from './three.js';
import { PixelRenderer } from './pixel.js';
import { World, CAMERA_ELEVATION, PORTRAIT_YAW } from './world.js';
import { Board3D } from './board.js';
import { Particles } from './fx.js';
import { Cast } from './characters.js';
import { Fauna } from './fauna.js';
import { Keeper } from './keeper.js';
import { Taps } from './taps.js';
import { safely, ForShow } from './safely.js';
import { Raising } from './raise.js';

const DIST = 60;                                   // camera distance from the board centre
// Art pixels per cell. Sharp (0) draws at the screen's own resolution, or half of it on the densest screens.
export const PIXEL_TARGETS = { chunky: 13, medium: 17, fine: 23, sharp: 0 };
const ZOOM_MAX = 5;                                // at most this much closer than the whole-board view
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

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
    this.cast.sound = (name, opts) => { const b = this.board; if (b && b.sound) b.sound(name, opts); };
    this.fauna = new Fauna(this);                  // creatures of the banks and the river
    this.board.fauna = this.fauna;                 // (the board's visitors find their way over the land with it)
    this.keeper = new Keeper(this);                // the old keeper of the cabin on the far bank
    this.taps = new Taps(this);                    // what a tap on the scenery does
    // these are only for show: one that trips is put back in order, and the picture never stops for it
    this.forShow = {
      cast: new ForShow('The builders', () => this.cast.place()),
      fauna: new ForShow('The creatures of the gorge', () => this.fauna.clear()),
      keeper: new ForShow('The keeper', () => this.keeper.place()),
    };
    this.raising = new Raising(this);              // one board giving way to another of a different size
    this.album = null;                             // takes the photos for the notebook (main.js gives it)
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 170);
    this.camera.layers.enable(1);
    this.world.setCameraDistance(DIST);
    this.yaw = 0;                                  // the camera turn the view is fitted for
    this.camYaw = 0;                               // where the camera stands now (they differ while it swings round)
    this.turn = null;                              // the camera swinging round to a new turn, see layout()
    this.yawMode = 'auto';
    this.pxTarget = PIXEL_TARGETS.medium;
    this.pxScale = 1;                              // Sharp: how many of its art pixels make one of Fine's (see layout)
    this.insets = { top: 0, right: 0, bottom: 0, left: 0 };
    this.cards = [];                               // where the player cards lie over the view, in page pixels
    this.cssW = 1; this.cssH = 1; this.dpr = 1;
    this.s = 0.05;
    this.shake = 0;
    this.reduced = false;
    this.labelsOn = false;
    this.n = 0;
    // Zoom sits on top of the fitted view. The art pixel stays the same size on screen, so coming
    // closer gives everything more pixels: the small things resolve instead of growing chunkier.
    this.base = null;                              // the fitted (whole-board) view, see layout()
    this.baseTween = null;
    this.headroom = 0;                             // CSS px to leave above the board where there is room to spare
    this.zoom = { z: 1, ox: 0, oy: 0 };            // magnification, and the view centre's offset from the board's (view units)
    this.zoomGoal = null;                          // eased towards: { z, ox, oy } or { z, anchor }
    this.onZoom = null;                            // told when the view goes from whole-board to zoomed in, or back
    this.wasZoomed = false;
  }

  build(n) {
    this.raising.forget();
    this.n = n;
    this.zoom = { z: 1, ox: 0, oy: 0 };
    this.zoomGoal = null;
    this.world.build(n);
    this.board.build(n);
    this.setYaw(this.yaw);                         // also places the camera, which layout() only moves on a turn
    this.cast.place();
    for (const s of Object.values(this.forShow)) s.fresh();
    safely('The creatures of the gorge', () => this.fauna.build(n));
    safely('The keeper', () => this.keeper.place());
    this.base = null;                              // a new board is framed afresh: no swing, no easing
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

  // The board's four corners, border and all, in view units.
  outline(yaw) {
    const n = this.n, L = this.board.layout, grow = 1 + 1.35 / (0.75 * (n - 1));
    const cy = Math.cos(yaw), sy = Math.sin(yaw), se = Math.sin(CAMERA_ELEVATION), ce = Math.cos(CAMERA_ELEVATION);
    return [[0, 0], [0, n - 1], [n - 1, n - 1], [n - 1, 0]].map(([r, c]) => {
      const p = L.pos(r, c), x = p.x * grow, z = p.z * grow;
      return { x: x * cy - z * sy, y: 0.4 * ce - (x * sy + z * cy) * se };
    });
  }

  // Fit the board in the space the HUD leaves, picking whichever camera turn gives bigger cells.
  // When the screen itself changes shape (a phone turned on its side) and the other turn now fits
  // better, the camera swings round to it, keeping any zoom on the same spot.
  layout(smooth = false) {
    if (!this.n) return;
    const W = this.cssW, H = this.cssH, dpr = this.dpr, ins = this.insets;
    const availW = Math.max(60, W - ins.left - ins.right), availH = Math.max(60, H - ins.top - ins.bottom);
    const fit = yaw => { const e = this.extent(yaw); return { yaw, e, s: Math.max(e.w / availW, e.h / availH) }; };
    const land = fit(0), tall = fit(PORTRAIT_YAW);
    // A panel opening or closing (a smooth change) only squeezes the board for a moment: keep the turn
    // and ease. A new screen size is framed afresh.
    const sameScreen = !!this.base && this.base.W === W && this.base.H === H;
    smooth = smooth && sameScreen;
    // Prefer the composed (landscape) view unless turning gives clearly bigger cells. Once turned, stay
    // turned until that is clearly no longer so, so a screen near the line doesn't flip back and forth.
    const gain = land.s / tall.s;                  // over 1: the turned view's cells are bigger
    const stay = this.base && this.yaw === PORTRAIT_YAW ? 1.08 : 1.18;
    const auto = this.yawMode === 'auto' && gain > stay ? tall : land;
    const pick = smooth ? (this.yaw === PORTRAIT_YAW ? tall : land) : auto;
    const turned = pick.yaw !== this.yaw;
    if (turned) {
      // Swing round, unless this is a board's first framing or motion is reduced. A zoom stays on the
      // spot at the middle of the free area, at the same closeness.
      const swing = !!this.base && !this.reduced;
      const keep = swing && this.zoomed ? this.zoomSpot() : null;
      this.yaw = pick.yaw;
      if (swing) {
        // What faces the camera (cranes, growth, climbing critters) takes the new turn now, as the
        // screen itself flips, and then holds still while the camera swings round past it.
        this.board.setYaw(pick.yaw);
        this.turn = { from: this.camYaw, to: pick.yaw, t: 0, dur: 0.85, keep, fit: null };
      } else this.setYaw(pick.yaw);
      this.zoom = { z: 1, ox: 0, oy: 0 }; this.zoomGoal = null;
    }
    // Small tiles on a small screen, often in daylight, are the hardest to make out after dark: a phone gets
    // all of the evening's extra light, either way up, and a big screen a third of it.
    this.world.clarity = 0.35 + 0.65 * clamp((800 - Math.min(W, H)) / 380, 0, 1);
    // Room to leave above the board's peak for what is said: where a slightly smaller board makes it, it is
    // made. (The frame has some of its own up there, for tall pieces.)
    const cap = pick.e.cy + pick.e.h / 2 - Math.max(...this.outline(pick.yaw).map(p => p.y));
    const roomy = this.headroom ? (pick.e.h - cap) / Math.max(1, availH - this.headroom - 4) : 0;
    const s = Math.max(pick.s * 1.02, roomy <= pick.s * 1.07 ? roomy : 0);
    // The art-pixel size follows the board's natural fit, so easing or zooming the view never changes it.
    const s0 = smooth && this.base ? this.base.s0 : s;
    const artPixel = target => Math.max(1, Math.round(dpr / (s0 * target)));
    const P = this.pxTarget ? artPixel(this.pxTarget) : Math.max(1, Math.round(dpr / 2));
    // Sharp only makes the picture finer. Whatever is measured in art pixels keeps the size it has in Fine:
    // particles, labels, shake, and how close the view must be before the small details come out.
    // Outlines stay about one CSS pixel wide.
    this.pxScale = this.pxTarget ? 1 : Math.max(1, artPixel(PIXEL_TARGETS.fine) / P);
    this.world.fine = !this.pxTarget;
    this.fx.scale = Math.round(this.pxScale);
    this.pr.outlineWidth = this.pxTarget ? 1 : Math.max(1, Math.round(dpr / P));
    this.pr.setSize(W, H, dpr, P);
    const e = pick.e;
    // the fitted view: scale, the board's centre in view units and the free area's centre on screen
    // On an upright screen the board's left side runs along the cliff, whose face is turned away: with room to
    // spare at the sides (a panel is open), the board stands nearer the left, so the woods on its other side
    // fill the screen instead of a strip of bare cloud.
    const spare = (availW - e.w / s) / 2;
    const lean = pick.yaw === PORTRAIT_YAW ? clamp(spare - Math.max(8, 0.3 / s), 0, availW * 0.24) : 0;
    // With room to spare above and below, it stands low enough to leave that room above it.
    const slack = (availH - e.h / s) / 2, drop = this.headroom ? clamp(this.headroom - cap / s - slack, 0, Math.max(0, slack - 4)) : 0;
    const to = { s, cx: e.cx, cy: e.cy, scx: ins.left + availW / 2 - lean, scy: ins.top + availH / 2 + drop, aw: availW, ah: availH, ew: e.w, eh: e.h, s0, W, H };
    to.scx -= this.clearWindow(to, pick.yaw, spare);
    if (this.turn) {                               // the swing frames each step itself, towards this
      this.turn.fit = to;
      this.baseTween = null;
      this.swingStep(0);
      return;
    }
    if (smooth && !turned && !this.reduced) this.baseTween = { from: { ...this.base }, to, t: 0, dur: 0.65 };
    else { this.baseTween = null; this.base = to; }
    this.applyView();
  }

  // How far to the left the board had better stand so that the cabin's window isn't
  // behind a player's card: on a phone on its side the cabin can come right up under one. Never so far that
  // the board itself goes under the other card, or off the screen.
  clearWindow(v, yaw, spare) {
    const at = yaw === PORTRAIT_YAW ? null : this.keeper.windowSpot(), [mine, theirs] = this.cards || [];
    if (!at || !theirs) return 0;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), se = Math.sin(CAMERA_ELEVATION), ce = Math.cos(CAMERA_ELEVATION);
    const x = v.scx + (at.x * cy - at.z * sy - v.cx) / v.s, y = v.scy - (at.y * ce - (at.x * sy + at.z * cy) * se - v.cy) / v.s, r = 0.42 / v.s + 5;
    if (y - r > theirs.bottom || x + r < theirs.left || x - r > theirs.right) return 0;
    const pts = this.outline(yaw).map(p => ({ x: v.scx + (p.x - v.cx) / v.s, y: v.scy - (p.y - v.cy) / v.s }));
    const top = pts.reduce((a, b) => (b.y < a.y ? b : a)), left = pts.reduce((a, b) => (b.x < a.x ? b : a));
    let room = Math.min(spare, left.x - this.insets.left) - 6;
    if (mine.bottom > top.y && left.y > top.y) { const k = Math.min(1, (mine.bottom - top.y) / (left.y - top.y)); room = Math.min(room, top.x + (left.x - top.x) * k - mine.right - 6); }
    return clamp(x + r - theirs.left, 0, Math.max(0, room));
  }

  // Where a zoom is looking: the board point at the middle of the free area, and the view's scale.
  // (Read from the view itself: the screen may already have changed size.)
  zoomSpot() {
    const b = this.base, v = this.view;
    if (!b || !v) return null;
    const p = this.groundAtView(b.cx + this.zoom.ox, b.cy + this.zoom.oy, 0.3);
    return { x: p.x, y: 0.3, z: p.z, s: v.s };
  }

  // One step of the camera's swing to a new turn: the camera at its eased angle, the board fitted to
  // the free area from there, and a kept zoom still on its spot. The art pixel is the new turn's
  // throughout, so the picture doesn't change grain mid-swing.
  swingStep(dt) {
    const tn = this.turn, f = tn.fit;
    if (!f) return;
    tn.t += dt;
    const u = Math.min(1, tn.t / tn.dur), k = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    const yaw = tn.from + (tn.to - tn.from) * k;
    this.placeCamera(yaw);
    const e = this.extent(yaw);
    this.base = k >= 1 ? f : { ...f, s: Math.max(e.w / f.aw, e.h / f.ah) * 1.02, cx: e.cx, cy: e.cy, ew: e.w, eh: e.h };
    if (tn.keep) {
      const q = tn.keep, cy = Math.cos(yaw), sy = Math.sin(yaw), se = Math.sin(CAMERA_ELEVATION), ce = Math.cos(CAMERA_ELEVATION);
      const vx = q.x * cy - q.z * sy, vy = q.y * ce - (q.x * sy + q.z * cy) * se;
      // ease the scale from where it was to the same closeness in the new framing, as far as the zoom allows
      const end = f.s / clamp(f.s / q.s, 1, this.maxZoomFor(f));
      const sNow = Math.exp(Math.log(q.s) + (Math.log(end) - Math.log(q.s)) * k);
      this.zoom = { z: Math.max(1, this.base.s / sNow), ox: vx - this.base.cx, oy: vy - this.base.cy };
    }
    if (k >= 1) { this.turn = null; this.yaw = tn.to; }
    this.applyView();
  }

  // The swing ends at once (a pinch or a pan takes over, or a new board).
  endSwing() {
    if (!this.turn) return;
    const tn = this.turn;
    tn.keep = null;
    if (tn.fit) { tn.t = tn.dur; this.swingStep(0); }
    else { this.turn = null; this.setYaw(tn.to); }
  }

  // The deepest zoom: no closer than about two cells across the free area, and never more than ZOOM_MAX.
  maxZoom() { return this.maxZoomFor(this.base); }
  maxZoomFor(b) { return b ? clamp(Math.min(b.aw, b.ah) * b.s / 2.1, 1.5, ZOOM_MAX) : 1; }

  // Where a zoomed-in view may be centred, as half-planes in view units (n·p <= d): the hull of the corner
  // cells' centres and of the places around the board worth a closer look (the cabin, the two camps, the
  // reeds), so the keeper and the creatures can be seen up close too.
  cellHull() {
    const R = this.fauna.beds, key = `${this.n}:${this.camYaw}:${R.version}`;
    if (this._hull && this._hull.key === key) return this._hull.planes;
    const n = this.n, L = this.board.layout, yaw = this.camYaw, W = this.world;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), se = Math.sin(CAMERA_ELEVATION), ce = Math.cos(CAMERA_ELEVATION);
    const view = (x, y, z) => ({ x: x * cy - z * sy, y: y * ce - (x * sy + z * cy) * se });
    const pts = [L.pos(0, 0), L.pos(0, n - 1), L.pos(n - 1, n - 1), L.pos(n - 1, 0)].map(p => view(p.x, 0, p.z));
    const S = W.spots || {};
    for (const p of [S.cabin, S.camp, S.quarry, ...R.beds]) if (p) pts.push(view(p.x, W.heightAt(p.x, p.z) + 0.3, p.z));
    const hull = convexHull(pts);
    const mx = hull.reduce((a, p) => a + p.x, 0) / hull.length, my = hull.reduce((a, p) => a + p.y, 0) / hull.length;
    const planes = [];
    for (let i = 0; i < hull.length; i++) {
      const a = hull[i], b = hull[(i + 1) % hull.length];
      let nx = b.y - a.y, ny = a.x - b.x;
      const len = Math.hypot(nx, ny) || 1; nx /= len; ny /= len;
      if (nx * (mx - a.x) + ny * (my - a.y) > 0) { nx = -nx; ny = -ny; }   // point away from the middle
      planes.push({ nx, ny, d: nx * a.x + ny * a.y });
    }
    const xs = hull.map(p => p.x), ys = hull.map(p => p.y);
    this._hull = { key, planes, box: { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) } };
    return planes;
  }

  // Keep a zoom inside its limits and the view over the board. Zoomed out, the view can barely move;
  // zoomed in, its centre stays over the cells (or a little past the outer ones), so a pan never
  // leaves the screen empty.
  clampZoom(zm) {
    const b = this.base;
    zm.z = clamp(zm.z, 1, this.maxZoom());
    const s = b.s / zm.z, slack = Math.min(1, (zm.z - 1) * 2) * 0.6;
    const mx = Math.max(0, b.ew / 2 - (b.aw * s) / 2) + slack, my = Math.max(0, b.eh / 2 - (b.ah * s) / 2) + slack;
    const planes = this.n ? this.cellHull() : [];
    // the board's own extent, widened to take in the places in the hull once the view is close enough
    const box = this.n && this._hull.box, far = Math.min(1, Math.max(0, zm.z - 1.4) / 1.2);
    const x0 = Math.min(b.cx - mx, box ? lerp(b.cx - mx, box.x0, far) : Infinity), x1 = Math.max(b.cx + mx, box ? lerp(b.cx + mx, box.x1, far) : -Infinity);
    const y0 = Math.min(b.cy - my, box ? lerp(b.cy - my, box.y0, far) : Infinity), y1 = Math.max(b.cy + my, box ? lerp(b.cy + my, box.y1, far) : -Infinity);
    let x = b.cx + zm.ox, y = b.cy + zm.oy;
    for (let pass = 0; pass < 6; pass++) {         // alternate the two limits until both hold
      x = clamp(x, x0, x1); y = clamp(y, y0, y1);
      for (const h of planes) {
        const over = h.nx * x + h.ny * y - (h.d + slack);
        if (over > 0) { x -= over * h.nx; y -= over * h.ny; }
      }
    }
    zm.ox = x - b.cx; zm.oy = y - b.cy;
    return zm;
  }

  // Offsets that keep the view point (ax, ay) under the screen point (px, py) at magnification z.
  anchored(z, { px, py, ax, ay }) {
    const b = this.base, s = b.s / z;
    return { z, ox: ax - b.cx + (b.scx - px) * s, oy: ay - b.cy + (py - b.scy) * s };
  }

  // Zoom by `factor` about a screen point (CSS px), which stays over the same spot of the board.
  zoomAt(factor, px, py, { smooth = true } = {}) {
    if (!this.base) return;
    this.endSwing();
    const v = this.view, H = this.cssH;
    const from = this.zoomGoal && this.zoomGoal.z ? this.zoomGoal.z : this.zoom.z;
    const z = clamp(from * factor, 1, this.maxZoom());
    const anchor = { px, py, ax: v.x + px * v.s, ay: v.y + (H - py) * v.s };
    if (smooth && !this.reduced) this.zoomGoal = { z, anchor };
    else { this.zoomGoal = null; this.zoom = this.anchored(z, anchor); this.applyView(); }
  }

  // Slide the view with the pointer: dx, dy in CSS px.
  panBy(dx, dy) {
    if (!this.base) return;
    this.endSwing();
    this.zoomGoal = null;
    const s = this.view.s;
    this.zoom.ox -= dx * s; this.zoom.oy += dy * s;
    this.applyView();
  }

  // Back to the whole board.
  resetZoom({ smooth = true } = {}) {
    if (this.turn) this.turn.keep = null;
    if (smooth && !this.reduced && this.base) this.zoomGoal = { z: 1, ox: 0, oy: 0 };
    else { this.zoomGoal = null; this.zoom = { z: 1, ox: 0, oy: 0 }; if (this.base) this.applyView(); }
  }

  get zoomed() { return this.zoom.z > 1.01 || !!(this.zoomGoal && this.zoomGoal.z > 1.01); }

  // Bring a board point into the free area if it lies outside it (keyboard cursor, a new move).
  ensureVisible(x, y, z, margin = 40) {
    if (!this.base || this.zoom.z <= 1.01) return;
    const b = this.base, p = this.toScreen(x, y, z), s = this.view.s;
    const x0 = b.scx - b.aw / 2 + margin, x1 = b.scx + b.aw / 2 - margin, y0 = b.scy - b.ah / 2 + margin, y1 = b.scy + b.ah / 2 - margin;
    const dx = p.x < x0 ? x0 - p.x : p.x > x1 ? x1 - p.x : 0, dy = p.y < y0 ? y0 - p.y : p.y > y1 ? y1 - p.y : 0;
    if (!dx && !dy) return;
    const g = this.clampZoom({ z: this.zoom.z, ox: this.zoom.ox - dx * s, oy: this.zoom.oy + dy * s });
    if (this.reduced) { this.zoom = g; this.applyView(); } else this.zoomGoal = g;
  }

  applyView() {
    const b = this.base;
    if (!b) return;
    this.clampZoom(this.zoom);
    const zm = this.zoom, s = b.s / zm.z, H = this.cssH;
    const v = this.view = { s, x: b.cx + zm.ox - b.scx * s, y: b.cy + zm.oy - (H - b.scy) * s, s0: b.s0 };
    const cam = this.camera, P = this.pr.pixel, dpr = this.dpr;
    // The camera moves in whole art pixels, so the picture holds steady as it slides; the scale-up
    // takes up the part-pixel that is left, so the motion itself stays smooth.
    const u = s * P / dpr;
    const sx = Math.round(v.x / u) * u, sy = Math.round(v.y / u) * u;
    this.sub = { x: (v.x - sx) / u, y: (v.y - sy) / u };
    cam.left = sx; cam.right = sx + this.pr.artW * u;
    cam.bottom = sy; cam.top = sy + this.pr.artH * u;
    cam.updateProjectionMatrix();
    this.s = s;
    this.unitsPerArtPixel = u;
    this.board.showLabels(this.labelsOn, u * this.pxScale);
    this.board.setDetail(1 / u, this.pxScale);
    const zoomed = this.zoomed;
    if (zoomed !== this.wasZoomed) { this.wasZoomed = zoomed; if (this.onZoom) this.onZoom(zoomed); }
  }

  // Turn the view at once (no swing).
  setYaw(yaw) {
    this.yaw = yaw;
    this.turn = null;
    this.placeCamera(yaw);
    this.board.setYaw(yaw);
  }

  // Stand the camera at a turn; the sun turns with it, and banners that would block the board hide.
  placeCamera(yaw) {
    this.camYaw = yaw;
    const el = CAMERA_ELEVATION;
    this.camera.position.set(DIST * Math.cos(el) * Math.sin(yaw), DIST * Math.sin(el), DIST * Math.cos(el) * Math.cos(yaw));
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateMatrixWorld();
    this.world.yaw = yaw;
    this.board.showBanners(yaw);
  }

  showLabels(on) {
    this.labelsOn = on;
    this.board.showLabels(on, (this.unitsPerArtPixel || 0.05) * this.pxScale);
  }

  // Ground point under a screen position (CSS px from the canvas's top left), on the plane y = h.
  groundAt(px, py, h = 0) {
    const v = this.view, s = v.s;
    return this.groundAtView(v.x + px * s, v.y + (this.cssH - py) * s, h);
  }

  // The same for a point in view units (the camera's own right and up).
  groundAtView(vx, vy, h = 0) {
    const e = this.camera.matrixWorld.elements;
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

  // A tap that missed the cells: the scenery may answer it (taps.js). True if something did.
  poke(px, py) { return safely('A tap on the scenery', () => this.taps.poke(px, py), false); }
  // A tap on a creature that is on the board. `close`: only if it is right on it (a move could be meant).
  critterAt(px, py, close) { return !!safely('Looking for a creature', () => this.taps.critter(px, py, close), null); }
  pokeCritter(px, py, close) { return safely('A tap on a creature', () => this.taps.pokeCritter(px, py, close), false); }

  // What the keeper of the cabin makes of the game: a side is one move from home, or has won.
  tension(on) { safely('The keeper', () => this.keeper.tension(on)); }
  applaud() { safely('The keeper', () => this.keeper.celebrate()); }
  // He is the coach, too: what he makes of what he is saying (one of the moods in coach-face.js).
  speaks(mood) { safely('The keeper', () => this.keeper.speak(mood)); }
  greets() { safely('The keeper', () => this.keeper.greet()); }
  // Something was built, or a game is over: worth a look up, or a line in the notebook.
  noticed() { safely('The keeper', () => this.keeper.notice()); }
  jotted() { safely('The keeper', () => this.keeper.jot()); }
  // Something worth a photo (album.js) has come about.
  moment(id, about) { if (this.album) safely('A photo', () => this.album.take(id, about)); }

  // Screen position (CSS px) of a world point.
  toScreen(x, y, z) {
    const cam = this.camera, w = this.view, s = w.s;
    const v = new THREE.Vector3(x, y, z).applyMatrix4(cam.matrixWorldInverse);
    return { x: (v.x - w.x) / s, y: this.cssH - (v.y - w.y) / s };
  }

  // The board's outline on the screen, borders and all, as it stands when the view isn't zoomed. (Where it is
  // going, if it is on its way.)
  boardShape() {
    const b = (this.turn && this.turn.fit) || (this.baseTween && this.baseTween.to) || this.base;
    if (!b || !this.n) return null;
    return this.outline(this.yaw).map(p => ({ x: b.scx + (p.x - b.cx) / b.s, y: b.scy - (p.y - b.cy) / b.s }));
  }

  // A cell on the screen, with what is built on it: its middle, and half its width and height.
  cellOnScreen(cell) {
    const [x, y, z] = this.board.cellPos(cell), at = this.toScreen(x, y, z), k = 1 / this.view.s;
    const turned = this.yaw === PORTRAIT_YAW, wide = turned ? 0.5 : 0.577, deep = (turned ? 0.577 : 0.5) * Math.sin(CAMERA_ELEVATION);
    const tall = this.board.cells[cell] ? 0.14 : 0;
    return { x: at.x, y: at.y - tall / 2 * k, rx: wide * k, ry: (deep + tall / 2) * k };
  }

  // The place on the screen of something in the scenery, as much of it as shows between `top` and `bottom`, or
  // null when hardly any does.
  placeOf(thing, { top = 0, bottom = this.cssH } = {}) {
    if (!thing) return null;
    const g = thing.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    const { min, max } = g.boundingBox, at = new THREE.Vector3(), r = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
    for (let k = 0; k < 8; k++) {
      at.set(k & 1 ? max.x : min.x, k & 2 ? max.y : Math.max(min.y, 0), k & 4 ? max.z : min.z).applyMatrix4(thing.matrixWorld);
      const p = this.toScreen(at.x, at.y, at.z);
      r.left = Math.min(r.left, p.x); r.right = Math.max(r.right, p.x); r.top = Math.min(r.top, p.y); r.bottom = Math.max(r.bottom, p.y);
    }
    r.left = Math.max(r.left, 8); r.right = Math.min(r.right, this.cssW - 8); r.top = Math.max(r.top, top + 8); r.bottom = Math.min(r.bottom, bottom - 16);
    return r.right - r.left < 36 || r.bottom - r.top < 36 ? null : r;
  }

  frame(dt, time, real = dt) {
    let moved = false;
    this.raising.step(dt, real);
    if (this.turn) this.swingStep(dt);             // swinging round to a new turn (frames itself)
    if (this.baseTween) {                          // a panel opened or closed, or a new board: the fitted view eases over
      const vt = this.baseTween;
      vt.t += dt;
      const k = vt.t >= vt.dur ? 1 : vt.ease ? vt.ease(vt.t / vt.dur) : 1 - Math.pow(1 - vt.t / vt.dur, 3);
      const a = vt.from, b = vt.to, mix = {};
      for (const key of Object.keys(b)) mix[key] = key === 's0' ? b.s0 : a[key] + (b[key] - a[key]) * k;
      this.base = k >= 1 ? b : mix;
      if (k >= 1) this.baseTween = null;
      moved = true;
    }
    if (this.zoomGoal) {                           // easing towards a zoom (wheel, keys, the fit button)
      const g = this.zoomGoal, zm = this.zoom, k = 1 - Math.exp(-dt * 14);
      const z = Math.exp(Math.log(zm.z) + (Math.log(g.z) - Math.log(zm.z)) * k);
      if (g.anchor) Object.assign(zm, this.anchored(z, g.anchor));
      else { zm.z = z; zm.ox += (g.ox - zm.ox) * k; zm.oy += (g.oy - zm.oy) * k; }
      const done = Math.abs(Math.log(g.z / zm.z)) < 0.002 && (g.anchor || Math.abs(g.ox - zm.ox) + Math.abs(g.oy - zm.oy) < this.view.s * 0.4);   // within half a pixel
      if (done) { if (g.anchor) Object.assign(zm, this.anchored(g.z, g.anchor)); else this.zoom = { z: g.z, ox: g.ox, oy: g.oy }; this.zoomGoal = null; }
      moved = true;
    }
    if (moved) this.applyView();
    // With reduced motion only the place itself goes on moving: the river, the falls, the fires, the flags.
    this.fx.still = false;
    this.world.update(dt, { still: this.reduced });
    this.fx.still = !!this.reduced;
    this.board.reduced = this.reduced;
    this.board.update(dt, time);
    this.forShow.cast.step(() => this.cast.update(dt, this.reduced, this.yaw));
    this.forShow.fauna.step(() => this.fauna.update(dt));
    this.forShow.keeper.step(() => this.keeper.update(dt));
    this.fx.update(dt);
    const g = this.world.tod.grade;
    this.pr.post.uniforms.grade.value.set(g[0], this.world.contrast, g[2]);
    // camera shake, in whole art pixels
    const sh = Math.max(this.board.shake || 0, this.shake);
    this.board.shake = (this.board.shake || 0) * Math.exp(-dt * 14);
    this.shake *= Math.exp(-dt * 14);
    const sub = this.sub || { x: 0, y: 0 };
    let ox = sub.x / this.pr.artW, oy = sub.y / this.pr.artH;
    if (sh > 0.02 && !this.reduced) {
      const k = 16 * this.pxScale;
      ox += Math.round((Math.random() - 0.5) * sh * k) / this.pr.artW;
      oy += Math.round((Math.random() - 0.5) * sh * k) / this.pr.artH;
    }
    this.raising.frame();
    if (this.unseen) return;                       // nothing is drawn while a page covers it all
    this.pr.render(this.scene, this.camera, { offsetX: ox, offsetY: oy });
    if (this.album) safely('A photo', () => this.album.step(dt));
  }
}

// The convex hull of points { x, y }, in order round it (Andrew's monotone chain).
function convexHull(points) {
  const p = points.slice().sort((a, b) => a.x - b.x || a.y - b.y);
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower = [], upper = [];
  for (const q of p) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop(); lower.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop(); upper.push(q); }
  lower.pop(); upper.pop();
  return lower.concat(upper);
}
