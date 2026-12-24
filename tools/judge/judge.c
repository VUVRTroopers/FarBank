// The judge's arithmetic: a small convolutional network over the hexagonal board, for WebAssembly with
// SIMD. js/judge.js holds the built module (see build.mjs), and the same sums in plain JavaScript for
// browsers without it.
//
// The network looks at each cell with the 19 cells around it, then passes what it sees between
// neighbours, two steps per block, with a look at the whole board in between. Out come a number for
// each cell (how much it likes a move there) and one for the position (who stands better).
#include <wasm_simd128.h>
#ifndef C
#define C 32        // numbers kept per cell
#endif
#define V (C / 4)
#define MAXS 196
typedef float f32;
extern unsigned char __heap_base;
static int N, S, B;
static signed short nb[MAXS * 7];
static f32 x[MAXS * C] __attribute__((aligned(16))), h[MAXS * C] __attribute__((aligned(16))), h2[MAXS * C] __attribute__((aligned(16)));
static f32 pool[2 * C] __attribute__((aligned(16)));
static unsigned char pad[(14 + 4) * (14 + 4)];
unsigned char view[MAXS];
f32 logits[MAXS];
__attribute__((export_name("view"))) void *p_view(void) { return view; }
__attribute__((export_name("logits"))) void *p_logits(void) { return logits; }
__attribute__((export_name("weights"))) void *p_weights(void) { return (void *)(((unsigned long)&__heap_base + 15) & ~15ul); }
static const signed char DR[7] = {0, 0, -1, -1, 0, 1, 1}, DC[7] = {0, 1, 1, 0, -1, -1, 0};
__attribute__((export_name("setup"))) void setup(int n, int blocks) {
  N = n; S = n * n; B = blocks;
  for (int r = 0; r < n; r++) for (int c = 0; c < n; c++) for (int k = 0; k < 7; k++) {
    int rr = r + DR[k], cc = c + DC[k];
    nb[(r * n + c) * 7 + k] = rr < 0 || rr >= n || cc < 0 || cc >= n ? -1 : rr * n + cc;
  }
}
static inline void load(v128_t *a, const f32 *b) { for (int v = 0; v < V; v++) a[v] = wasm_v128_load(b + 4 * v); }
// out = in * w over the cell and its six neighbours, plus b. w: [7][C in][C out]
static void conv7(const f32 *in, f32 *out, const f32 *w, const f32 *b, int relu) {
  const v128_t zero = wasm_f32x4_const_splat(0);
  for (int s = 0; s < S; s++) {
    v128_t a[V]; load(a, b);
    for (int k = 0; k < 7; k++) {
      int j = nb[s * 7 + k]; if (j < 0) continue;
      const f32 *xi = in + j * C, *wk = w + k * C * C;
      for (int i = 0; i < C; i++, wk += C) {
        const v128_t q = wasm_v128_load32_splat(xi + i);
#pragma clang loop unroll(full)
        for (int v = 0; v < V; v++) a[v] = wasm_f32x4_add(a[v], wasm_f32x4_mul(q, wasm_v128_load(wk + 4 * v)));
      }
    }
    for (int v = 0; v < V; v++) wasm_v128_store(out + s * C + 4 * v, relu ? wasm_f32x4_pmax(zero, a[v]) : a[v]);
  }
}
static void dense(const f32 *in, int ni, f32 *out, const f32 *w, const f32 *b, int relu) {   // to C outputs
  const v128_t zero = wasm_f32x4_const_splat(0);
  v128_t a[V]; load(a, b);
  for (int i = 0; i < ni; i++, w += C) { const v128_t q = wasm_v128_load32_splat(in + i); for (int v = 0; v < V; v++) a[v] = wasm_f32x4_add(a[v], wasm_f32x4_mul(q, wasm_v128_load(w + 4 * v))); }
  for (int v = 0; v < V; v++) wasm_v128_store(out + 4 * v, relu ? wasm_f32x4_pmax(zero, a[v]) : a[v]);
}
static void pools(const f32 *in) {
  v128_t m[V], t[V]; for (int v = 0; v < V; v++) { m[v] = wasm_f32x4_const_splat(0); t[v] = wasm_f32x4_const_splat(0); }
  for (int s = 0; s < S; s++) for (int v = 0; v < V; v++) { const v128_t q = wasm_v128_load(in + s * C + 4 * v); m[v] = wasm_f32x4_add(m[v], q); t[v] = wasm_f32x4_pmax(t[v], q); }
  const v128_t d = wasm_f32x4_splat(1.0f / S);
  for (int v = 0; v < V; v++) { wasm_v128_store(pool + 4 * v, wasm_f32x4_mul(m[v], d)); wasm_v128_store(pool + C + 4 * v, t[v]); }
}
// Returns the value before its sigmoid; policy logits are left in `logits`.
__attribute__((export_name("run"))) f32 run(void) {
  const v128_t zero = wasm_f32x4_const_splat(0);
  const f32 *w = (const f32 *)p_weights();
  // stem: 19 cells around, each empty or one of mine, theirs, my edge, their edge, corner. w: [19][5][C]
  int P = N + 4;
  for (int r = 0; r < P; r++) for (int c = 0; c < P; c++) {
    int ro = r < 2 || r >= N + 2, co = c < 2 || c >= N + 2;
    pad[r * P + c] = ro && co ? 5 : co ? 3 : ro ? 4 : view[(r - 2) * N + c - 2];
  }
  const f32 *b = w + 19 * 5 * C;
  for (int r = 0; r < N; r++) for (int c = 0; c < N; c++) {
    v128_t a[V]; load(a, b); int k = 0;
    for (int dr = -2; dr <= 2; dr++) for (int dc = -2; dc <= 2; dc++) {
      if (dr + dc > 2 || dr + dc < -2) continue;
      int st = pad[(r + 2 + dr) * P + c + 2 + dc];
      if (st) { const f32 *q = w + (k * 5 + st - 1) * C; for (int v = 0; v < V; v++) a[v] = wasm_f32x4_add(a[v], wasm_v128_load(q + 4 * v)); }
      k++;
    }
    for (int v = 0; v < V; v++) wasm_v128_store(x + (r * N + c) * C + 4 * v, wasm_f32x4_pmax(zero, a[v]));
  }
  w = b + C;
  f32 g[C] __attribute__((aligned(16)));
  for (int l = 0; l < B; l++) {
    conv7(x, h, w, w + 7 * C * C, 1); w += 7 * C * C + C;
    pools(h);
    dense(pool, 2 * C, g, w + 7 * C * C + C, w + 7 * C * C, 0);   // the second layer's bias goes in with the pooled term
    conv7(h, h2, w, g, 0); w += 7 * C * C + C + 2 * C * C;
    for (int i = 0; i < S * C; i += 4) wasm_v128_store(x + i, wasm_f32x4_pmax(zero, wasm_f32x4_add(wasm_v128_load(x + i), wasm_v128_load(h2 + i))));
  }
  // policy: a layer on each cell, then one number per cell
  const f32 *w2 = w + C * C + C;
  f32 t[C] __attribute__((aligned(16)));
  for (int s = 0; s < S; s++) {
    dense(x + s * C, C, t, w, w + C * C, 1);
    f32 a = w2[C]; for (int i = 0; i < C; i++) a += t[i] * w2[i];
    logits[s] = a;
  }
  w = w2 + C + 4;                                                 // (padded to a multiple of four)
  pools(x);
  dense(pool, 2 * C, t, w, w + 2 * C * C, 1); w += 2 * C * C + C;
  f32 a = w[C]; for (int i = 0; i < C; i++) a += t[i] * w[i];
  return a;
}
