// Where a message goes: as near its usual place under the sign as it can be without standing on the board.
// The board is a slanted diamond on the screen, so there is nearly always room beside its upper point.

const hits = (a, b, gap) => a.x < b.right + gap && a.x + a.w > b.left - gap && a.y < b.bottom + gap && a.y + a.h > b.top - gap;

// Does the box { x, y, w, h } come within `gap` of the convex shape `poly` ([{ x, y }…])? They are clear of
// each other as soon as some line keeps them apart: one along a side of either.
export function touches(poly, b, gap = 0) {
  const box = [[b.x - gap, b.y - gap], [b.x + b.w + gap, b.y - gap], [b.x + b.w + gap, b.y + b.h + gap], [b.x - gap, b.y + b.h + gap]];
  const apart = (nx, ny) => {
    let p0 = Infinity, p1 = -Infinity, q0 = Infinity, q1 = -Infinity;
    for (const p of poly) { const d = p.x * nx + p.y * ny; p0 = Math.min(p0, d); p1 = Math.max(p1, d); }
    for (const [x, y] of box) { const d = x * nx + y * ny; q0 = Math.min(q0, d); q1 = Math.max(q1, d); }
    return p1 <= q0 || q1 <= p0;
  };
  if (apart(1, 0) || apart(0, 1)) return false;
  return !poly.some((p, i) => { const q = poly[(i + 1) % poly.length]; return apart(q.y - p.y, p.x - q.x); });
}

// `sizes` are the shapes the message can take, widest first, each a function giving { w, h }. The screen is W by
// H; `top` is where messages usually start, `bar` the foot of the bar across the top, `boxes` what must not be
// covered ({ left, top, right, bottom }) and `board` the board's outline.
// Hands back { x, y, size }, and `over` when there was nowhere free and it hangs over the players' cards.
export function spotFor(sizes, { W, H, top, bar, boxes, board, gap = 8 }) {
  const middle = w => Math.round((W - w) / 2);
  for (let size = 0; size < sizes.length; size++) {
    const { w, h } = sizes[size]();
    const free = (x, y) => x >= gap && x + w <= W - gap && y + h <= H - gap &&
      !boxes.some(b => hits({ x, y, w, h }, b, gap - 2)) && !touches(board, { x, y, w, h }, gap);
    let best = null;
    const rows = [top, ...boxes.map(b => b.bottom + gap).filter(y => y > top && y < H / 2)];
    for (const y of rows) {
      for (let d = 0; d < W / 2; d += 4) {
        const x = [middle(w) - d, middle(w) + d].find(x => free(x, y));
        if (x === undefined) continue;
        const cost = d + (y - top) / 2;
        if (!best || cost < best.cost) best = { x, y, size, cost };
        break;
      }
    }
    if (best) return { x: best.x, y: best.y, size, over: false };
  }
  const { w, h } = sizes[0](), peak = Math.min(...board.map(p => p.y));
  return { x: middle(w), y: Math.max(4, Math.min(bar + 6, peak - gap - h)), size: 0, over: true };
}
