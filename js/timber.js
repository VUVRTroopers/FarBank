// The Woodsman's timber. Every deck, gangway and clump floor is cut from one board-wide grid of
// planks, so the boards of a group line up and keep their colours from one piece to the next, the
// way a single boardwalk would. Decks are six-sided, like the cells they stand on.
//
// Planks run along ALONG (a cell corner direction) and stack along ACROSS (one of the six neighbour
// directions). Every cell's centre lies on a multiple of half a cell along ACROSS, which is four planks,
// so plank k of any piece (counted from its cell's centre) always takes colour k mod 4.

import { SQ3, part, merge, box, slab, clip, centroid } from './geo.js';
import { DIRS } from './hex.js';
import { KERB } from './world.js';

export const K = 1.12;                          // overall piece scale
export const PLANK = 0.125;                     // one board's width
export const DECK_A = 0.375;                    // a deck's apothem (a cell's is 0.5)
export const DECK_R = DECK_A * 2 / SQ3;         // ... and its corner radius
export const ALONG = [0.5, SQ3 / 2];
export const ACROSS = [SQ3 / 2, -0.5];
export const DECK_TOP = 0.32 * K;               // top of a deck's boards
export const PLANK_H = 0.05;
export const LINK_TOP = DECK_TOP - 0.03;        // gangways sit a step below the decks, so each deck reads on its own
export const GANG_W = 0.15;                     // half a gangway's width (narrower than a deck's side, so its corners show)
// the edge beam round a deck: it rises to just under the boards' top and stands a little proud of them,
// so every deck is drawn with a dark six-sided rim (and a gangway butts against it, a step below)
export const FRAME = { top: DECK_TOP - 0.006, bot: DECK_TOP - PLANK_H - 0.05, out: DECK_A + 0.02, in: DECK_A - 0.04 };
export const STILT = { r: 0.4, w: 0.056 };
export const WEATHERED = 0.8;                    // gangway boards, against a deck's
export const TIMBER = {
  plank: [0xb75a2e, 0xa8502a, 0xc46636, 0x9e4a26],
  frame: 0x5a2b14, stilt: 0x4a2a16,
};
const SIDE = 0.6;                                // a board's edge, against its face

export const tintOf = k => TIMBER.plank[((k % 4) + 4) % 4];
const shade = (hex, f) => { const r = (hex >> 16) & 255, g = (hex >> 8) & 255, b = hex & 255; return (Math.round(r * f) << 16) | (Math.round(g * f) << 8) | Math.round(b * f); };

// A hexagon with corners at 0°, 60°, … (x, z), apothem a.
export const hexagon = a => Array.from({ length: 6 }, (_, k) => [Math.cos(k * Math.PI / 3) * a * 2 / SQ3, Math.sin(k * Math.PI / 3) * a * 2 / SQ3]);

// Unit offsets to the six neighbours (x, z), in DIRS order.
export const NEIGHBOUR = DIRS.map(([dr, dc]) => { const a = dc, b = dr; return [(a + b) * SQ3 / 2, (b - a) / 2]; });

// The planks of an outline given relative to a cell's centre: one piece per plank it crosses.
// `shift` moves the result's origin (the outline and the grid stay put).
export function planks(poly, y0, y1, { colour = true, shift = [0, 0], dim = 1 } = {}) {
  const across = poly.map(([x, z]) => x * ACROSS[0] + z * ACROSS[1]);
  const k0 = Math.floor(Math.min(...across) / PLANK + 1e-6), k1 = Math.ceil(Math.max(...across) / PLANK - 1e-6);
  const out = [];
  for (let k = k0; k < k1; k++) {
    let q = clip(poly, ACROSS[0], ACROSS[1], (k + 1) * PLANK);
    q = clip(q, -ACROSS[0], -ACROSS[1], -k * PLANK);
    if (q.length < 3 || centroid(q).area < 1e-5) continue;
    const top = shade(colour ? tintOf(k) : 0xffffff, dim);
    out.push({ k, poly: q.map(([x, z]) => [x - shift[0], z - shift[1]]), geo: null, top, side: shade(top, SIDE), y0, y1 });
  }
  for (const p of out) p.geo = slab(p.poly, p.y0, p.y1, p.top, p.side);
  return out;
}

// A rectangle from a to b along unit d, half-width w across it.
const strip = (d, a, b, w, off = 0) => {
  const t = [-d[1], d[0]];
  return [[a, -w], [b, -w], [b, w], [a, w]].map(([u, v]) => [d[0] * u + t[0] * (v + off), d[1] * u + t[1] * (v + off)]);
};

// ---- a deck --------------------------------------------------------------------------------------------
// Six boards (white, to be tinted per piece), a frame ring under their edges and six corner stilts. Each
// part is centred on its own middle, so it scales and drops about itself; `at` places it on the cell.
export function deckParts() {
  const boards = planks(hexagon(DECK_A), -PLANK_H / 2, PLANK_H / 2, { colour: false }).map(p => {
    const c = centroid(p.poly);
    const geo = slab(p.poly.map(([x, z]) => [x - c.x, z - c.z]), p.y0, p.y1, 0xffffff, shade(0xffffff, SIDE));
    return { k: p.k, geo, at: [c.x, DECK_TOP - PLANK_H / 2, c.z] };
  });
  const fy = (FRAME.top - FRAME.bot) / 2, outer = hexagon(FRAME.out), inner = hexagon(FRAME.in);
  const frame = merge(outer.map((o, k) => {
    const o2 = outer[(k + 1) % 6], i1 = inner[k], i2 = inner[(k + 1) % 6];
    return slab([o, o2, i2, i1], -fy, fy, shade(TIMBER.frame, 1.15), TIMBER.frame);
  }));
  const stiltH = FRAME.bot + 0.03;
  const stilt = part(box(STILT.w, stiltH, STILT.w), { color: TIMBER.stilt });
  const stilts = Array.from({ length: 6 }, (_, k) => {
    const a = k * Math.PI / 3;
    return { at: [Math.cos(a) * STILT.r, stiltH / 2 - 0.02, Math.sin(a) * STILT.r], rot: -a };
  });
  return { boards, frame: { geo: frame, at: [0, (FRAME.top + FRAME.bot) / 2, 0] }, stilt, stilts, stiltH };
}

// The whole deck in one, coloured, for the hover ghost.
export function deckGhost() {
  const d = deckParts(), parts = [];
  for (const b of planks(hexagon(DECK_A), DECK_TOP - PLANK_H, DECK_TOP)) parts.push(b.geo);
  const f = d.frame.geo.clone(); f.translate(...d.frame.at); parts.push(f);
  for (const s of d.stilts) {
    const g = part(box(STILT.w, d.stiltH, STILT.w), { color: TIMBER.stilt, at: s.at, rot: [0, s.rot, 0] });
    parts.push(g);
  }
  return merge(parts);
}

// ---- a gangway between neighbours ----------------------------------------------------------------------
// The planks that bridge the gap between a deck and its neighbour along unit d, from edge to edge, and
// two joists under them that rest on both frames. Given relative to the first cell's centre.
export function gangway(d) {
  const half = GANG_W;
  const parts = planks(strip(d, DECK_A, 1 - DECK_A, half), LINK_TOP - PLANK_H, LINK_TOP, { dim: WEATHERED }).map(p => p.geo);
  for (const s of [-1, 1]) parts.push(slab(strip(d, FRAME.in + 0.01, 1 - FRAME.in - 0.01, 0.026, s * (half - 0.05)), FRAME.bot + 0.005, LINK_TOP - PLANK_H, TIMBER.frame, shade(TIMBER.frame, 0.8)));
  return merge(parts);
}

// ---- a clump's floor -----------------------------------------------------------------------------------
// Three decks and their three gangways leave a triangle open where they meet; this boards it over at the
// gangways' level, edge to edge with them (its corners tuck under the decks), with a post under the middle. Type 0 is the triangle of a cell and its neighbours 0 and 1, type 1 of its
// neighbours 1 and 2 (see analysis.js). Given relative to the triangle's centre.
export function clumpFloor(type) {
  const A = NEIGHBOUR[type], B = NEIGHBOUR[type + 1];
  const c = [(A[0] + B[0]) / 3, (A[1] + B[1]) / 3];
  const f = 1 - 2 * SQ3 * GANG_W;              // the triangle whose sides run along the gangways' inner edges
  const tri = [[0, 0], A, B].map(([x, z]) => [c[0] + (x - c[0]) * f, c[1] + (z - c[1]) * f]);
  const parts = planks(tri, LINK_TOP - PLANK_H, LINK_TOP, { shift: c, dim: WEATHERED }).map(p => p.geo);
  parts.push(part(box(0.05, LINK_TOP - PLANK_H + 0.02, 0.05), { color: TIMBER.stilt, at: [0, (LINK_TOP - PLANK_H) / 2 - 0.01, 0] }));
  return { geo: merge(parts), centre: c };
}

// ---- a gangplank down to the bank ----------------------------------------------------------------------
// Laid along local +x from under a deck's corner out onto the bank's kerb; slats across, two stringers.
export const GANGPLANK = { x0: 0.3, x1: 0.79, y0: DECK_TOP - PLANK_H - 0.004, y1: KERB.top + KERB.capH + 0.036, w: 0.15 };
export function gangplank() {
  const G = GANGPLANK, len = G.x1 - G.x0, slope = Math.atan2(G.y0 - G.y1, len), n = 7;
  const cs = Math.cos(slope), parts = [];
  const yAt = x => G.y0 + (x - G.x0) / len * (G.y1 - G.y0);
  for (let s = 0; s < n; s++) {
    const xm = G.x0 + (s + 0.5) * len / n, th = 0.036;
    parts.push(part(box(len / n / cs, th, G.w * 2), { color: shade(tintOf(s), WEATHERED), at: [xm, yAt(xm) - th / 2 / cs, 0], rot: [0, 0, -slope] }));
  }
  for (const z of [-G.w + 0.03, G.w - 0.03]) {
    const xm = (G.x0 + G.x1) / 2;
    parts.push(part(box(len / cs + 0.02, 0.04, 0.04), { color: TIMBER.frame, at: [xm, yAt(xm) - 0.036 / cs - 0.02, z], rot: [0, 0, -slope] }));
  }
  return merge(parts);
}

// Where the boards are, for the wildlife: corners of the deck floor (x, z offsets) at radius r.
export const deckCorner = (k, r = 0.31) => [Math.cos(k * Math.PI / 3) * r, Math.sin(k * Math.PI / 3) * r];
export const stiltAt = k => [Math.cos(k * Math.PI / 3) * STILT.r, Math.sin(k * Math.PI / 3) * STILT.r];
