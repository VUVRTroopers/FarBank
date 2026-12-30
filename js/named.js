// The cells the old man names. As he comes to each it lights up on the board, with its name on a small plate
// above it, so "between f7 and g4" can be seen as well as read.

import { parseCell } from './hex.js';

// Where the cells of an n by n board stand in a line of his: [{ name, cell, from, to }…]
export function cellsNamed(n, text) {
  const out = [];
  for (const m of text.matchAll(/(?<![\w])[a-z]\d{1,2}(?![\w%])/gi)) {
    const cell = parseCell(n, m[0]);
    if (cell >= 0) out.push({ name: m[0].toLowerCase(), cell, from: m.index, to: m.index + m[0].length });
  }
  return out;
}

// Which side of its cell a plate goes on: above it, or else below it or beside it, so as not to lie over
// another plate, nor over a cell in `mind` (the others he has named, and pieces close by). `c` and the cells in
// `mind` are { x, y, rx, ry }, a middle and half a width and height; `set` are the plates laid so far.
const SIDES = [[0, -1], [0, 1], [1, 0], [-1, 0]];
export function sideFor(c, w, h, set, mind) {
  let best = null;
  SIDES.forEach(([dx, dy], i) => {
    const q = { x: c.x + dx * (c.rx + w / 2 + 4) - w / 2, y: c.y + dy * (c.ry + h / 2 + 4) - h / 2, w, h };
    const lap = (x, y, W, H) => Math.max(0, Math.min(q.x + w, x + W) - Math.max(q.x, x)) * Math.max(0, Math.min(q.y + h, y + H) - Math.max(q.y, y)) / (w * h);
    q.cost = 0.12 * i;
    for (const o of set) q.cost += 9 * lap(o.x - 1, o.y - 1, o.w + 2, o.h + 2);
    for (const m of mind) q.cost += lap(m.x - 0.8 * m.rx, m.y - m.ry, 1.6 * m.rx, 2 * m.ry);
    if (!best || q.cost < best.cost - 1e-6) best = q;
  });
  return best;
}

export class Plates {
  // at(cell): where the cell is on the screen, as above. near(cell): the pieces next to it.
  constructor(el, at, near) { this.el = el; this.at = at; this.near = near; this.all = new Map(); this.frame = 0; }

  add(cell, name, look) {
    let p = this.all.get(cell);
    if (!p) {
      const el = document.createElement('b');
      el.textContent = name;
      this.el.append(el);
      this.all.set(cell, p = { el, w: 0, h: 0, was: '' });
    }
    p.el.className = `plate ${look}`;
    p.w = p.el.offsetWidth; p.h = p.el.offsetHeight;
    cancelAnimationFrame(this.frame);
    this.follow();
  }

  clear() {
    this.all.clear();
    this.el.replaceChildren();
    cancelAnimationFrame(this.frame); this.frame = 0;
  }

  // The board moves under them as it is zoomed, turned or framed afresh.
  follow() {
    const set = [], named = [...this.all.keys()];
    for (const [cell, p] of this.all) {
      const mind = new Set([...named, ...this.near(cell)]);
      mind.delete(cell);
      const s = sideFor(this.at(cell), p.w, p.h, set, [...mind].map(this.at));
      set.push(s);
      const to = `translate(${Math.round(s.x)}px, ${Math.round(s.y)}px)`;
      if (to !== p.was) p.el.style.transform = p.was = to;
    }
    this.frame = this.all.size ? requestAnimationFrame(() => this.follow()) : 0;
  }
}
