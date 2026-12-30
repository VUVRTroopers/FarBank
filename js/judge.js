// The judge: a small neural network that looks at a Hex position and says at once how likely the side to
// move is to win, and which cells a strong player would look at first. It learned from thousands of games
// the search played against itself (see tools/judge), and guides it at the higher levels (ai.js).
//
// The arithmetic runs in WebAssembly (tools/judge/judge.c). The same sums stand here in plain JavaScript,
// slower, for browsers that can't run it.

// How the weights are laid out: tables of [rows, columns], in order, one for each cell of a hexagon looked
// at (or each kind of pooling). A single row is a list of biases.
export function tables(C, blocks) {
  const near = Array(7).fill([C, C]), pooled = Array(2).fill([C, C]), bias = [1, C], last = [1, C + 4];
  const t = [...Array(19).fill([5, C]), bias];
  for (let b = 0; b < blocks; b++) t.push(...near, bias, ...near, bias, ...pooled);
  return [...t, [C, C], bias, last, ...pooled, bias, last];
}

const bytes = b64 => { const s = atob(b64), out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; };

export function unpack(b64, C, blocks) {
  const raw = bytes(b64).buffer, list = tables(C, blocks);
  const out = new Float32Array(list.reduce((a, [r, c]) => a + r * c, 0));
  let from = 0, at = 0;
  for (const [rows, cols] of list) {
    const row = new Float32Array(raw.slice(from, from + 4 * cols)); from += 4 * cols;
    if (rows === 1) { out.set(row, at); at += cols; continue; }
    const cells = new Int8Array(raw, from, rows * cols); from += rows * cols;
    for (let i = 0; i < cells.length; i++) out[at + i] = cells[i] * row[i % cols];
    at += cells.length;
  }
  return out;
}

const sigmoid = x => 1 / (1 + Math.exp(-x));

// Both kinds of judge answer run(n, view, hunches): `view` holds the cells of an n×n board as the side to
// move sees them (0 empty, 1 mine, 2 theirs, with my edges left and right). It returns my chance of
// winning and fills `hunches` with a number per cell, higher for likelier moves.
export async function quickJudge(w, core, blocks) {
  const { instance: { exports: E } } = await WebAssembly.instantiate(bytes(core), {});
  new Float32Array(E.memory.buffer, E.weights(), w.length).set(w);
  const ROOM = 196;                 // cells: MAXS in judge.c
  const V = new Uint8Array(E.memory.buffer, E.view(), ROOM), H = new Float32Array(E.memory.buffer, E.logits(), ROOM);
  let size = 0;
  return {
    slow: false,
    run(n, view, hunches) {
      if (n * n > ROOM) throw new RangeError(`no room for a ${n}×${n} board`);     // or it would write over its own memory
      if (size !== n) { E.setup(n, blocks); size = n; }
      const S = n * n;
      for (let i = 0; i < S; i++) V[i] = view[i];
      const v = E.run();
      for (let i = 0; i < S; i++) hunches[i] = H[i];
      return sigmoid(v);
    },
  };
}

export function plainJudge(w, C, blocks) {
  const near = [[0, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1], [1, 0]], wide = [];
  for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) if (Math.abs(r + c) <= 2) wide.push([r, c]);
  let n = 0, S = 0, nb = null, x = null, h = null, h2 = null;
  const acc = new Float32Array(C), pool = new Float32Array(2 * C), lift = new Float32Array(C), top = new Float32Array(C);
  const setup = size => {
    n = size; S = n * n;
    nb = new Int16Array(S * 7);
    for (let i = 0; i < S; i++) near.forEach(([dr, dc], k) => { const r = ((i / n) | 0) + dr, c = i % n + dc; nb[i * 7 + k] = r < 0 || r >= n || c < 0 || c >= n ? -1 : r * n + c; });
    x = new Float32Array(S * C); h = new Float32Array(S * C); h2 = new Float32Array(S * C);
  };
  const add = (from, at, count, table) => {      // acc += the row vector at `from[at…]` times a table
    for (let i = 0; i < count; i++) { const q = from[at + i]; if (q === 0) continue; const o = table + i * C; for (let j = 0; j < C; j++) acc[j] += q * w[o + j]; }
  };
  const begin = (bias, src = w) => { for (let j = 0; j < C; j++) acc[j] = src[bias + j]; };
  const end = (to, at, rectify) => { for (let j = 0; j < C; j++) to[at + j] = rectify && acc[j] < 0 ? 0 : acc[j]; };
  const step = (from, to, table, bias, src, rectify) => {
    for (let s = 0; s < S; s++) {
      begin(bias, src);
      for (let k = 0; k < 7; k++) { const j = nb[s * 7 + k]; if (j >= 0) add(from, j * C, C, table + k * C * C); }
      end(to, s * C, rectify);
    }
  };
  const gather = from => {                        // the mean and the most of each number over the board
    pool.fill(0);
    for (let s = 0; s < S; s++) for (let j = 0; j < C; j++) { const q = from[s * C + j]; pool[j] += q; if (q > pool[C + j]) pool[C + j] = q; }
    for (let j = 0; j < C; j++) pool[j] /= S;
  };
  const dot = at => { let a = w[at + C]; for (let j = 0; j < C; j++) a += top[j] * w[at + j]; return a; };
  return {
    slow: true,
    run(size, view, hunches) {
      if (size !== n) setup(size);
      let at = 19 * 5 * C;
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
        begin(at);
        for (let k = 0; k < 19; k++) {
          const rr = r + wide[k][0], cc = c + wide[k][1], ro = rr < 0 || rr >= n, co = cc < 0 || cc >= n;
          const st = ro && co ? 5 : co ? 3 : ro ? 4 : view[rr * n + cc];
          if (st) { const o = (k * 5 + st - 1) * C; for (let j = 0; j < C; j++) acc[j] += w[o + j]; }
        }
        end(x, (r * n + c) * C, true);
      }
      at += C;
      const T = 7 * C * C;
      for (let b = 0; b < blocks; b++) {
        step(x, h, at, at + T, w, true); at += T + C;
        gather(h);
        begin(at + T); add(pool, 0, 2 * C, at + T + C); end(lift, 0, false);
        step(h, h2, at, 0, lift, false); at += T + C + 2 * C * C;
        for (let i = 0; i < S * C; i++) { const v = x[i] + h2[i]; x[i] = v < 0 ? 0 : v; }
      }
      for (let s = 0; s < S; s++) { begin(at + C * C); add(x, s * C, C, at); end(top, 0, true); hunches[s] = dot(at + C * C + C); }
      at += C * C + 2 * C + 4;
      gather(x);
      begin(at + 2 * C * C); add(pool, 0, 2 * C, at); end(top, 0, true);
      return sigmoid(dot(at + 2 * C * C + C));
    },
  };
}

// There are two judges, alike but for what they have learned. The computer's guides the ten levels. The
// coach's studied longer, on harder positions: it plays no better, but it reads more truly who stands
// better, and picks better advice.
const loading = new Map();
function load(file) {
  if (!loading.has(file)) loading.set(file, (async () => {
    try {
      // workers have no import map, so the weights are fetched under this file's own version stamp
      const { channels, blocks, weights, core } = await import(file + new URL(import.meta.url).search);
      const w = unpack(weights, channels, blocks);
      try { return await quickJudge(w, core, blocks); } catch { return plainJudge(w, channels, blocks); }
    } catch { return null; }
  })());
  return loading.get(file);
}

// A judge, ready to use, or null if it can't be had (the search then manages without).
export const loadJudge = () => load('./judge-weights.js');
export const loadCoachJudge = async () => (await load('./coach-weights.js')) || loadJudge();
