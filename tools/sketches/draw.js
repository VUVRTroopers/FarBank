// The drawings in the old man's notebook. Each is the game's own model of the thing, set down in a natural
// pose, looked at from the side, and drawn over at 64 × 48 pixels: an ink outline, and flat washes of its
// colours, faded as they would be on old paper. This runs in the game's page (it borrows its models);
// make.cjs opens the page, runs it and writes js/sketch-set.js.

import THREE from '../../js/three.js';

const W = 64, H = 48;
const INK = [74, 46, 24], SOFT = [122, 84, 50], PAPER = [232, 214, 176];

export async function drawAll() {
  const { stage } = window.__farbank, f = stage.fauna, wild = stage.board.wild, birds = wild.flock;
  const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true });
  renderer.setSize(W, H, false);
  const target = new THREE.WebGLRenderTarget(W, H, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const flat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const shade = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
  const deep = new THREE.MeshNormalMaterial({ flatShading: true });
  const srgb = v => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055));

  // ---- the drawing of one thing ------------------------------------------------------------------
  function sketch(group, { yaw = -1, pitch = 0.24, fill = [58, 41], wash = 0.62, size = 0 } = {}) {
    const scene = new THREE.Scene(), hold = new THREE.Group();
    hold.rotation.y = yaw; hold.add(group); scene.add(hold);
    const sun = new THREE.DirectionalLight(0xffffff, 2.3); sun.position.set(-0.7, 1.25, 0.8);
    scene.add(sun, new THREE.AmbientLight(0xffffff, 1.1));
    scene.updateMatrixWorld(true);
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -20, 20);
    cam.position.set(0, Math.sin(pitch), Math.cos(pitch)); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(true);
    const lo = new THREE.Vector2(1e9, 1e9), hi = new THREE.Vector2(-1e9, -1e9), v = new THREE.Vector3();
    scene.traverse(o => {
      if (!o.isMesh || !shown(o)) return;
      const P = o.geometry.attributes.position;
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld).applyMatrix4(cam.matrixWorldInverse); lo.x = Math.min(lo.x, v.x); lo.y = Math.min(lo.y, v.y); hi.x = Math.max(hi.x, v.x); hi.y = Math.max(hi.y, v.y); }
    });
    const per = Math.max((hi.x - lo.x) / fill[0], (hi.y - lo.y) / fill[1], size), cx = (lo.x + hi.x) / 2, base = lo.y - 3 * per;
    Object.assign(cam, { left: cx - per * W / 2, right: cx + per * W / 2, bottom: base, top: base + per * H });
    cam.updateProjectionMatrix();
    const read = mat => {
      scene.traverse(o => { if (o.isMesh) o.material = mat; });
      renderer.setRenderTarget(target); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, cam);
      const b = new Uint8Array(W * H * 4); renderer.readRenderTargetPixels(target, 0, 0, W, H, b);
      return b;
    };
    const C = read(flat), L = read(shade), N = read(deep), at = (x, y) => ((H - 1 - y) * W + x) * 4;
    const out = new Uint8ClampedArray(W * H * 4), on = (x, y) => x >= 0 && y >= 0 && x < W && y < H && C[at(x, y) + 3] > 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 4, i = at(x, y);
      if (!on(x, y)) { if (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1)) out.set([...INK, 255], o); continue; }
      const c = [0, 1, 2].map(k => srgb(C[i + k] / 255)), l = srgb(L[i] / 255) / 255, lum = (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255;
      // the wash: its own colour, thinned towards sepia of the same depth, in three depths of shade
      const tone = l > 0.86 ? 1.07 : l > 0.66 ? 0.93 : 0.76;
      let p = c.map((q, k) => (q * wash + (INK[k] + (PAPER[k] - INK[k]) * Math.min(1, lum * 1.35 + 0.1)) * (1 - wash)) * tone);
      // a crease where two faces of different parts meet
      const j = at(x, Math.min(H - 1, y + 1)), far = on(x, y + 1) && Math.abs(N[i] - N[j]) + Math.abs(N[i + 1] - N[j + 1]) + Math.abs(N[i + 2] - N[j + 2]) < 6
        && Math.abs(C[i] - C[j]) + Math.abs(C[i + 1] - C[j + 1]) + Math.abs(C[i + 2] - C[j + 2]) > 60;
      if (far) p = p.map((q, k) => q * 0.72 + SOFT[k] * 0.28);
      out.set([...p.map(q => Math.round(q / 12) * 12), 255], o);
    }
    return out;
  }
  const shown = o => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };

  // ---- setting things down ---------------------------------------------------------------------------
  const M = (geo, at = [0, 0, 0], rot = [0, 0, 0], scale = 1) => { const m = new THREE.Mesh(geo, flat); m.position.set(...at); m.rotation.set(...rot); m.scale.setScalar(scale); return m; };
  const G = (...kids) => { const g = new THREE.Group(); for (const k of kids) g.add(k); return g; };
  const pivot = (at, rot, ...kids) => { const g = G(...kids); g.rotation.order = 'YXZ'; g.position.set(...at); g.rotation.set(...rot); return g; };
  const block = (size, color, at = [0, 0, 0], rot = [0, 0, 0]) => {
    const g = new THREE.BoxGeometry(...size).toNonIndexed(), c = new THREE.Color(color), a = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) a.set([c.r, c.g, c.b], i);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return M(g, at, rot);
  };
  const tinted = (geo, color) => { const g = geo.clone(), c = new THREE.Color(color), A = g.attributes.color, B = A.clone(); for (let i = 0; i < B.count; i++) B.setXYZ(i, A.getX(i) * c.r, A.getY(i) * c.g, A.getZ(i) * c.b); g.setAttribute('color', B); return g; };
  // one of the land's creatures, doing `what` for a moment, lifted out of the scene as it stands
  const holdStill = (a, what, time = 1.4) => {
    if (what) { a.mother = null; a.plan = [{ time: 1e9, ...what }, { do: 'fade' }]; a.step = null; for (let t = 0; t < time; t += 1 / 30) a.update(1 / 30); }
    const g = a.root.clone(true); g.position.set(0, 0, 0); g.rotation.set(g.rotation.x, 0, g.rotation.z);
    return g;
  };
  const come = (spawn, kind, what, time) => {
    for (let t = 0; t < 400; t++) {
      f.clear();
      if (spawn() === false) continue;
      const list = f.list.filter(a => a.kind === kind || a.look === kind);
      if (list.length) return list.map(a => holdStill(a, what, time));
    }
    throw new Error(`No ${kind} would come`);
  };
  const bird = (geo, owl, wing = -1.4, turn = 0) => {
    const g = geo;
    return G(M(g.body), pivot([0, owl ? 0.088 : 0.06, owl ? 0 : 0.03], [0, turn, 0], M(g.head)), pivot(g.tailAt, [0, 0, 0], M(g.tail)),
      ...[-1, 1].map(s => { const w = pivot([s * (owl ? 0.031 : 0.024), owl ? 0.074 : 0.058, 0.002], [0, 0, 0], M(g.wing)); w.scale.x = s; w.rotation.z = wing * s; return w; }));
  };
  const beside = (...pairs) => G(...pairs.map(([g, at, yaw = 0, s = 1]) => { const h = pivot(at, [0, yaw, 0], g); h.scale.setScalar(s); return h; }));

  // ---- each in turn ------------------------------------------------------------------------------------
  const g = f.geo, w = wild.geo, B = birds.geo;
  const runner = (r, up, squirrel) => G(M(r.feet), pivot([0, 0.012, -0.03], [-up, 0, 0], M(r.torso, [0, -0.012, 0.03]), pivot([0, squirrel ? 0.046 : 0.054, squirrel ? 0.085 : 0.09], [up * 0.85, 0.35, 0], M(r.head)), ...(squirrel ? [] : [pivot([0, 0.03, -0.002], [0, 0, 0], M(r.tail))])),
    ...(squirrel ? [pivot([0, 0.02, -0.032], [0, 0, 0], M(r.tail))] : []));
  const water = (w = 0.5, d = 0.22) => block([w, 0.004, d], 0x8fc6cc, [0, -0.012, 0]);
  // a bit of deck, a bit of wall, and what grows on them
  const timber = () => G(...[-1, 0, 1].map(k => block([0.3, 0.035, 0.062], [0x9a5a38, 0xa8643e, 0x94553a][k + 1], [k * 0.008, -0.018, k * 0.066])));
  const stone = () => G(block([0.3, 0.1, 0.2], 0x9aa0a4, [0, -0.052, 0]), block([0.302, 0.012, 0.202], 0x7c8388, [0, -0.045, 0]));
  const stalk = (x, h, z = 0) => block([0.012, h, 0.012], 0x5e8a34, [x, h / 2, z]);
  const daisy = (x, h, z, lean = 0) => pivot([x, 0, z], [0, 0, -lean], stalk(0, h), block([0.066, 0.012, 0.024], 0xf6f2e8, [0, h, 0]), block([0.024, 0.012, 0.066], 0xf6f2e8, [0, h, 0]), block([0.048, 0.011, 0.048], 0xefe9da, [0, h, 0]), block([0.022, 0.02, 0.022], 0xf2c94c, [0, h + 0.006, 0]));
  const ball = (x, y, r) => G(...[[1, 0.6, 0.6], [0.6, 1, 0.6], [0.6, 0.6, 1], [0.82, 0.82, 0.82]].map(([a, b, c]) => block([r * 2 * a, r * 2 * b, r * 2 * c], 0xf4f1ea, [x, y, 0])), block([0.012, 0.012, 0.012], 0x8a7a5a, [x, y, r * 0.9]));
  const grass = k => Array.from({ length: k }, (_, i) => block([0.008, 0.035 + (i % 3) * 0.014, 0.008], [0x4f7a34, 0x6b933e, 0x86aa4a][i % 3], [-0.13 + (i / (k - 1)) * 0.26, 0.018, 0.05 * Math.sin(i * 2.4)], [0, 0, 0.25 * Math.sin(i * 1.7)]));
  const rosette = (x, z, s) => G(...[0, 1, 2].flatMap(ring => Array.from({ length: 6 }, (_, i) => { const a = (i + ring / 2) * Math.PI / 3, r = (0.044 - ring * 0.014) * s; return block([0.026 * s, 0.014 * s, 0.03 * s], [0x7d9a58, 0x96b67a, 0xb8cf96][ring], [x + Math.sin(a) * r, (0.008 + ring * 0.011) * s, z + Math.cos(a) * r], [-0.35 - ring * 0.25, a, 0]); })), block([0.014 * s, 0.014 * s, 0.014 * s], 0xb87a5c, [x, 0.038 * s, z]));
  const pics = {
    deer: () => sketch(come(() => f.spawnDeer('doe'), 'deer', { do: 'graze', cycle: 99, up: false })[0], { yaw: -1.15 }),
    fawn: () => { const doe = come(() => f.spawnDeer('doe'), 'deer') && f.list[0], fawn = new doe.constructor(f, 'fawn'); fawn.place(doe.x, doe.z, 0); return sketch(holdStill(fawn, { do: 'look', at: 0.7 }), { yaw: 1.1, fill: [50, 39] }); },
    'white-stag': () => sketch(come(() => f.spawnDeer('stag'), 'stag', { do: 'look', at: 0.8 })[0], { yaw: -1.05, wash: 0.75 }),
    fox: () => sketch(come(() => f.spawnFox(), 'fox', { do: 'listen' })[0], { yaw: 1.2 }),
    rabbit: () => { const r = (up, turn) => G(M(g.rabbit.feet, [0, 0, 0.0]), pivot([0, 0.016, -0.03], [-up, 0, 0], M(g.rabbit.body), pivot([0, 0.062, 0.088], [up * 0.85, turn, 0], M(g.rabbit.head)))); return sketch(beside([r(1.0, 0.5), [0, 0, 0], -0.9], [r(0.05, 0), [0.21, 0, 0.05], -1.7]), { yaw: 0 }); },
    heron: () => sketch(come(() => f.spawnHeron(), 'heron', { do: 'stand', face: 0 }, 2)[0], { yaw: -1.35, fill: [58, 43] }),
    ducks: () => { let pair = null; for (let t = 0; t < 400 && !pair; t++) { f.clear(); f.spawnWaterfowl(false); const l = f.list.filter(a => a.kind === 'duck'); if (l.length === 2) pair = l; } const [hen, drake] = pair.map(a => holdStill(a, { do: 'idle', what: 'rest' })); return sketch(beside([drake, [0, 0, 0], -1.2], [hen, [0.25, 0, 0.09], -1.0]), { yaw: 0 }); },
    ducklings: () => { let hen = null; for (let t = 0; t < 400 && !hen; t++) { f.clear(); f.spawnWaterfowl(false); hen = f.list.find(a => a.kind === 'duck'); } return sketch(beside([holdStill(hen, { do: 'idle', what: 'rest' }), [-0.12, 0, 0], -1.4], ...[0, 1, 2, 3].map(i => [M(g.duckling), [0.06 + i * 0.068, 0, 0.03 * (i % 2)], -1.4 + (i % 2) * 0.3])), { yaw: 0 }); },
    frog: () => sketch(G(M(g.frog), block([0.11, 0.006, 0.1], 0x5d8f45, [0, -0.004, -0.006]), block([0.075, 0.006, 0.13], 0x5d8f45, [0, -0.0045, -0.006])), { yaw: -0.75, pitch: 0.5, fill: [48, 36] }),
    vole: () => sketch(G(M(g.vole), water(0.2, 0.24)), { yaw: -1.05, pitch: 0.34, fill: [56, 34] }),
    otter: () => sketch(G(pivot([0, -0.012, -0.03], [0, 0, 0], M(g.otter.back)), pivot([0, 0.012, 0.13], [-0.5, 0.25, 0], M(g.otter.head)), pivot([0, -0.004, -0.13], [0, 0.3, 0], M(g.otter.tail)),
      M(g.otter.belly, [0, 0, -0.03]), ...[-1, 1].map(s => M(g.otter.paw, [s * 0.026, 0.04, 0.02])), M(g.fish, [0, 0.095, 0.025], [0, Math.PI / 2, 0])), { yaw: -1.2, pitch: 0.42, fill: [58, 36] }),
    salmon: () => sketch(G(pivot([0, 0.1, 0], [-0.7, 0, 0], M(g.salmon), block([0.036, 0.008, 0.008], 0x1c1814, [0, 0.008, 0.048]), block([0.012, 0.02, 0.034], 0x6e6a60, [0, 0.03, -0.01]), block([0.012, 0.018, 0.05], 0x6e6a60, [0, 0.018, -0.104], [0.7, 0, 0]), block([0.012, 0.018, 0.05], 0x6e6a60, [0, -0.018, -0.104], [-0.7, 0, 0]), block([0.012, 0.018, 0.024], 0x8a7a6a, [0, -0.026, 0.012])),
      ...[[-0.06, 0.02, 0.012], [-0.09, 0.05, 0.008], [0.0, 0.0, 0.012], [-0.03, -0.01, 0.014], [0.03, 0.02, 0.009], [-0.12, 0.015, 0.009]].map(([z, y, s]) => block([s, s, s], 0xcfe4e6, [0, y - 0.02, z]))), { yaw: -1.42, pitch: 0.1, fill: [54, 42] }),
    owl: () => sketch(bird(B.owl, true, -1.4, 0.35), { yaw: -0.35, fill: [40, 42] }),
    woodpecker: () => sketch(G(pivot([0.0, 0.05, 0], [-1.15, 0, 0], bird(B.woodpecker, false)), block([0.05, 0.25, 0.05], 0x7a5232, [0, 0.055, 0.052]), block([0.075, 0.02, 0.075], 0x5a3a22, [0, 0.19, 0.052])), { yaw: -1.35, fill: [50, 43] }),
    magpie: () => sketch(bird(B.magpie, false, -1.4, 0.5), { yaw: -1.2 }),
    chicks: () => sketch(G(M(w.nestBare), ...[[-0.022, 0.012, 0.3], [0.02, 0.016, -0.25], [0, -0.016, 0]].map(([x, z, r]) => M(w.chick, [x, 0.022, z], [-0.35, r, 0]))), { yaw: -0.35, pitch: 0.42, fill: [50, 40] }),
    squirrel: () => sketch(runner(w.squirrel, 0.75, true), { yaw: -1.15 }),
    marmot: () => sketch(runner(w.marmot, 1.1, false), { yaw: -0.95 }),
    snail: () => sketch(G(M(w.snail), ...[[0.0, 0.0255, 0.012, 0.0022], [0.005, 0.0205, 0.0022, 0.012], [-0.001, 0.0155, 0.012, 0.0022], [-0.006, 0.019, 0.0022, 0.008], [-0.002, 0.0215, 0.006, 0.0022]].map(([z, y, l, h]) => block([0.026, h, l], 0x6b4a28, [0, y - 0.004, z - 0.005]))), { yaw: -1.4, fill: [50, 36] }),
    // the plants, grown out of blocks as the game grows them, on a bit of what they were found on
    daisies: () => sketch(G(timber(), daisy(-0.09, 0.12, 0.02), daisy(0.0, 0.19, -0.01, 0.12), daisy(0.085, 0.1, 0.03, -0.1), ...grass(9)), { yaw: -0.35, pitch: 0.38 }),
    dandelion: () => sketch(G(timber(), stalk(-0.05, 0.15), block([0.06, 0.03, 0.06], 0xf0d24a, [-0.05, 0.165, 0]), block([0.035, 0.02, 0.035], 0xf7e27a, [-0.05, 0.185, 0]), stalk(0.06, 0.19), ball(0.06, 0.225, 0.04),
      ...[-0.09, -0.02, 0.05, 0.1].map((x, i) => block([0.022, 0.012, 0.1], i % 2 ? 0x5e8a34 : 0x6f9a3e, [x, 0.012, 0.03], [0.25, (i - 1.5) * 0.7, 0])), ...[[0.13, 0.27], [0.165, 0.24], [0.19, 0.3]].map(([x, y]) => block([0.01, 0.01, 0.01], 0xf4f1ea, [x, y, 0]))), { yaw: -0.3, pitch: 0.3 }),
    foxfire: () => sketch(G(timber(), ...[[-0.09, 0, 1.5], [-0.045, 0.03, 2.3], [0.01, -0.01, 1.8], [0.06, 0.025, 2.6], [0.105, -0.02, 1.4]].map(([x, z, s], i) => M(tinted(w.mush, i % 2 ? 0xbfe8c4 : 0xd5f2cc), [x, 0, z], [0, i, 0], s))), { yaw: -0.35, pitch: 0.35 }),
    sapling: () => sketch(G(timber(), block([0.022, 0.09, 0.022], 0x6e4524, [0, 0.04, 0]), ...[[0.15, 0.06, 0.09], [0.115, 0.055, 0.145], [0.075, 0.05, 0.195], [0.035, 0.045, 0.24]].map(([a, h, y], i) => block([a, h, a], [0x3f6b33, 0x4a7a3a, 0x55873f, 0x6b9a4c][i], [0, y, 0], [0, i * 0.4, 0])), ...grass(6)), { yaw: -0.4, pitch: 0.3 }),
    lichen: () => sketch(G(stone(), ...[[-0.08, 0.03, 0.07, 0], [-0.03, -0.03, 0.05, 1], [0.045, 0.02, 0.085, 0], [0.09, -0.045, 0.045, 2], [0.0, 0.055, 0.04, 2]].flatMap(([x, z, s, c]) => {
      const col = [0x9fb07c, 0xaab072, 0xc2c5b8][c]; return [block([s, 0.008, s * 0.7], col, [x, 0.003, z]), block([s * 0.65, 0.012, s], col, [x, 0.004, z], [0, 0.5, 0]), block([s * 0.35, 0.016, s * 0.35], 0xd6dcb8, [x, 0.005, z])];
    }), ...[[-0.05, -0.05], [0.07, -0.075], [0.0, -0.03]].map(([x, y]) => block([0.045, 0.03, 0.006], 0x9fb07c, [x, y, 0.103]))), { yaw: -0.35, pitch: 0.5 }),
    stonecrop: () => sketch(G(stone(), ...[[-0.085, 0.07], [-0.03, 0.11], [0.025, 0.085], [0.08, 0.115]].flatMap(([x, h], i) => [block([0.014, h, 0.014], 0x8c5a3a, [x, h / 2, 0]), ...[0.3, 0.6].flatMap(u => [-1, 1].map(s => block([0.026, 0.014, 0.018], 0x86a86a, [x + s * 0.014, h * u, 0]))),
      block([0.05, 0.012, 0.016], 0xf0d24a, [x, h, 0]), block([0.016, 0.012, 0.05], 0xf0d24a, [x, h, 0]), block([0.018, 0.018, 0.018], 0xf7e88a, [x, h + 0.006, 0], [0, 0, i])])), { yaw: -0.35, pitch: 0.42 }),
    houseleek: () => sketch(G(stone(), rosette(-0.06, 0.01, 1), rosette(0.055, -0.01, 1.25), rosette(0.0, 0.075, 0.6)), { yaw: -0.35, pitch: 0.55 }),
    rainbow: () => bow(false),
    moonbow: () => bow(true),
  };

  // The falls between two cliffs, and the bow standing in the spray: colours by day, silver by moonlight.
  function bow(night) {
    const out = new Uint8ClampedArray(W * H * 4), put = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < W && y < H) out.set([...c, 255], (y * W + x) * 4); };
    const cliff = x => 13 + ((x * 7) % 5 > 2 ? 1 : 0), left = y => 21 + Math.round(Math.sin(y * 0.55) * 1.4), right = y => 42 + Math.round(Math.sin(y * 0.47 + 2) * 1.4);
    for (let y = 10; y < 44; y++) for (let x = 3; x < 61; x++) {
      const fall = x > left(y) && x < right(y), top = y < cliff(x);
      if (top) { if (y === cliff(x) - 1 && !fall) put(x, y, INK); continue; }
      if (y > 40) { put(x, y, y === 43 ? INK : (x * 3 + y * 5) % 7 < 2 ? [214, 220, 208] : [146, 176, 172]); continue; }
      if (x === left(y) || x === right(y)) put(x, y, SOFT);
      else if (fall) put(x, y, (x * 5 + Math.floor(y / 4) * 3) % 7 < 2 ? [186, 204, 200] : (x * 3 + Math.floor(y / 6)) % 5 === 0 ? [160, 184, 182] : [214, 222, 212]);
      else { const seam = (y + ((x * 3) % 4)) % 7 === 0 || (x + Math.floor(y / 7) * 5) % 9 === 0; put(x, y, seam ? [150, 120, 84] : x > right(y) ? [184, 158, 120] : [204, 182, 144]); }
    }
    for (let y = 10; y < 44; y++) { put(2, y, INK); put(61, y, INK); }
    const bands = night ? [[214, 220, 226], [240, 242, 238], [196, 206, 218]] : [[196, 92, 74], [222, 150, 70], [230, 204, 104], [128, 170, 104], [104, 146, 186]];
    bands.forEach((c, k) => { const r = 27 - k * 1.5; for (let a = 0; a <= Math.PI; a += 0.008) put(31.5 + Math.cos(a) * r * 1.0, 41 - Math.sin(a) * r * 1.18, c); });
    if (night) { for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const d = Math.hypot(x, y), e = Math.hypot(x - 2.2, y - 1); if (d < 4.4) put(53 + x, 5 + y, d > 3.5 ? INK : e < 3 ? [206, 190, 152] : [248, 240, 212]); } }
    return out;
  }

  const names = Object.keys(pics), cols = 7, sheet = document.createElement('canvas');
  sheet.width = cols * W; sheet.height = Math.ceil(names.length / cols) * H;
  const c = sheet.getContext('2d'), faults = [];
  names.forEach((name, k) => {
    try { c.putImageData(new ImageData(pics[name](), W, H), (k % cols) * W, Math.floor(k / cols) * H); } catch (err) { faults.push(`${name}: ${err.message}`); }
  });
  f.clear();
  renderer.dispose();
  return { url: sheet.toDataURL('image/png'), names, cols, W, H, faults };
}
